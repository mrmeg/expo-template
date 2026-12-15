const { withMainActivity } = require("expo/config-plugins");

const MAIN_COMPONENT_LINE = '  override fun getMainComponentName(): String = "main"\n';

const KEEP_LAUNCH_LINK = `
  /**
   * A link that brings the app back after Android ended it in the background
   * arrives here, before React has started. Keep it as the activity's intent:
   * that is where React Native looks for the link the app was opened with.
   */
  override fun onNewIntent(intent: android.content.Intent) {
    val host = (application as com.facebook.react.ReactApplication).reactHost
    if (host?.currentReactContext == null) setIntent(intent)
    super.onNewIntent(intent)
  }
`;

/**
 * Keeps the link that restarts the app on Android.
 *
 * Android ends apps in the background but remembers their task. A link tapped
 * then rebuilds the activity from its *first* intent and hands the link over in
 * `onNewIntent`, and Expo's activity delegate drops that call until
 * expo-updates has picked a bundle. The link was lost and the app opened Home.
 * Once React runs, links go through its own event as before.
 */
const withAndroidLaunchLink = (config) =>
  withMainActivity(config, (mod) => {
    const { contents } = mod.modResults;
    if (contents.includes("setIntent(intent)")) {
      return mod;
    }
    if (!contents.includes(MAIN_COMPONENT_LINE)) {
      throw new Error("withAndroidLaunchLink: MainActivity no longer has the line it goes after");
    }
    mod.modResults.contents = contents.replace(MAIN_COMPONENT_LINE, MAIN_COMPONENT_LINE + KEEP_LAUNCH_LINK);
    return mod;
  });

module.exports = withAndroidLaunchLink;
