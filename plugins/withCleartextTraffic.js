/**
 * Force android:usesCleartextTraffic when the baked API URL is http://.
 * Expo's android.usesCleartextTraffic alone is not always enough on release APKs.
 */
const {
  withAndroidManifest,
  AndroidConfig,
} = require("@expo/config-plugins");

function withCleartextTraffic(config, { enabled = false } = {}) {
  if (!enabled) return config;

  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(
      cfg.modResults
    );
    app.$["android:usesCleartextTraffic"] = "true";
    return cfg;
  });
}

module.exports = withCleartextTraffic;
