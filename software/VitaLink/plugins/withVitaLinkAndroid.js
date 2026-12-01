// Config plugin de Expo: permisos y servicio en primer plano para monitoreo continuo
const { withAndroidColors, withAndroidManifest, withAndroidStyles, withDangerousMod, AndroidConfig } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

// Copia la sirena a res/raw para que el canal de notificación pueda usarla como sonido
const withSonidoAlarma = (config) => withDangerousMod(config, ['android', async (cfg) => {
  const origen = path.join(cfg.modRequest.projectRoot, 'assets', 'sonidos', 'alarma.wav');
  const destinoDir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'raw');
  fs.mkdirSync(destinoDir, { recursive: true });
  fs.copyFileSync(origen, path.join(destinoDir, 'alarma.wav'));
  return cfg;
}]);

// Pantalla de carga: el ícono de VitaLink sobre el mismo fondo oscuro de la app
const withPantallaCarga = (config) => {
  config = withAndroidColors(config, (cfg) => {
    cfg.modResults = AndroidConfig.Colors.assignColorValue(cfg.modResults, { name: 'splashscreen_background', value: '#0B0D10' });
    return cfg;
  });
  config = withAndroidStyles(config, (cfg) => {
    const tema = cfg.modResults.resources.style?.find((s) => s.$.name === 'Theme.App.SplashScreen');
    if (tema) {
      tema.item = (tema.item || []).filter((i) => !['android:windowBackground', 'android:windowSplashScreenBackground'].includes(i.$.name));
      tema.item.push({ $: { name: 'android:windowBackground' }, _: '@drawable/ic_launcher_background' });
      tema.item.push({ $: { name: 'android:windowSplashScreenBackground', 'tools:targetApi': '31' }, _: '@color/splashscreen_background' });
    }
    return cfg;
  });
  return withDangerousMod(config, ['android', async (cfg) => {
    const res = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
    // Queda solo la imagen más grande: Android la achica según la pantalla
    for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi']) fs.rmSync(path.join(res, `drawable-${d}`, 'splashscreen_logo.png'), { force: true });
    fs.mkdirSync(path.join(res, 'drawable-xxxhdpi'), { recursive: true });
    fs.copyFileSync(path.join(cfg.modRequest.projectRoot, 'assets', 'splash-icon.png'), path.join(res, 'drawable-xxxhdpi', 'splashscreen_logo.png'));
    return cfg;
  }]);
};

const PERMISOS = [
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE',
  'android.permission.FOREGROUND_SERVICE_LOCATION',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.USE_FULL_SCREEN_INTENT',
  'android.permission.WAKE_LOCK',
  'android.permission.VIBRATE',
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
  'android.permission.ACCESS_NOTIFICATION_POLICY',
  // "Mostrar sobre otras apps": permite abrir la pantalla de emergencia desde segundo plano
  'android.permission.SYSTEM_ALERT_WINDOW',
];

module.exports = function withVitaLinkAndroid(config) {
  config = withSonidoAlarma(config);
  config = withPantallaCarga(config);
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || 'http://schemas.android.com/tools';

    manifest['uses-permission'] = manifest['uses-permission'] || [];
    for (const p of PERMISOS) {
      if (!manifest['uses-permission'].some((u) => u.$['android:name'] === p)) {
        manifest['uses-permission'].push({ $: { 'android:name': p } });
      }
    }

    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.service = (app.service || []).filter((s) => s.$['android:name'] !== 'app.notifee.core.ForegroundService');
    app.service.push({
      $: {
        'android:name': 'app.notifee.core.ForegroundService',
        'android:exported': 'false',
        'android:foregroundServiceType': 'connectedDevice|location|specialUse',
        'tools:replace': 'android:foregroundServiceType',
      },
      property: [{
        $: {
          'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
          'android:value': 'Monitoreo continuo de alertas de caidas de un paciente vinculado',
        },
      }],
    });

    // Permite que la pantalla de emergencia aparezca aunque el celular esté bloqueado
    const main = app.activity?.find((a) => a.$['android:name'] === '.MainActivity');
    if (main) {
      main.$['android:showWhenLocked'] = 'true';
      main.$['android:turnScreenOn'] = 'true';
    }
    return cfg;
  });
};
