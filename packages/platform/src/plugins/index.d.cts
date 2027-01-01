import type { ConfigPlugin } from "expo/config-plugins";

declare const plugin: ConfigPlugin & { withIosSceneLifecycle: ConfigPlugin };
export = plugin;
