const fs = require('fs');
const path = require('path');
const appJson = require('./app.json');

const ANDROID_PACKAGE = 'com.devicekart.app';

function googleServicesFileForDeviceKart() {
  const filePath = path.join(__dirname, 'google-services.json');
  if (!fs.existsSync(filePath)) {
    console.warn(
      '[devicekart] google-services.json missing — Android push will not work until you add Firebase config for com.devicekart.app and rebuild.',
    );
    return null;
  }
  try {
    const json = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const clients = Array.isArray(json.client) ? json.client : [];
    const hasPackage = clients.some(
      (c) => c?.client_info?.android_client_info?.package_name === ANDROID_PACKAGE,
    );
    if (!hasPackage) {
      console.warn(
        `[devicekart] google-services.json found but missing package "${ANDROID_PACKAGE}".`,
      );
      return null;
    }
    return './google-services.json';
  } catch (e) {
    console.warn('[devicekart] Invalid google-services.json:', e.message);
    return null;
  }
}

function withNotificationsPluginConfig(plugins) {
  const easProfile = process.env.EAS_BUILD_PROFILE || '';
  const apnsMode = easProfile === 'development' ? 'development' : 'production';

  return (plugins || []).map((entry) => {
    if (Array.isArray(entry) && entry[0] === 'expo-notifications') {
      const prev = typeof entry[1] === 'object' && entry[1] !== null ? entry[1] : {};
      return [
        'expo-notifications',
        {
          ...prev,
          mode: apnsMode,
          enableBackgroundRemoteNotifications: true,
        },
      ];
    }
    return entry;
  });
}

const googleServicesFile = googleServicesFileForDeviceKart();

/** Android store listing 1.0.1 · iOS App Store 1.0.0 */
function resolveAppVersion() {
  const platform = process.env.EAS_BUILD_PLATFORM;
  if (platform === 'ios') return '1.0.0';
  if (platform === 'android') return '1.0.1';
  return process.env.EXPO_PUBLIC_APP_VERSION || appJson.expo?.version || '1.0.1';
}

const appVersion = resolveAppVersion();

module.exports = {
  ...appJson,
  expo: {
    ...appJson.expo,
    version: appVersion,
    plugins: withNotificationsPluginConfig(appJson.expo.plugins),
    android: {
      ...appJson.expo.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
    extra: {
      ...(appJson.expo.extra || {}),
      appVersion,
    },
  },
};
