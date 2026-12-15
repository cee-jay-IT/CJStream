// Native Android player bridge (ExoPlayer/Media3). Only exists inside the
// Capacitor Android app - on desktop the web player is used instead.
import { Capacitor } from "@capacitor/core";

let plugin = null;

export const nativePlayerAvailable = () => {
  if (!Capacitor.isNativePlatform()) return false;
  if (plugin === null) {
    try {
      plugin = Capacitor.registerPlugin("NativePlayer");
    } catch {
      plugin = false;
    }
  }
  return !!plugin;
};

export const openNativePlayer = (args) => {
  if (!nativePlayerAvailable()) return Promise.resolve(null);
  return plugin.open(args).catch(() => null);
};
