/* 
 * Archivo: gestion_energia.h
 * Descripción: DECLARACIÓN de las funciones del módulo de gestión
 * de energía y háptica. Contrato público del módulo.
 */

#ifndef gestion_energia_H
#define gestion_energia_H

#include <Arduino.h>

// ---------------------------------------------------------
// CONSTANTES PÚBLICAS 
// ---------------------------------------------------------
#define PIN_ADC               A3      // Pin del divisor de voltaje 
#define FACTOR_DIVISOR_LIPO   2.005f  // 2 resistencias de 10k calibradas a 4.19V reales

// ---------------------------------------------------------
// DECLARACIÓN DE FUNCIONES PÚBLICAS
// ---------------------------------------------------------

// Inicializa pines, variables y configuración del módulo.
void inicializarModulo();

// Lee la tensión instantánea: calibración de fábrica eFuse, sobremuestreo y descarte de picos.
void leerVoltajeBateria();

// Convierten entre tensión y porcentaje con la curva LiPo (interpolando entre puntos).
float tensionAPorcentaje(float v);
float porcentajeATension(float porcentaje);

// Lee la batería y devuelve el porcentaje a mostrar (de a 5%). Llamar cada 1 s.
int llamarParaPorcentaje();

// Actualiza el estado de carga a partir de como cambia la tension de la bateria.
void actualizarEstadoCarga();

// Busca el salto de tension al poner o sacar el cargador. Llamar cada 200 ms.
void revisarCargador();

// Avisa que el motor se prendio o se apago: mientras vibra, la tension baja y no sirve para detectar la carga.
void avisarMotor(bool encendido);

// Pistas de los pads tactiles: se apoyo o se saco el cargador. Solas no alcanzan, solo bajan los umbrales.
void avisarPadTocado();          // recien se toco un pad: puede ser un dedo o el cargador
void avisarCargadorApoyado();
void avisarCargadorSacado();

// Retorna true si la bateria se esta cargando (llamar despues de llamarParaPorcentaje).
bool estaCargando();

// Retorna la tensión en voltios medida en el pin ADC.
float obtenerTension();

// Retorna la tensión estimada y filtrada de la celda LiPo (en voltios).
float obtenerTensionLipo();

// Retorna el porcentaje continuo con decimales (0.0% - 100.0%) antes de redondear.
float obtenerPorcentajeBruto();

// Retorna el promedio bruto de cuentas ADC (0 - 4095).
float obtenerTensionBruto();

#endif // FIN DEL MODULO_ENERGIA_H