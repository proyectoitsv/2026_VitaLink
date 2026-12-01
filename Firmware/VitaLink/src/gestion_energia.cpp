/* 
 * Archivo: gestion_energia.cpp
 * Descripción: Módulo de gestión de energía para la medición de batería LiPo en tiempo real
 */

#include <Arduino.h>
#include <esp_attr.h>     // RTC_DATA_ATTR
#include <esp_system.h>   // esp_reset_reason
#include <Preferences.h>
#include <time.h>
#include "gestion_energia.h" 

// Curva tipica de una LiPo de una celda (de mayor a menor). No es una recta: en el medio es casi plana.
// Para ajustarla a esta bateria hay que medir una descarga completa.
struct PuntoCurva { float tension; float porcentaje; };
static const PuntoCurva CURVA[] = {
    {4.17f, 100}, {4.13f, 95}, {4.10f, 90}, {4.07f, 85}, {4.02f, 80}, {3.98f, 75}, {3.95f, 70},
    {3.91f, 65},  {3.87f, 60}, {3.85f, 55}, {3.84f, 50}, {3.82f, 45}, {3.80f, 40}, {3.79f, 35},
    {3.77f, 30},  {3.75f, 25}, {3.73f, 20}, {3.71f, 15}, {3.69f, 10}, {3.61f, 5},  {3.27f, 0}
};
static const int PUNTOS_CURVA = sizeof(CURVA) / sizeof(CURVA[0]);

#define GRUPOS_ADC          8       // Grupos de lecturas repartidos en ~35 ms
#define LECTURAS_POR_GRUPO  4
#define GRUPOS_DESCARTADOS  2       // Se descartan los 2 mas bajos y los 2 mas altos (picos de la radio)

// Porcentaje. Al poner el cargador la tension sube aunque la bateria todavia no se haya cargado:
// el porcentaje se congela, se mide cuanto subio y esa diferencia se descuenta mientras carga.
#define LECTURAS_FILTRO       30      // Promedio de unos 30 s
#define LECTURAS_MIN          5       // Con menos lecturas todavia no se usa el promedio
#define ASENTAR_S             60      // Al poner o sacar el cargador, el porcentaje se congela 1 min
#define PROMEDIAR_S           30      // y la tension nueva se promedia en los ultimos 30 s
#define COMPENSACION_MAX_V    0.15f   // Lo maximo que se descuenta
#define COMPENSACION_BAJA_V   0.06f   // Con menos de 15% la curva es muy empinada y descontaria de mas
#define PORCENTAJE_BAJA       15.0f
#define S_POR_PUNTO_SUBE      45.0f   // Cargando sube como mucho 1% cada 45 s
#define S_POR_PUNTO_BAJA      20.0f   // Sin cargador baja como mucho 1% cada 20 s
#define PASO_MAX_S            120     // Tiempo maximo que se cuenta entre dos calculos
// Final de la carga: la tension queda fija en 4,2 V y la corriente baja, asi que la tension ya no alcanza
#define TENSION_FINAL_V       4.16f   // Desde aca se pasa del 90% (o cuando se detecta la carga completa)
#define PORCENTAJE_FINAL      90.0f
#define S_POR_PUNTO_FINAL     180.0f  // y sube como mucho 1% cada 3 min
#define TENSION_FIJA_V        4.15f   // La diferencia a descontar se achica a medida que baja la corriente
#define COMPENSACION_TAU_S    1200.0f
// Carga completa: al final la tension deja de subir. El ADC puede medir un poco menos que los 4,2 V reales,
// asi que no se espera un valor exacto: alcanza con que quede quieta cerca del maximo durante un buen rato.
// La tension mas alta de esa carga se toma como "llena" y corrige solo la parte alta de la medicion.
#define TENSION_CARGADOR_V    4.20f   // Tension final del cargador
#define TENSION_MESETA_V      4.10f   // Con menos que esto nunca se considera llena
#define CAMBIO_MESETA_V       0.010f  // Quieta: no cambia mas que esto
#define MESETA_S              1800.0f // durante 30 min
#define AJUSTE_MAX_V          0.08f
#define AJUSTE_CAMBIO_V       0.005f  // Se guarda solo si cambio al menos esto (cuida la flash)
#define AJUSTE_DESDE_V        3.95f   // Hasta aca no se corrige nada
#define AJUSTE_COMPLETO_V     4.10f   // y desde aca se corrige todo
// Sin cargador el porcentaje no sube, salvo que este muy por debajo durante un buen rato
#define DIFERENCIA_CORREGIR   15.0f
#define PORCENTAJE_CASI_LLENA 98.0f   // Con la tension de una bateria llena alcanza con una diferencia menor:
#define DIFERENCIA_LLENA      5.0f    // si no, del 90% nunca podria subir
#define CORREGIR_S            300
#define MARGEN_MOSTRAR        3.5f    // Se muestra de a 5%: cambia recien al alejarse 3,5% del valor mostrado

// Deteccion de carga: no hay un pin que mida los 5 V, se deduce de la tension de la bateria.
// Los pads tactiles solo dan una pista (se apoyo o se saco el cargador) que baja los umbrales.
#define REPOSO_MOTOR_MIN_MS 300UL   // Tras vibrar, la tension tarda en recuperarse: no se usa
#define REPOSO_MOTOR_MAX_MS 2000UL  // Se espera mas cuanto mas largo fue el pulso (4 veces su duracion)
#define REPOSO_POR_PULSO    4UL
#define ESPERA_INICIAL_MS   5000UL  // Al encender (o tras una pausa larga) se espera a que se asiente
#define PAUSA_MAX_MS        10000UL // Con una pausa mayor entre lecturas validas se empieza de cero
#define RECUPERACION_MS     60000UL // Tras esa pausa la bateria sube sola: no se mira la tendencia

// Salto rapido (al poner o sacar el cargador): una lectura cada 200 ms.
// Las 3 nuevas (0,6 s) se comparan con las 20 anteriores (unos 4 s): si un consumo corto baja la tension
// y despues se corta, entre las anteriores quedan lecturas de antes de la baja y no se detecta un salto.
#define RAPIDAS_NUEVAS      3
#define RAPIDAS_VIEJAS      20
#define MAX_RAPIDAS         30
#define PAUSA_RAPIDAS_MS    5000UL
#define VIEJAS_AL_SACAR     8       // Al sacarlo alcanza con 1,6 s: si era otro consumo, se corrige solo
#define CAIDA_RAPIDA_V      0.020f  // Caida de golpe al sacarlo (con la pista de los pads, SALTO_CON_PISTA_V)
#define RECUPERAR_MS        10000UL // Si en este tiempo la tension vuelve a donde estaba, seguia enchufado
#define RECUPERAR_PARTE     0.75f   // Tiene que recuperar al menos el 75% de lo que cayo
#define PISTA_TOQUE_MS      3000UL  // Un pad recien tocado puede ser el cargador apoyandose

// Salto lento: las ultimas 3 lecturas contra 4 anteriores (una lectura por segundo)
#define MAX_MUESTRAS        12
#define MUESTRAS_NUEVAS     3
#define MUESTRAS_VIEJAS     4
#define SALTO_CARGA_V       0.025f  // Sin pista de los pads
#define SALTO_CON_PISTA_V   0.015f  // Con el cargador recien apoyado o recien sacado
#define PISTA_SALTO_MS      12000UL

// Tendencia: promedios de 5 lecturas (unos 5 s cada uno)
#define LECTURAS_POR_BLOQUE 5
#define MAX_BLOQUES         48      // ~4 min
#define BLOQUES_NORMAL      24      // ~2 min
#define SUBIDA_NORMAL_V     0.015f
#define TENSION_BAJA_V      3.65f
#define BLOQUES_BAJA        10      // ~50 s: con poca bateria la tension sube rapido al cargar
#define SUBIDA_BAJA_V       0.010f
#define BLOQUES_PISTA       8       // ~40 s: si ademas los pads notaron el cargador
#define SUBIDA_PISTA_V      0.006f
#define PISTA_TENDENCIA_MS  90000UL
#define CUARTO_MIN          0.18f   // Cargando sube parejo: cada cuarto aporta al menos el 18% de la subida
#define CUARTO_PISTA_MIN    0.10f   // Con la pista de los pads alcanza con el 10%
#define MITAD_MIN           0.25f   // Para ver si baja se mira por mitades
#define BAJADA_V            0.005f  // Cargando nunca baja: si baja esto en ~4 min, no esta cargando

// Cargando la tension no baja: si cae esto desde su maximo, se saco el cargador
#define CAIDA_MAXIMO_V      0.020f
#define CAIDA_LLENA_V       0.035f  // Casi llena baja un poco sola cuando termina de cargar
#define TENSION_LLENA_V     4.10f

// Al despertar del sueño profundo se compara con la tension de antes de dormir
#define COMPARAR_SUENO_MS   60000UL
#define SALTO_SUENO_V       0.040f  // Mas alto: durmiendo la bateria se recupera un poco sola

static float Tension_bruto         = 0.0f; // Promedio de cuentas ADC (0 - 4095)
static float Tension_pin           = 0.0f; // Tensión medida en el pin del divisor (V)
static float Tension               = 0.0f; // Tensión promediada de la batería LiPo (V)
static int   lecturasFiltro        = 0;    // Cuantas lecturas tiene el promedio
static bool  revisarInicio         = true; // Al arrancar se compara el valor guardado con la tension
static bool  sinValorGuardado      = false;
static int   segundosPorDebajo     = 0;    // Hace cuanto el porcentaje esta muy por debajo de lo que dice la tension

// El porcentaje tambien se conserva durante el sueño profundo. En la memoria permanente se guarda
// el valor mostrado, para despues de un reinicio o de quedarse sin bateria.
RTC_DATA_ATTR static float  Porcentaje_bruto     = -1.0f; // Con decimales (-1 = todavia no hay valor)
RTC_DATA_ATTR static float  Porcentaje_final     = 0.0f;  // El que se muestra, de a 5%
RTC_DATA_ATTR static float  compensacion         = 0.0f;  // Tension que se descuenta mientras carga
RTC_DATA_ATTR static bool   cargabaPorcentaje    = false; // Estado de carga en el calculo anterior
RTC_DATA_ATTR static bool   asentando            = false; // Porcentaje congelado
RTC_DATA_ATTR static time_t cambioCargaEn        = 0;     // time() sigue contando durante el sueño profundo
RTC_DATA_ATTR static time_t ultimoCalculo        = 0;
RTC_DATA_ATTR static float  ajusteLlena          = 0.0f;  // Cuanto mide de menos con la bateria llena
RTC_DATA_ATTR static bool   cargaCompleta        = false;
RTC_DATA_ATTR static float  tensionMeseta        = 0.0f;  // Nivel en el que la tension esta quieta
RTC_DATA_ATTR static float  segundosMeseta       = 0.0f;  // y hace cuanto
RTC_DATA_ATTR static float  maximaCarga          = 0.0f;  // Tension promediada mas alta de esta carga

static float Tension_instantanea   = 0.0f; // Ultima tension sin filtrar

// Se conservan durante el sueño profundo (la pulsera arranca de nuevo al despertar)
RTC_DATA_ATTR static bool  Cargando          = false;
RTC_DATA_ATTR static float maximaCargando    = 0.0f; // Maximo desde que empezo a cargar
RTC_DATA_ATTR static float referenciaSueno   = 0.0f; // Tension para comparar al despertar

static float muestras[MAX_MUESTRAS];       // Ultimas lecturas validas, de la mas vieja a la mas nueva
static int   cantMuestras          = 0;
static float rapidas[MAX_RAPIDAS];         // Lecturas cada 200 ms, en el mismo orden
static int   cantRapidas           = 0;
static unsigned long ultimaRapida  = 0;
static unsigned long corteEn       = 0;    // Cuando se detecto una caida de golpe (0 = ninguna)
static float nivelRecuperar        = 0.0f; // Si la tension vuelve a este nivel, seguia enchufado
static float bloques[MAX_BLOQUES];         // Promedios para la tendencia, en el mismo orden
static int   cantBloques           = 0;
static float sumaBloque            = 0.0f;
static int   lecturasBloque        = 0;
static unsigned long ultimaValida  = 0;
static unsigned long pausaDesde    = 0;    // Desde cuando se espera a que se asiente la tension
static bool  huboPausaLarga        = false;
static bool  despertoDeSueno       = false;

// Los escriben otras tareas (motor y tactil)
static volatile bool motorEncendido = false;
static volatile unsigned long motorApagadoEn = 0;
static volatile unsigned long motorReposoMs = 0;       // Cuanto esperar desde que se apago
static volatile unsigned long padTocadoEn = 0;         // 0 = sin pista
static volatile unsigned long cargadorApoyadoEn = 0;   // 0 = sin pista
static volatile unsigned long cargadorSacadoEn = 0;


void inicializarModulo(){
    pinMode(PIN_ADC, INPUT);
    analogReadResolution(12);
    // Tras un reinicio por software (por ejemplo, una OTA) la bateria viene de mucho consumo y se recupera sola
    huboPausaLarga = (esp_reset_reason() == ESP_RST_SW);
    despertoDeSueno = (esp_reset_reason() == ESP_RST_DEEPSLEEP);
}

// Lee la tension de la bateria sin tocar el filtro del porcentaje
static void leerTensionInstantanea(){
    long grupos[GRUPOS_ADC];
    long sumaRaw = 0;

    for (int g = 0; g < GRUPOS_ADC; g++) {
        if (g > 0) vTaskDelay(pdMS_TO_TICKS(5));
        long suma = 0;
        for (int i = 0; i < LECTURAS_POR_GRUPO; i++) suma += analogReadMilliVolts(PIN_ADC);
        sumaRaw += analogRead(PIN_ADC);
        // Se insertan ordenados de menor a mayor
        int pos = g;
        while (pos > 0 && grupos[pos - 1] > suma) {
            grupos[pos] = grupos[pos - 1];
            pos--;
        }
        grupos[pos] = suma;
    }

    long sumaMV = 0;
    for (int g = GRUPOS_DESCARTADOS; g < GRUPOS_ADC - GRUPOS_DESCARTADOS; g++) sumaMV += grupos[g];
    int usadas = (GRUPOS_ADC - 2 * GRUPOS_DESCARTADOS) * LECTURAS_POR_GRUPO;

    Tension_bruto = (float)sumaRaw / (float)GRUPOS_ADC;
    float mvPromedio = (float)sumaMV / (float)usadas;
    Tension_pin = mvPromedio / 1000.0f;

    // Tensión instantánea de la lipo
    Tension_instantanea = Tension_pin * FACTOR_DIVISOR_LIPO;
}

void leerVoltajeBateria(){
    leerTensionInstantanea();
}

static float limitar(float valor, float minimo, float maximo){
    if (valor < minimo) return minimo;
    if (valor > maximo) return maximo;
    return valor;
}

float tensionAPorcentaje(float v){
    if (v >= CURVA[0].tension) return 100.0f;
    for (int i = 1; i < PUNTOS_CURVA; i++) {
        const PuntoCurva &alto = CURVA[i - 1];
        const PuntoCurva &bajo = CURVA[i];
        if (v >= bajo.tension) {
            return bajo.porcentaje + (v - bajo.tension) * (alto.porcentaje - bajo.porcentaje) / (alto.tension - bajo.tension);
        }
    }
    return 0.0f;
}

float porcentajeATension(float porcentaje){
    if (porcentaje >= 100.0f) return CURVA[0].tension;
    for (int i = 1; i < PUNTOS_CURVA; i++) {
        const PuntoCurva &alto = CURVA[i - 1];
        const PuntoCurva &bajo = CURVA[i];
        if (porcentaje >= bajo.porcentaje) {
            return bajo.tension + (porcentaje - bajo.porcentaje) * (alto.tension - bajo.tension) / (alto.porcentaje - bajo.porcentaje);
        }
    }
    return CURVA[PUNTOS_CURVA - 1].tension;
}

static float redondearA5(float porcentaje){
    return roundf(porcentaje / 5.0f) * 5.0f;
}

// Corrige la parte alta de la medicion. Abajo de AJUSTE_DESDE_V no cambia nada: ahi la curva es casi plana
// y unos pocos milivoltios serian muchos puntos de diferencia.
static float corregirTension(float v){
    return v + ajusteLlena * limitar((v - AJUSTE_DESDE_V) / (AJUSTE_COMPLETO_V - AJUSTE_DESDE_V), 0.0f, 1.0f);
}

// Primer valor: el guardado si hay, o el que dice la tension
static void iniciarPorcentaje(){
    Preferences prefs;
    prefs.begin("bateria", true);
    int guardado = prefs.getInt("porcentaje", -1);
    float ajuste = prefs.getFloat("ajusteLlena", 0.0f);
    prefs.end();
    ajusteLlena = (ajuste >= 0.0f && ajuste <= AJUSTE_MAX_V) ? ajuste : 0.0f;
    sinValorGuardado = guardado < 0 || guardado > 100;
    Porcentaje_bruto = sinValorGuardado ? tensionAPorcentaje(corregirTension(Tension_instantanea)) : (float)guardado;
    Porcentaje_final = redondearA5(Porcentaje_bruto);
}

// Actualiza el porcentaje mostrado y lo guarda solo cuando cambia (cuida la flash), o la primera vez
static void mostrarPorcentaje(){
    bool cambio = fabsf(Porcentaje_bruto - Porcentaje_final) >= MARGEN_MOSTRAR;
    if (!cambio && !sinValorGuardado) return;
    if (cambio) Porcentaje_final = redondearA5(Porcentaje_bruto);
    sinValorGuardado = false;
    Preferences prefs;
    prefs.begin("bateria", false);
    prefs.putInt("porcentaje", (int)Porcentaje_final);
    prefs.end();
}

// Busca el final de la carga. Usa la tension sin corregir, para no depender de un ajuste anterior.
static void revisarCargaCompleta(float pasaron){
    if (!Cargando || cargaCompleta) return;
    if (Tension > maximaCarga) maximaCarga = Tension;

    // Si se mueve (sube porque todavia carga, o baja porque se saco el cargador) se cuenta de nuevo
    if (Tension < TENSION_MESETA_V || fabsf(Tension - tensionMeseta) > CAMBIO_MESETA_V) {
        tensionMeseta = Tension;
        segundosMeseta = 0.0f;
        return;
    }
    segundosMeseta += pasaron;
    if (segundosMeseta < MESETA_S) return;

    cargaCompleta = true;
    compensacion = 0.0f;
    float ajuste = limitar(TENSION_CARGADOR_V - maximaCarga, 0.0f, AJUSTE_MAX_V);
    if (fabsf(ajuste - ajusteLlena) < AJUSTE_CAMBIO_V) return;
    ajusteLlena = ajuste;
    Preferences prefs;
    prefs.begin("bateria", false);
    prefs.putFloat("ajusteLlena", ajusteLlena);
    prefs.end();
}

// Calcula el porcentaje con la ultima lectura. "lecturaValida": el motor estaba apagado.
static void actualizarPorcentaje(bool lecturaValida){
    time_t ahora = time(NULL);
    if (Porcentaje_bruto < 0.0f) iniciarPorcentaje();

    // Se puso o se saco el cargador: se congela el porcentaje hasta que la tension se asiente
    if (Cargando != cargabaPorcentaje) {
        cargabaPorcentaje = Cargando;
        cambioCargaEn = ahora;
        asentando = true;
        compensacion = 0.0f;
        lecturasFiltro = 0;
        segundosPorDebajo = 0;
        cargaCompleta = false;
        tensionMeseta = 0.0f;
        segundosMeseta = 0.0f;
        maximaCarga = 0.0f;
    }
    if (!lecturaValida || millis() < ESPERA_INICIAL_MS) return;

    long desdeCambio = (long)(ahora - cambioCargaEn);
    if (asentando && desdeCambio < ASENTAR_S - PROMEDIAR_S) return;

    // Al principio es un promedio comun; con 30 lecturas pasa a ser un filtro suave
    if (lecturasFiltro < LECTURAS_FILTRO) lecturasFiltro++;
    if (lecturasFiltro == 1) Tension = Tension_instantanea;
    else Tension += (Tension_instantanea - Tension) / lecturasFiltro;
    if (lecturasFiltro < LECTURAS_MIN) return;

    if (asentando) {
        if (desdeCambio < ASENTAR_S) return;
        asentando = false;
        ultimoCalculo = ahora;
        if (Cargando) {
            // La bateria casi no se cargo en este minuto: toda la diferencia la agrego el cargador
            float maxima = Porcentaje_bruto < PORCENTAJE_BAJA ? COMPENSACION_BAJA_V : COMPENSACION_MAX_V;
            compensacion = limitar(corregirTension(Tension) - porcentajeATension(Porcentaje_bruto), 0.0f, maxima);
        }
    }

    float pasaron = ultimoCalculo == 0 ? 0.0f : limitar((float)(ahora - ultimoCalculo), 0.0f, PASO_MAX_S);
    ultimoCalculo = ahora;

    revisarCargaCompleta(pasaron);
    float corregida = corregirTension(Tension);
    if (Cargando && corregida >= TENSION_FIJA_V) compensacion -= compensacion * pasaron / COMPENSACION_TAU_S;
    float objetivo = tensionAPorcentaje(corregida - compensacion);

    // Al arrancar: si no habia un valor guardado, o la bateria se gasto mucho desde que se guardo
    if (revisarInicio && !Cargando && (sinValorGuardado || Porcentaje_bruto > objetivo + DIFERENCIA_CORREGIR)) {
        Porcentaje_bruto = objetivo;
    }
    revisarInicio = false;

    if (Cargando) {
        // Cargando solo sube
        if (cargaCompleta) objetivo = 100.0f;
        else if (corregida < TENSION_FINAL_V && objetivo > PORCENTAJE_FINAL) objetivo = PORCENTAJE_FINAL;
        float segundosPorPunto = Porcentaje_bruto < PORCENTAJE_FINAL ? S_POR_PUNTO_SUBE : S_POR_PUNTO_FINAL;
        if (objetivo > Porcentaje_bruto) Porcentaje_bruto = fminf(objetivo, Porcentaje_bruto + pasaron / segundosPorPunto);
    } else if (objetivo < Porcentaje_bruto) {
        // Sin cargador baja, pero de a poco
        Porcentaje_bruto = fmaxf(objetivo, Porcentaje_bruto - pasaron / S_POR_PUNTO_BAJA);
        segundosPorDebajo = 0;
    } else {
        // Sin cargador no sube: la tension se recupera sola al bajar el consumo. Solo se corrige si
        // quedo muy por debajo durante 5 min (por ejemplo, si nunca se detecto el cargador)
        float diferencia = objetivo >= PORCENTAJE_CASI_LLENA ? DIFERENCIA_LLENA : DIFERENCIA_CORREGIR;
        bool corregir = objetivo > Porcentaje_bruto &&
                        (objetivo - Porcentaje_bruto >= diferencia || segundosPorDebajo >= CORREGIR_S);
        segundosPorDebajo = corregir ? segundosPorDebajo + (int)pasaron : 0;
        if (segundosPorDebajo >= CORREGIR_S) {
            Porcentaje_bruto = fminf(objetivo, Porcentaje_bruto + pasaron / S_POR_PUNTO_SUBE);
        }
    }
    mostrarPorcentaje();
}

void avisarMotor(bool encendido){
    static unsigned long prendidoEn = 0;   // solo la usa TaskMotor
    unsigned long ahora = millis();
    if (encendido) {
        prendidoEn = ahora;
    } else {
        unsigned long reposo = REPOSO_MOTOR_MIN_MS + (ahora - prendidoEn) * REPOSO_POR_PULSO;
        if (reposo > REPOSO_MOTOR_MAX_MS) reposo = REPOSO_MOTOR_MAX_MS;
        // Un pulso corto no acorta la espera que quedaba de uno largo
        unsigned long pasaron = ahora - motorApagadoEn;
        if (motorApagadoEn != 0 && pasaron < motorReposoMs && motorReposoMs - pasaron > reposo) {
            reposo = motorReposoMs - pasaron;
        }
        motorReposoMs = reposo;
        motorApagadoEn = ahora;   // antes de bajar la bandera
    }
    motorEncendido = encendido;
}

void avisarPadTocado(){ padTocadoEn = millis(); }

void avisarCargadorApoyado(){ cargadorApoyadoEn = millis(); }
void avisarCargadorSacado(){ cargadorSacadoEn = millis(); }

static bool motorEnReposo(){
    unsigned long apagado = motorApagadoEn;   // copiar antes de millis(): otra tarea lo puede cambiar
    return !motorEncendido && (apagado == 0 || millis() - apagado >= motorReposoMs);
}

static bool hayPista(unsigned long desde, unsigned long duracion){
    return desde != 0 && millis() - desde < duracion;
}

// Agrega un valor al final; si la lista esta llena se pierde el mas viejo
static void agregarValor(float *lista, int &cantidad, int maximo, float valor){
    if (cantidad == maximo) {
        for (int i = 1; i < maximo; i++) lista[i - 1] = lista[i];
        cantidad--;
    }
    lista[cantidad++] = valor;
}

static float menorDe(const float *v, int n){
    float r = v[0];
    for (int i = 1; i < n; i++) if (v[i] < r) r = v[i];
    return r;
}

static float mayorDe(const float *v, int n){
    float r = v[0];
    for (int i = 1; i < n; i++) if (v[i] > r) r = v[i];
    return r;
}

static void reiniciarTendencia(){
    cantBloques = 0;
    sumaBloque = 0.0f;
    lecturasBloque = 0;
}

// Salto sostenido: TODAS las lecturas nuevas tienen que superar a TODAS las viejas.
// Asi una sola lectura rara no alcanza. Entre los dos grupos queda al menos una de transicion.
static bool huboSalto(const float *lista, int cantidad, int nuevas, int viejas, float umbral){
    if (cantidad < nuevas + viejas + 1) return false;
    float menorNueva = menorDe(&lista[cantidad - nuevas], nuevas);
    for (int fin = cantidad - nuevas - 1; fin >= viejas; fin--) {
        if (menorNueva - mayorDe(&lista[fin - viejas], viejas) >= umbral) return true;
    }
    return false;
}

// Lo mismo pero hacia abajo: TODAS las nuevas por debajo de TODAS las viejas.
// Devuelve la tension que habia antes de caer, o 0 si no hubo una caida.
static float nivelAntesDeCaer(const float *lista, int cantidad, int nuevas, int viejas, float umbral){
    if (cantidad < nuevas + viejas + 1) return 0.0f;
    float mayorNueva = mayorDe(&lista[cantidad - nuevas], nuevas);
    for (int fin = cantidad - nuevas - 1; fin >= viejas; fin--) {
        float menorVieja = menorDe(&lista[fin - viejas], viejas);
        if (menorVieja - mayorNueva >= umbral) return menorVieja;
    }
    return 0.0f;
}

// Cuanto tiene que saltar la tension: menos si los pads notaron algo
static float umbralSalto(){
    bool pista = hayPista(cargadorApoyadoEn, PISTA_SALTO_MS) || hayPista(padTocadoEn, PISTA_TOQUE_MS);
    return pista ? SALTO_CON_PISTA_V : SALTO_CARGA_V;
}

// Cambio sostenido (signo 1 = sube, -1 = baja). La ventana se divide en partes iguales y cada una
// tiene que aportar al menos "minimo" del cambio total. Asi se descartan un cambio brusco de consumo
// (todo el cambio en una parte) y la bateria recuperandose sola (sube cada vez mas despacio).
static bool hayTendencia(int cantidad, float umbral, float signo, int partes, float minimo){
    if (cantBloques < cantidad) return false;
    const float *v = &bloques[cantBloques - cantidad];
    float total = (v[cantidad - 2] + v[cantidad - 1] - v[0] - v[1]) / 2.0f * signo;
    if (total < umbral) return false;
    float anterior = (v[0] + v[1]) / 2.0f;
    for (int i = 1; i <= partes; i++) {
        int k = i * (cantidad - 2) / partes;
        float actual = (v[k] + v[k + 1]) / 2.0f;
        if ((actual - anterior) * signo < total * minimo) return false;
        anterior = actual;
    }
    return true;
}

// "nivel" es la tension con la que empieza el estado nuevo
static void cambiarEstadoCarga(bool cargando, float nivel){
    Cargando = cargando;
    maximaCargando = nivel;
    referenciaSueno = nivel;
    // Se empieza de cero: el mismo salto no se puede contar dos veces
    cantMuestras = 0;
    cantRapidas = 0;
    reiniciarTendencia();
    cargadorApoyadoEn = 0;
    cargadorSacadoEn = 0;
    padTocadoEn = 0;
    corteEn = 0;
}

// Se llama cada 200 ms: nota enseguida cuando se pone o se saca el cargador.
// Los cambios lentos los sigue viendo actualizarEstadoCarga().
void revisarCargador(){
    if (!motorEnReposo()) return;
    leerTensionInstantanea();
    if (!motorEnReposo()) return;   // empezo a vibrar durante la lectura

    unsigned long ahora = millis();
    if (ahora < ESPERA_INICIAL_MS) return;
    if (ahora - ultimaRapida > PAUSA_RAPIDAS_MS) cantRapidas = 0;
    ultimaRapida = ahora;

    agregarValor(rapidas, cantRapidas, MAX_RAPIDAS, Tension_instantanea);
    if (cantRapidas < RAPIDAS_NUEVAS) return;
    float menorNueva = menorDe(&rapidas[cantRapidas - RAPIDAS_NUEVAS], RAPIDAS_NUEVAS);

    if (Cargando) {
        float umbral = hayPista(cargadorSacadoEn, PISTA_SALTO_MS) ? SALTO_CON_PISTA_V : CAIDA_RAPIDA_V;
        float antes = nivelAntesDeCaer(rapidas, cantRapidas, RAPIDAS_NUEVAS, VIEJAS_AL_SACAR, umbral);
        if (antes > 0.0f) {
            cambiarEstadoCarga(false, menorNueva);
            // Pudo ser otro consumo: se recuerda hasta donde tendria que volver la tension
            nivelRecuperar = menorNueva + (antes - menorNueva) * RECUPERAR_PARTE;
            corteEn = ahora;
        }
        return;
    }

    bool seRecupero = corteEn != 0 && ahora - corteEn < RECUPERAR_MS && menorNueva >= nivelRecuperar;
    if (seRecupero || huboSalto(rapidas, cantRapidas, RAPIDAS_NUEVAS, RAPIDAS_VIEJAS, umbralSalto())) {
        cambiarEstadoCarga(true, menorNueva);
    }
}

// Detecta si la bateria se esta cargando mirando como cambia su tension (una lectura valida por segundo)
void actualizarEstadoCarga(){
    unsigned long ahora = millis();
    if (ultimaValida != 0 && ahora - ultimaValida > PAUSA_MAX_MS) {
        cantMuestras = 0;
        reiniciarTendencia();
        pausaDesde = ahora;
        huboPausaLarga = true;
    }
    ultimaValida = ahora;
    if (ahora - pausaDesde < ESPERA_INICIAL_MS) return;   // al encender, pausaDesde vale 0

    agregarValor(muestras, cantMuestras, MAX_MUESTRAS, Tension_instantanea);
    if (cantMuestras < MUESTRAS_NUEVAS) return;
    const float *nuevas = &muestras[cantMuestras - MUESTRAS_NUEVAS];
    float menorNueva = menorDe(nuevas, MUESTRAS_NUEVAS);
    float mayorNueva = mayorDe(nuevas, MUESTRAS_NUEVAS);

    // Tendencia: se junta un promedio cada 5 lecturas
    bool bloqueNuevo = false;
    if (!huboPausaLarga || ahora - pausaDesde >= RECUPERACION_MS) {
        sumaBloque += Tension_instantanea;
        if (++lecturasBloque == LECTURAS_POR_BLOQUE) {
            agregarValor(bloques, cantBloques, MAX_BLOQUES, sumaBloque / LECTURAS_POR_BLOQUE);
            sumaBloque = 0.0f;
            lecturasBloque = 0;
            bloqueNuevo = true;
        }
    }

    if (!Cargando) {
        bool empezo = huboSalto(muestras, cantMuestras, MUESTRAS_NUEVAS, MUESTRAS_VIEJAS, umbralSalto());

        // Se enchufo mientras dormia
        bool recienDespierta = despertoDeSueno && ahora < COMPARAR_SUENO_MS;
        if (recienDespierta && referenciaSueno > 0.0f && menorNueva - referenciaSueno >= SALTO_SUENO_V) {
            empezo = true;
        }
        if (bloqueNuevo && !empezo) {
            empezo = hayTendencia(BLOQUES_NORMAL, SUBIDA_NORMAL_V, 1.0f, 4, CUARTO_MIN) ||
                     (mayorNueva < TENSION_BAJA_V && hayTendencia(BLOQUES_BAJA, SUBIDA_BAJA_V, 1.0f, 4, CUARTO_MIN)) ||
                     (hayPista(cargadorApoyadoEn, PISTA_TENDENCIA_MS) && hayTendencia(BLOQUES_PISTA, SUBIDA_PISTA_V, 1.0f, 4, CUARTO_PISTA_MIN));
        }

        // Recien despierta solo baja: asi se nota una carga lenta repartida entre varios sueños.
        // Se usa la mayor de las 3 lecturas para que una baja corta de tension no cambie la referencia.
        if (referenciaSueno == 0.0f || mayorNueva < referenciaSueno || !recienDespierta) {
            referenciaSueno = mayorNueva;
        }
        if (empezo) cambiarEstadoCarga(true, menorNueva);
    } else {
        if (menorNueva > maximaCargando) maximaCargando = menorNueva;

        bool pista = hayPista(cargadorSacadoEn, PISTA_SALTO_MS);
        float caidaMaxima = pista ? SALTO_CON_PISTA_V
                          : (maximaCargando >= TENSION_LLENA_V ? CAIDA_LLENA_V : CAIDA_MAXIMO_V);
        bool termino = maximaCargando - mayorNueva >= caidaMaxima;
        if (bloqueNuevo && !termino && mayorNueva < TENSION_LLENA_V) {
            termino = hayTendencia(MAX_BLOQUES, BAJADA_V, -1.0f, 2, MITAD_MIN);
        }
        if (termino) cambiarEstadoCarga(false, menorNueva);
    }
}

int llamarParaPorcentaje(){
    bool sinMotor = motorEnReposo();
    leerVoltajeBateria();
    // Solo sirven las lecturas con el motor apagado (antes y despues de leer)
    bool valida = sinMotor && motorEnReposo();
    if (valida) actualizarEstadoCarga();
    actualizarPorcentaje(valida);
    return (int)Porcentaje_final;
}

bool estaCargando(){
    return Cargando;
}

float obtenerTension(){
    return Tension_pin;
}

float obtenerTensionLipo(){
    return Tension;
}

float obtenerPorcentajeBruto(){
    return Porcentaje_bruto;
}

float obtenerTensionBruto(){
    return Tension_bruto;
}
