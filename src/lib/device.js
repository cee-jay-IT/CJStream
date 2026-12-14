// Which shell are we running in? The Electron desktop app vs the Android WebView.
export const isDesktop = () => navigator.userAgent.includes("Electron");
export const isAndroid = () => /Android/i.test(navigator.userAgent);

// TV vs phone/tablet: TV boxes have no touch screen, and some report a TV
// user agent. window.__CJ_TV__ can force either HUD (handy for testing).
export const isTV = () => {
  if (typeof window.__CJ_TV__ !== "undefined") return !!window.__CJ_TV__;
  if (!isAndroid()) return false;
  if (/TV|Leanback|AFT[A-Z0-9]|GoogleTV|BRAVIA|SHIELD/i.test(navigator.userAgent)) return true;
  return !("ontouchstart" in window);
};
