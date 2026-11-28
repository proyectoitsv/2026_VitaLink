import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Animatable from 'react-native-animatable';
import { colors, radius } from '../constants/theme';

function Grupo({ titulo, children }) {
  const filas = React.Children.toArray(children);
  return (
    <View style={styles.grupo}>
      {!!titulo && <Text style={styles.grupoTitulo}>{titulo}</Text>}
      <View style={styles.card}>
        {filas.map((fila, i) => (
          <View key={fila.key} style={i > 0 && styles.separador}>{fila}</View>
        ))}
      </View>
    </View>
  );
}

// Sin onPress la fila es solo informativa
function Fila({ icono, color = colors.textSoft, titulo, detalle, onPress, deshabilitada = false }) {
  return (
    <TouchableOpacity
      style={[styles.fila, deshabilitada && styles.filaDeshabilitada]}
      onPress={onPress}
      disabled={!onPress || deshabilitada}
      activeOpacity={0.7}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      <View style={[styles.icono, { backgroundColor: `${color}1F` }]}>
        <MaterialCommunityIcons name={icono} size={21} color={color} />
      </View>
      <View style={styles.textos}>
        <Text style={styles.filaTitulo}>{titulo}</Text>
        <Text style={styles.filaDetalle}>{detalle}</Text>
      </View>
      {!!onPress && <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textFaint} />}
    </TouchableOpacity>
  );
}

// Ajustes del paciente a pantalla completa. "vista" es 'principal' o 'avanzadas'.
// Es un Modal de PatientScreen para usar el estado en vivo de la pulsera.
export default function AjustesPaciente({
  visible, vista, onCambiarVista, onCerrar,
  conectada, version, actualizando,
  onPerfil, onPantallaCompleta, onSegundoPlano, onBuscarActualizacion,
  onCalibrarCaidas, onCalibrarPulso, onReiniciar,
}) {
  const avanzadas = vista === 'avanzadas';
  const volver = () => (avanzadas ? onCambiarVista('principal') : onCerrar());

  return (
    <Modal
      statusBarTranslucent
      navigationBarTranslucent
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={volver}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.btnVolver}
            onPress={volver}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Volver"
          >
            <MaterialCommunityIcons name="chevron-left" size={26} color={colors.textSoft} />
          </TouchableOpacity>
          <View style={styles.textosHeader}>
            {avanzadas && <Text style={styles.kicker}>AJUSTES</Text>}
            <Text style={styles.titulo}>{avanzadas ? 'Opciones avanzadas' : 'Ajustes'}</Text>
          </View>
        </View>

        {/* La key hace que cada vista empiece desde arriba y con su animación */}
        <Animatable.View key={vista} animation="fadeIn" duration={220} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            {avanzadas ? (
              <>
                <View style={styles.aviso}>
                  <MaterialCommunityIcons name="alert-outline" size={20} color={colors.warn} />
                  <Text style={styles.avisoTexto}>
                    Usá estas opciones solo si sabés lo que hacen: las calibraciones cambian cómo la pulsera mide y detecta las caídas.
                  </Text>
                </View>
                {!conectada && (
                  <View style={[styles.aviso, styles.avisoDesconectada]}>
                    <MaterialCommunityIcons name="bluetooth-off" size={20} color={colors.textMuted} />
                    <Text style={styles.avisoTexto}>Conectá la pulsera para usarlas.</Text>
                  </View>
                )}
                <Grupo titulo="CALIBRACIÓN">
                  <Fila
                    icono="chart-bell-curve-cumulative" color={colors.oxygen}
                    titulo="Calibrar detección de caídas"
                    detalle="Movimiento en vivo y ajuste de umbrales"
                    onPress={onCalibrarCaidas} deshabilitada={!conectada}
                  />
                  <Fila
                    icono="heart-pulse" color={colors.heart}
                    titulo="Calibrar sensor de pulso"
                    detalle="Onda del pulso en vivo y ajuste del sensor"
                    onPress={onCalibrarPulso} deshabilitada={!conectada}
                  />
                </Grupo>
                <Grupo titulo="MANTENIMIENTO">
                  <Fila
                    icono="restart" color={colors.warn}
                    titulo="Reiniciar pulsera"
                    detalle="Si se traba o no mide bien"
                    onPress={onReiniciar} deshabilitada={!conectada}
                  />
                </Grupo>
                {!conectada && (
                  <Text style={styles.nota}>
                    Para reiniciarla sin el celular, mantené apretados los dos botones de la pulsera durante 5 segundos hasta que vibre.
                  </Text>
                )}
              </>
            ) : (
              <>
                <Grupo titulo="MI PERFIL">
                  <Fila
                    icono="account-edit-outline" color={colors.accent}
                    titulo="Mi Perfil y Ficha Médica"
                    detalle="Tus datos personales y médicos"
                    onPress={onPerfil}
                  />
                </Grupo>
                <Grupo titulo="ALERTAS">
                  <Fila
                    icono="cellphone-screenshot" color={colors.danger}
                    titulo="Alerta a pantalla completa"
                    detalle="Mostrar la emergencia aunque la app esté cerrada"
                    onPress={onPantallaCompleta}
                  />
                  <Fila
                    icono="battery-heart-variant" color={colors.ok}
                    titulo="Monitoreo en segundo plano"
                    detalle="Evita que Android cierre VitaLink con la pantalla apagada"
                    onPress={onSegundoPlano}
                  />
                </Grupo>
                <Grupo titulo="MI PULSERA">
                  <Fila
                    icono={conectada ? 'bluetooth-connect' : 'bluetooth-off'}
                    color={conectada ? colors.ok : colors.textMuted}
                    titulo={conectada ? 'Pulsera conectada' : 'Pulsera desconectada'}
                    detalle={conectada ? `Versión ${version}` : 'La versión se ve al conectarla'}
                  />
                  <Fila
                    icono="cloud-download-outline" color={colors.oxygen}
                    titulo="Buscar actualización"
                    detalle={conectada ? 'Instalar la última versión en la pulsera' : 'Conectá la pulsera para buscarla'}
                    onPress={onBuscarActualizacion} deshabilitada={!conectada || actualizando}
                  />
                </Grupo>
                <Grupo>
                  <Fila
                    icono="tune-variant" color={colors.textMuted}
                    titulo="Opciones avanzadas"
                    detalle="Calibración y reinicio de la pulsera"
                    onPress={() => onCambiarVista('avanzadas')}
                  />
                </Grupo>
              </>
            )}
          </ScrollView>
        </Animatable.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 42, paddingBottom: 14 },
  btnVolver: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  textosHeader: { flex: 1, marginLeft: 12 },
  kicker: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  titulo: { color: colors.text, fontSize: 22, fontWeight: '800' },
  scroll: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 48 },

  grupo: { marginBottom: 22 },
  grupoTitulo: { color: colors.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 0.9, marginLeft: 4, marginBottom: 8 },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  separador: { borderTopWidth: 1, borderTopColor: colors.border },

  fila: { flexDirection: 'row', alignItems: 'center', minHeight: 68, paddingVertical: 13, paddingHorizontal: 14 },
  filaDeshabilitada: { opacity: 0.4 },
  icono: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, marginLeft: 12, marginRight: 8 },
  filaTitulo: { color: colors.text, fontSize: 15, fontWeight: '700' },
  filaDetalle: { color: colors.textMuted, fontSize: 12.5, fontWeight: '500', lineHeight: 17, marginTop: 2 },

  aviso: { flexDirection: 'row', alignItems: 'center', backgroundColor: `${colors.warn}14`, borderWidth: 1, borderColor: `${colors.warn}44`, borderRadius: radius.md, padding: 14, marginBottom: 16 },
  avisoDesconectada: { backgroundColor: colors.surface, borderColor: colors.border },
  avisoTexto: { flex: 1, color: colors.textSoft, fontSize: 13, lineHeight: 18, marginLeft: 10 },
  nota: { color: colors.textMuted, fontSize: 12.5, lineHeight: 18, marginTop: -8, marginHorizontal: 4 },
});
