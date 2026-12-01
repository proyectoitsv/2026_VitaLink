#include "deteccion_caidas.h"
#include "servidor_ble.h"
#include <math.h>
#include <Preferences.h>

// Direcciones I2C posibles del GY-521 (AD0=GND -> 0x68, AD0=VCC -> 0x69)
#define MPU_ADDR_PRIMARIA     0x68
#define MPU_ADDR_SECUNDARIA   0x69

// Registros internos del MPU6050 / MPU6500 (compatibles con clones GY-521 sin restriccion de WHO_AM_I)
#define REG_CONFIG            0x1A
#define REG_ACCEL_CONFIG      0x1C
#define REG_ACCEL_XOUT_H      0x3B
#define REG_PWR_MGMT_1        0x6B
#define REG_PWR_MGMT_2        0x6C
#define REG_SMPLRT_DIV        0x19
#define REG_INT_PIN_CFG       0x37
#define REG_INT_ENABLE        0x38
#define REG_INT_STATUS        0x3A
#define REG_FF_THR            0x1D    // Umbral de caida libre por eje (2 mg por unidad)
#define REG_FF_DUR            0x1E    // Duracion minima de la caida libre (1 ms por unidad)
#define REG_WHO_AM_I          0x75
#define INT_CAIDA_LIBRE       0x80
#define INT_DATO_LISTO        0x01

// Pin INT del MPU6050 (avisa la caida libre o, mientras se mide, cada muestra nueva)
#define PIN_INT_MPU           D0

// Confirmacion de caida: despues del impacto la persona tiene que quedar quieta
#define TIEMPO_REBOTE_MS          500     // Se ignoran los primeros 500 ms despues del impacto

// Vigilancia por hardware: el MPU detecta solo la caida libre y despierta al ESP32 por INT
#define FF_EJE_MAX_G          0.50f   // Por eje: en reposo siempre hay un eje con 0,58 g o mas
#define FF_DUR_MS             20      // La caida libre tiene que durar al menos esto
#define VENTANA_MUESTREO_MS   3500    // Despues de despertar, muestrear a 50 Hz este tiempo
#define ESPERA_VIGILANCIA_MS  1000    // En vigilancia la tarea duerme hasta la interrupcion
#define INT_RECIENTE_MS       500     // Solo se pasa a vigilar si el pin INT aviso hace menos que esto

// Cada cuanto se revisa que el MPU siga despierto y con su configuracion. Si se reinicia
// (por ejemplo, por una caida de tension) vuelve dormido, con otro rango y sin la interrupcion:
// sin esta revision se quedaria esperando para siempre un aviso que no va a llegar.
#define REVISION_MPU_MS           900     // un poco menos que ESPERA_VIGILANCIA_MS, para revisarlo en cada despertar

// Valores de fabrica de los parametros (se pueden cambiar desde la app)
static const ConfigCaidas CONFIG_FABRICA = {
  0.66f,   // caidaLibreG
  7.70f,   // impactoG
  400,     // ventanaMinMs: un impacto antes de esto es un gesto del brazo, no una caida
  750,     // ventanaMs (maximo)
  0.10f,   // quietoG
  0.95f,   // proporcionQuieto
  2000     // confirmacionMs
};
static ConfigCaidas cfg = CONFIG_FABRICA;
static bool cfg_cargada = false;

// Rango del acelerometro: +-8 g por eje (4096 cuentas por g). Permite ver golpes de hasta ~10 g.
#define CUENTAS_POR_G         4096.0f

// Modo calibracion: se envian las muestras a la app y las caidas detectadas NO generan alertas reales
#define CALIB_MUESTRAS_POR_PAQUETE  5
#define CALIB_MAX_MS                (10UL * 60UL * 1000UL)  // se apaga solo a los 10 minutos
#define EVENTO_NINGUNO        0
#define EVENTO_CAIDA_LIBRE    1   // valor: aceleracion minima en mg
#define EVENTO_IMPACTO        2   // valor: aceleracion del impacto en mg
#define EVENTO_CONFIRMADA     3   // valor: % de muestras quietas
#define EVENTO_DESCARTADA     4   // valor: % de muestras quietas
#define EVENTO_MUY_RAPIDO     5   // valor: ms desde la caida libre (impacto antes del minimo)
static volatile bool modo_calibracion = false;
static unsigned long inicio_calibracion = 0;
static uint16_t calib_muestras[CALIB_MUESTRAS_POR_PAQUETE];
static uint8_t calib_cantidad = 0;
static uint8_t calib_evento = EVENTO_NINGUNO;
static uint16_t calib_valor = 0;

// Nivel de movimiento de la muñeca (promedio movil de |a - 1g|), lo usa el MAX30102
#define ALFA_MOVIMIENTO           0.10f

static uint8_t mpu_addr = MPU_ADDR_PRIMARIA;
static bool mpu_iniciado = false;
static bool detector_dormido = false;

static bool posible_caida_libre = false;
static unsigned long tiempo_caida_libre = 0;   // momento en que EMPEZO la caida libre
static bool posible_impacto_previo = false;
static unsigned long tiempo_impacto_previo = 0;
static float a_res_anterior = 1.0f;
static bool primera_muestra = true;

// Estado de confirmacion despues de un impacto
static bool confirmando_caida = false;
static unsigned long tiempo_impacto = 0;
static float g_impacto = 0.0f;
static int muestras_confirmacion = 0;
static int muestras_quietas = 0;

static volatile float nivel_movimiento = 0.0f;

static SemaphoreHandle_t sem_muestra_mpu = NULL;
static bool interrupcion_mpu_activa = false;

// Vigilancia por caida libre
static bool soporta_caida_libre = false;     // solo el MPU6050 original (WHO_AM_I = 0x68)
static bool en_vigilancia = false;
static uint8_t umbral_ff = 0;                // lo que se escribio en REG_FF_THR, para comprobarlo
static unsigned long muestreo_desde = 0;
static unsigned long ultima_revision_mpu = 0;
static volatile bool aviso_mpu = false;             // INT aviso. Leer cualquier registro borra el aviso del MPU, pero no este
static volatile unsigned long aviso_mpu_en = 0;     // y en que momento

static bool estado_alarma = false;

// Vibracion de la alarma mientras haya un aviso en curso
static volatile bool aviso_visto = false;

// Aviso en curso (caida o S.O.S.), dura como maximo 30 minutos
#define AVISO_MAX_MS  (30UL * 60UL * 1000UL)
static volatile bool aviso_activo = false;
static unsigned long inicio_aviso = 0;
static unsigned long tiempo_inicio_alarma = 0;
static unsigned long ultimo_intento_init = 0;

static bool escribirRegistroMPU(uint8_t addr, uint8_t reg, uint8_t val) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  Wire.write(val);
  return (Wire.endTransmission() == 0);
}

static bool leerRegistroMPU(uint8_t addr, uint8_t reg, uint8_t &valor) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(addr, (uint8_t)1, (uint8_t)true) != 1) return false;
  valor = Wire.read();
  return true;
}

static bool probarDireccionMPU(uint8_t addr) {
  Wire.beginTransmission(addr);
  return (Wire.endTransmission() == 0);
}

static bool configurarHardwareMPU(uint8_t addr) {
  // Despertar chip y usar oscilador interno de 8MHz (0x00 funciona en originales y clones)
  if (!escribirRegistroMPU(addr, REG_PWR_MGMT_1, 0x00)) return false;
  delay(10);
  // Acelerometro activo y giroscopio apagado para ahorrar bateria
  if (!escribirRegistroMPU(addr, REG_PWR_MGMT_2, 0x07)) return false;
  // Filtro pasa-bajos en 44Hz (0x03) para conservar picos de impacto
  if (!escribirRegistroMPU(addr, REG_CONFIG, 0x03)) return false;
  // Rango del acelerometro en +-8G (0x10 -> 4096 LSB/g): los golpes fuertes no se saturan
  if (!escribirRegistroMPU(addr, REG_ACCEL_CONFIG, 0x10)) return false;
  // 50 muestras por segundo: 1 kHz / (1 + 19)
  if (!escribirRegistroMPU(addr, REG_SMPLRT_DIV, 19)) return false;
  // INT activo en alto, push-pull, se mantiene hasta leer cualquier registro (0x30)
  escribirRegistroMPU(addr, REG_INT_PIN_CFG, 0x30);
  // Interrupcion de "dato listo" (si falla, igual se lee cada 25 ms)
  escribirRegistroMPU(addr, REG_INT_ENABLE, INT_DATO_LISTO);
  en_vigilancia = false;
  muestreo_desde = millis();
  ultima_revision_mpu = muestreo_desde;
  return true;
}

// Comprueba que la interrupcion de caida libre siga programada. Devuelve false si el MPU no responde.
static bool revisarInterrupcionMPU(bool &ok) {
  uint8_t avisos = 0, umbral = 0, duracion = 0;
  if (!leerRegistroMPU(mpu_addr, REG_INT_ENABLE, avisos)) return false;
  if (!leerRegistroMPU(mpu_addr, REG_FF_THR, umbral)) return false;
  if (!leerRegistroMPU(mpu_addr, REG_FF_DUR, duracion)) return false;
  ok = avisos == INT_CAIDA_LIBRE && umbral == umbral_ff && duracion == FF_DUR_MS;
  return true;
}

// Comprueba que el MPU siga despierto, con el acelerometro encendido, en el rango de +-8G
// y, si esta vigilando solo, con la interrupcion programada. Devuelve false si no responde.
static bool revisarConfigMPU(bool &configOk) {
  uint8_t energia = 0, ejes = 0, rango = 0;
  if (!leerRegistroMPU(mpu_addr, REG_PWR_MGMT_1, energia)) return false;
  if (!leerRegistroMPU(mpu_addr, REG_PWR_MGMT_2, ejes)) return false;
  if (!leerRegistroMPU(mpu_addr, REG_ACCEL_CONFIG, rango)) return false;
  configOk = !(energia & 0x40) && !(ejes & 0x38) && (rango & 0x18) == 0x10;
  if (configOk && en_vigilancia) return revisarInterrupcionMPU(configOk);
  return true;
}

// Deja al MPU vigilando solo: avisa por INT unicamente cuando detecta caida libre.
// Devuelve false si no quedo bien programado: en ese caso hay que seguir midiendo.
static bool armarVigilancia() {
  float umbralEje = cfg.caidaLibreG < FF_EJE_MAX_G ? cfg.caidaLibreG : FF_EJE_MAX_G;
  int cuentas = (int)(umbralEje * 500.0f);   // 2 mg por unidad
  if (cuentas < 1) cuentas = 1;
  if (cuentas > 255) cuentas = 255;
  umbral_ff = (uint8_t)cuentas;

  // Primero se apagan los avisos y se limpia lo viejo: desde que se programa la caida libre,
  // cualquier aviso es nuevo y no se puede perder
  uint8_t pendiente = 0;
  if (!escribirRegistroMPU(mpu_addr, REG_INT_ENABLE, 0x00)) return false;
  if (!escribirRegistroMPU(mpu_addr, REG_FF_THR, umbral_ff)) return false;
  if (!escribirRegistroMPU(mpu_addr, REG_FF_DUR, FF_DUR_MS)) return false;
  if (!leerRegistroMPU(mpu_addr, REG_INT_STATUS, pendiente)) return false;
  if (sem_muestra_mpu) xSemaphoreTake(sem_muestra_mpu, 0);
  aviso_mpu = false;
  if (!escribirRegistroMPU(mpu_addr, REG_INT_ENABLE, INT_CAIDA_LIBRE)) return false;

  bool ok = false;
  if (!revisarInterrupcionMPU(ok) || !ok) return false;
  en_vigilancia = true;
  nivel_movimiento = 0.0f;
  return true;
}

// Vuelve a leer el acelerometro a 50 Hz (si falla la interrupcion, igual se lee cada 25 ms)
static void activarMuestreo(unsigned long ahora) {
  escribirRegistroMPU(mpu_addr, REG_INT_PIN_CFG, 0x30);
  escribirRegistroMPU(mpu_addr, REG_INT_ENABLE, INT_DATO_LISTO);
  en_vigilancia = false;
  muestreo_desde = ahora;
}

// Cuanto esperar la proxima interrupcion: en vigilancia la tarea duerme
uint32_t esperaSugeridaMPU() {
  return en_vigilancia ? ESPERA_VIGILANCIA_MS : 25;
}

static void IRAM_ATTR isrMuestraMPU() {
  BaseType_t despertar = pdFALSE;
  aviso_mpu_en = millis();
  aviso_mpu = true;
  if (sem_muestra_mpu) xSemaphoreGiveFromISR(sem_muestra_mpu, &despertar);
  if (despertar) portYIELD_FROM_ISR();
}

static void prepararInterrupcionMPU() {
  if (sem_muestra_mpu == NULL) sem_muestra_mpu = xSemaphoreCreateBinary();
  if (!interrupcion_mpu_activa && sem_muestra_mpu != NULL) {
    pinMode(PIN_INT_MPU, INPUT_PULLDOWN);
    attachInterrupt(digitalPinToInterrupt(PIN_INT_MPU), isrMuestraMPU, RISING);
    interrupcion_mpu_activa = true;
  }
}

// Espera la proxima muestra del acelerometro
bool esperarMuestraMPU(uint32_t timeoutMs) {
  if (!interrupcion_mpu_activa || sem_muestra_mpu == NULL) {
    vTaskDelay(pdMS_TO_TICKS(timeoutMs));
    return false;
  }
  return xSemaphoreTake(sem_muestra_mpu, pdMS_TO_TICKS(timeoutMs)) == pdTRUE;
}

float obtenerNivelMovimiento() {
  return detector_dormido ? 0.0f : nivel_movimiento;
}

static bool leerAceleracionG(float &x_g, float &y_g, float &z_g) {
  Wire.beginTransmission(mpu_addr);
  Wire.write(REG_ACCEL_XOUT_H);
  if (Wire.endTransmission(false) != 0) {
    return false;
  }

  uint8_t recibidos = Wire.requestFrom(mpu_addr, (uint8_t)6, (uint8_t)true);
  if (recibidos != 6) {
    return false;
  }

  int16_t rawX = (int16_t)((Wire.read() << 8) | Wire.read());
  int16_t rawY = (int16_t)((Wire.read() << 8) | Wire.read());
  int16_t rawZ = (int16_t)((Wire.read() << 8) | Wire.read());

  // En rango +-8G la sensibilidad es 4096 LSB/g
  x_g = (float)rawX / CUENTAS_POR_G;
  y_g = (float)rawY / CUENTAS_POR_G;
  z_g = (float)rawZ / CUENTAS_POR_G;
  return true;
}

void dormirDetector() {
  if (mpu_iniciado && !detector_dormido) {
    escribirRegistroMPU(mpu_addr, REG_PWR_MGMT_1, 0x40); // Bit 6 = SLEEP
    posible_caida_libre = false;
    confirmando_caida = false;
    nivel_movimiento = 0.0f;
    posible_impacto_previo = false;
    en_vigilancia = false;
    detector_dormido = true;
  }
}

void despertarDetector() {
  if (mpu_iniciado && detector_dormido) {
    // Si no se pudo configurar, detectarCaidas() lo vuelve a intentar
    if (!configurarHardwareMPU(mpu_addr)) mpu_iniciado = false;
    posible_caida_libre = false;
    posible_impacto_previo = false;
    primera_muestra = true;
    detector_dormido = false;
  }
}

bool estaDetectorDormido() {
  return detector_dormido;
}

// Parametros configurables
static float limitar(float v, float minimo, float maximo) {
  return v < minimo ? minimo : (v > maximo ? maximo : v);
}

static void cargarConfigCaidas() {
  Preferences prefs;
  prefs.begin("caidas", true);
  cfg.caidaLibreG = prefs.getFloat("libre", CONFIG_FABRICA.caidaLibreG);
  cfg.impactoG = prefs.getFloat("impacto", CONFIG_FABRICA.impactoG);
  cfg.ventanaMinMs = prefs.getUShort("ventmin", CONFIG_FABRICA.ventanaMinMs);
  cfg.ventanaMs = prefs.getUShort("ventana", CONFIG_FABRICA.ventanaMs);
  cfg.quietoG = prefs.getFloat("quieto", CONFIG_FABRICA.quietoG);
  cfg.proporcionQuieto = prefs.getFloat("prop", CONFIG_FABRICA.proporcionQuieto);
  cfg.confirmacionMs = prefs.getUShort("conf", CONFIG_FABRICA.confirmacionMs);
  prefs.end();
  aplicarConfigCaidas(cfg);
  cfg_cargada = true;
}

ConfigCaidas obtenerConfigCaidas() {
  return cfg;
}

void aplicarConfigCaidas(const ConfigCaidas &c) {
  ConfigCaidas n = c;
  n.caidaLibreG = limitar(n.caidaLibreG, 0.10f, 0.95f);
  n.impactoG = limitar(n.impactoG, 1.20f, 9.00f);
  n.ventanaMs = (uint16_t)limitar(n.ventanaMs, 200, 2000);
  n.ventanaMinMs = (uint16_t)limitar(n.ventanaMinMs, 0, 1500);
  // El minimo siempre queda al menos 100 ms por debajo del maximo
  if (n.ventanaMinMs + 100 > n.ventanaMs) n.ventanaMinMs = n.ventanaMs > 100 ? n.ventanaMs - 100 : 0;
  n.quietoG = limitar(n.quietoG, 0.05f, 1.00f);
  n.proporcionQuieto = limitar(n.proporcionQuieto, 0.30f, 1.00f);
  n.confirmacionMs = (uint16_t)limitar(n.confirmacionMs, 1000, 8000);
  cfg = n;
}

void guardarConfigCaidas() {
  Preferences prefs;
  prefs.begin("caidas", false);
  prefs.putFloat("libre", cfg.caidaLibreG);
  prefs.putFloat("impacto", cfg.impactoG);
  prefs.putUShort("ventmin", cfg.ventanaMinMs);
  prefs.putUShort("ventana", cfg.ventanaMs);
  prefs.putFloat("quieto", cfg.quietoG);
  prefs.putFloat("prop", cfg.proporcionQuieto);
  prefs.putUShort("conf", cfg.confirmacionMs);
  prefs.end();
}

void restaurarConfigCaidas() {
  cfg = CONFIG_FABRICA;
  guardarConfigCaidas();
}

void activarModoCalibracion(bool activo) {
  bool estabaActivo = modo_calibracion;
  modo_calibracion = activo;
  inicio_calibracion = millis();
  calib_cantidad = 0;
  calib_evento = EVENTO_NINGUNO;
  if (activo || estabaActivo) {
    // Al entrar y al salir se arranca de cero: una prueba a medias no puede terminar en una alerta real
    confirmando_caida = false;
    posible_caida_libre = false;
  }
}

bool enModoCalibracion() {
  if (modo_calibracion && millis() - inicio_calibracion >= CALIB_MAX_MS) activarModoCalibracion(false);
  return modo_calibracion;
}

static void registrarEventoCalibracion(uint8_t evento, uint16_t valor) {
  if (!modo_calibracion) return;
  calib_evento = evento;
  calib_valor = valor;
}

// Junta muestras y las manda a la app de a 5 (10 paquetes por segundo)
static void registrarMuestraCalibracion(float a_res) {
  if (!enModoCalibracion()) return;
  float mg = a_res * 1000.0f;
  if (mg > 65000.0f) mg = 65000.0f;
  calib_muestras[calib_cantidad++] = (uint16_t)mg;
  if (calib_cantidad < CALIB_MUESTRAS_POR_PAQUETE) return;

  // Paquete: [cantidad][muestras uint16 LE en mg][evento][valor uint16 LE]
  uint8_t paquete[1 + CALIB_MUESTRAS_POR_PAQUETE * 2 + 3];
  size_t i = 0;
  paquete[i++] = calib_cantidad;
  for (uint8_t k = 0; k < calib_cantidad; k++) {
    paquete[i++] = calib_muestras[k] & 0xFF;
    paquete[i++] = calib_muestras[k] >> 8;
  }
  paquete[i++] = calib_evento;
  paquete[i++] = calib_valor & 0xFF;
  paquete[i++] = calib_valor >> 8;
  enviarCalibracionBLE(paquete, i);
  calib_cantidad = 0;
  calib_evento = EVENTO_NINGUNO;
}

void inicializarDetector() {
  if (!cfg_cargada) cargarConfigCaidas();
  if (probarDireccionMPU(MPU_ADDR_PRIMARIA)) {
    mpu_addr = MPU_ADDR_PRIMARIA;
  } else if (probarDireccionMPU(MPU_ADDR_SECUNDARIA)) {
    mpu_addr = MPU_ADDR_SECUNDARIA;
  } else {
    mpu_iniciado = false;
    return;
  }

  if (!configurarHardwareMPU(mpu_addr)) {
    mpu_iniciado = false;
    return;
  }

  // Solo el MPU6050 original tiene deteccion de caida libre (el MPU6500 responde 0x70)
  uint8_t modelo = 0;
  soporta_caida_libre = leerRegistroMPU(mpu_addr, REG_WHO_AM_I, modelo) && modelo == 0x68;

  prepararInterrupcionMPU();
  mpu_iniciado = true;
  detector_dormido = false;
  posible_caida_libre = false;
  posible_impacto_previo = false;
  primera_muestra = true;
}

bool hayAlertaCaida() {
  return estado_alarma;
}

static void activarAlarmaCaida(unsigned long ahora, float a_res) {
  estado_alarma = true;
  tiempo_inicio_alarma = ahora;
  confirmando_caida = false;
  posible_caida_libre = false;
  posible_impacto_previo = false;
  aviso_visto = false;
  aviso_activo = true;
  inicio_aviso = ahora;
  enviarAlertaCaidaBLE(true);
}

bool alarmaVibrando() {
  return hayAvisoActivo();
}

bool avisoVisto() {
  return aviso_visto;
}

void marcarAvisoActivo() {
  aviso_activo = true;
  aviso_visto = false;
  inicio_aviso = millis();
}

bool hayAvisoActivo() {
  if ((aviso_activo || estado_alarma) && millis() - inicio_aviso >= AVISO_MAX_MS) {
    aviso_activo = false;
    estado_alarma = false;
    aviso_visto = false;
  }
  return aviso_activo || estado_alarma;
}

void detenerVibracionAlarma() {
  aviso_visto = true;
}

void detectarCaidas() {
  unsigned long ahora = millis();

  // Si no se detecto al inicio, reintentar cada 1 segundo sin bloquear el sistema
  if (!mpu_iniciado) {
    if (ahora - ultimo_intento_init >= 1000) {
      ultimo_intento_init = ahora;
      inicializarDetector();
    }
    return;
  }

  if (detector_dormido) return;

  // 1. MODO ALARMA ACTIVA (se resetea automaticamente tras 15s para volver a vigilar)
  if (estado_alarma) {
    if (ahora - tiempo_inicio_alarma >= 15000) {
      estado_alarma = false;
      enviarAlertaCaidaBLE(false);
    }
    return;
  }

  // En la calibracion se grafican todas las muestras
  if (en_vigilancia && modo_calibracion) activarMuestreo(ahora);

  // El MPU vigila solo: sin caida libre no se lee ninguna muestra
  if (en_vigilancia) {
    uint8_t estado = 0;
    if (!leerRegistroMPU(mpu_addr, REG_INT_STATUS, estado)) {
      mpu_iniciado = false;
      return;
    }
    bool aviso = aviso_mpu;   // despues de leer el estado, para no perder un aviso que llegue justo
    if (aviso || (estado & INT_CAIDA_LIBRE)) {
      // El MPU vio la caida libre: seguir midiendo a 50 Hz para ver si hay impacto.
      // Cuenta desde que aviso, aunque el bus I2C haya estado ocupado.
      tiempo_caida_libre = (aviso ? aviso_mpu_en : ahora) - FF_DUR_MS;
      posible_caida_libre = true;
      primera_muestra = true;
      activarMuestreo(ahora);
      return;
    }
  }

  // Si el MPU se reinicio o se durmio, se vuelve a configurar sin esperar a que alguien entre a la calibracion
  if (ahora - ultima_revision_mpu >= REVISION_MPU_MS) {
    ultima_revision_mpu = ahora;
    bool configOk = false;
    if (!revisarConfigMPU(configOk)) {
      mpu_iniciado = false;
      return;
    }
    if (!configOk) {
      posible_caida_libre = false;
      if (!configurarHardwareMPU(mpu_addr)) mpu_iniciado = false;
      return;
    }
  }
  if (en_vigilancia) return;

  // Sin nada en curso, despues de un rato el MPU vuelve a vigilar solo. Antes se comprueba que
  // el pin INT funcione; si no, se sigue midiendo y se vuelve a probar mas tarde.
  if (soporta_caida_libre && interrupcion_mpu_activa && !modo_calibracion && !posible_caida_libre && !confirmando_caida &&
      ahora - muestreo_desde >= VENTANA_MUESTREO_MS) {
    bool intFunciona = millis() - aviso_mpu_en < INT_RECIENTE_MS;
    if (!intFunciona || !armarVigilancia()) activarMuestreo(ahora);
    return;
  }

  // 2. MODO VIGILANCIA: lectura directa por registros I2C
  float x_g = 0.0f, y_g = 0.0f, z_g = 0.0f;
  if (!leerAceleracionG(x_g, y_g, z_g)) {
    // Si hubo un fallo de lectura I2C, reconfigurar en el proximo ciclo
    mpu_iniciado = false;
    return;
  }

  float a_res = sqrtf((x_g * x_g) + (y_g * y_g) + (z_g * z_g));

  // Si devuelve exactamente 0.00g es porque el chip se durmio o reseteo: despertar al instante
  if (a_res < 0.01f) {
    configurarHardwareMPU(mpu_addr);
    return;
  }

  // Nivel de movimiento de la muñeca (lo usa el MAX30102 para descartar latidos)
  float desvio = fabsf(a_res - 1.0f);
  nivel_movimiento = nivel_movimiento + ALFA_MOVIMIENTO * (desvio - nivel_movimiento);

  // PASO 2: despues de un impacto, confirmar que la persona quedo quieta
  if (confirmando_caida) {
    unsigned long desdeImpacto = ahora - tiempo_impacto;
    if (desdeImpacto >= TIEMPO_REBOTE_MS) {
      muestras_confirmacion++;
      if (desvio < cfg.quietoG) muestras_quietas++;
    }
    if (desdeImpacto >= cfg.confirmacionMs) {
      float proporcion = muestras_confirmacion > 0 ? (float)muestras_quietas / muestras_confirmacion : 0.0f;
      uint16_t porcentaje = (uint16_t)(proporcion * 100.0f + 0.5f);
      if (proporcion >= cfg.proporcionQuieto) {
        if (modo_calibracion) {
          // Modo prueba: se informa a la app pero no se dispara la alerta real
          registrarEventoCalibracion(EVENTO_CONFIRMADA, porcentaje);
          confirmando_caida = false;
        } else {
          activarAlarmaCaida(ahora, g_impacto);
        }
      } else {
        registrarEventoCalibracion(EVENTO_DESCARTADA, porcentaje);
        confirmando_caida = false;
      }
    }
    registrarMuestraCalibracion(a_res);
    return;
  }

  // PASO 1: caida libre y despues impacto dentro de la ventana de tiempo
  if (a_res < cfg.caidaLibreG && !posible_caida_libre) {
    registrarEventoCalibracion(EVENTO_CAIDA_LIBRE, (uint16_t)(a_res * 1000.0f));
    posible_caida_libre = true;
    tiempo_caida_libre = ahora;
  }

  unsigned long desdeCaidaLibre = ahora - tiempo_caida_libre;
  if (a_res > cfg.impactoG && posible_caida_libre && desdeCaidaLibre < cfg.ventanaMinMs) {
    // Impacto demasiado rapido: fue un gesto del brazo, no una caida
    registrarEventoCalibracion(EVENTO_MUY_RAPIDO, (uint16_t)desdeCaidaLibre);
    posible_caida_libre = false;
    registrarMuestraCalibracion(a_res);
    return;
  }

  if (a_res > cfg.impactoG && posible_caida_libre && desdeCaidaLibre <= cfg.ventanaMs) {
    registrarEventoCalibracion(EVENTO_IMPACTO, (uint16_t)(a_res * 1000.0f));
    confirmando_caida = true;
    tiempo_impacto = ahora;
    g_impacto = a_res;
    muestras_confirmacion = 0;
    muestras_quietas = 0;
    posible_caida_libre = false;
    registrarMuestraCalibracion(a_res);
    return;
  }

  // Expirar la ventana de caida libre
  if (posible_caida_libre && (ahora - tiempo_caida_libre > cfg.ventanaMs)) {
    posible_caida_libre = false;
  }
  registrarMuestraCalibracion(a_res);
}

// Cancela la alarma desde la pulsera (el paciente toco el sensor tactil)
void cancelarAlarmaCaida() {
  aviso_activo = false;
  aviso_visto = false;
  if (!estado_alarma) return;
  estado_alarma = false;
  confirmando_caida = false;
  posible_caida_libre = false;
}
