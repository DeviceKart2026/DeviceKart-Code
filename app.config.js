const appJson = require('./app.json');

/** Android 1.0.1 · iOS App Store 1.0.0 */
function resolveAppVersion() {
  const platform = process.env.EAS_BUILD_PLATFORM;
  if (platform === 'ios') return '1.0.0';
  if (platform === 'android') return '1.0.1';
  return appJson.expo?.version || '1.0.1';
}

const appVersion = resolveAppVersion();

module.exports = {
  ...appJson,
  expo: {
    ...appJson.expo,
    version: appVersion,
    extra: {
      ...(appJson.expo.extra || {}),
      appVersion,
    },
  },
};
