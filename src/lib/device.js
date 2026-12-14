// Which shell are we running in? The Electron desktop app vs the Android WebView.
export const isDesktop = () => navigator.userAgent.includes("Electron");
export const isAndroid = () => /Android/i.test(navigator.userAgent);
