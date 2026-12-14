// Spatial navigation for TV remotes, gamepads and keyboards.
// Elements opt in with the [data-nav] attribute; Enter / D-pad center activates,
// Back / B / Start / Escape goes back.
import { useEffect, useRef } from "react";

function focusables() {
  return Array.from(document.querySelectorAll("[data-nav]")).filter((el) => {
    if (el.disabled) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
}

function center(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, r };
}

function bestInDirection(current, dir) {
  const c = center(current);
  let best = null;
  let bestScore = Infinity;
  for (const el of focusables()) {
    if (el === current) continue;
    const p = center(el);
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    let primary, ortho;
    if (dir === "left") { primary = -dx; ortho = Math.abs(dy); }
    else if (dir === "right") { primary = dx; ortho = Math.abs(dy); }
    else if (dir === "up") { primary = -dy; ortho = Math.abs(dx); }
    else { primary = dy; ortho = Math.abs(dx); }
    if (primary <= 4) continue;
    const score = primary + ortho * 1.8;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

// Scroll the nearest scrollable ancestor when there is nothing left to focus,
// so a D-pad can always travel to the end of a long page.
function scrollIn(dir, from) {
  let el = from?.parentElement;
  while (el && el !== document.body) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight) break;
    el = el.parentElement;
  }
  const scroller = el && el !== document.body ? el : document.scrollingElement;
  if (!scroller) return;
  const step = Math.round(Math.min(scroller.clientHeight, 900) * 0.6);
  scroller.scrollBy({
    top: dir === "down" ? step : dir === "up" ? -step : 0,
    left: dir === "right" ? step : dir === "left" ? -step : 0,
    behavior: "smooth",
  });
}

function move(dir, from) {
  const current = from || document.activeElement;
  if (!current || (!from && !current.hasAttribute?.("data-nav"))) {
    const all = focusables();
    if (!all.length) return;
    all[0].focus();
    all[0].scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }
  const next = bestInDirection(current, dir);
  if (next) {
    next.focus();
    next.scrollIntoView({ block: "nearest", inline: "nearest" });
  } else {
    scrollIn(dir, current);
  }
}

function activate() {
  const el = document.activeElement;
  if (el && el.hasAttribute?.("data-nav")) el.click();
}

export function goBack() {
  window.dispatchEvent(new CustomEvent("cj:back"));
}

// Modern browsers report named keys; older TV WebViews only report a keyCode.
const KEY_DIR = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
const CODE_DIR = { 19: "up", 20: "down", 21: "left", 22: "right" };
const CODE_ACTIVATE = [23, 66]; // D-pad center / Enter
const CODE_BACK = [4];

export default function useSpatialNav() {
  const ref = useRef({});
  useEffect(() => {
    const keyHandler = (e) => {
      const el = document.activeElement;
      const tag = (el?.tagName || "").toLowerCase();
      const typing = ["input", "textarea"].includes(tag);
      const dir = KEY_DIR[e.key] || CODE_DIR[e.keyCode];
      if (dir) {
        if (typing) {
          // keep left/right for the caret; up/down leaves the field
          if (dir === "up" || dir === "down") {
            e.preventDefault();
            el.blur();
            // keep the field's position as the origin, so focus lands on the
            // nearest control in that direction instead of the first one
            move(dir, el);
          }
          return;
        }
        e.preventDefault();
        move(dir);
        return;
      }
      if (e.key === "Enter" || e.key === " " || e.key === "Select" || CODE_ACTIVATE.includes(e.keyCode)) {
        if (typing) return; // forms handle Enter themselves
        // dropdowns only open from the native key action - click() can't do it
        if (tag === "select") return;
        e.preventDefault();
        activate();
        return;
      }
      if (["Escape", "BrowserBack", "GoBack", "Back"].includes(e.key) || CODE_BACK.includes(e.keyCode)) {
        if (typing) {
          el.blur();
          return;
        }
        e.preventDefault();
        goBack();
      }
    };
    window.addEventListener("keydown", keyHandler);

    let raf;
    const held = {};
    const edge = { a: false, b: false };
    const HOLD_DELAY = 260;
    const loop = () => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = Array.from(pads).find(Boolean);
      if (pad) {
        const ax = pad.axes[0] || 0;
        const ay = pad.axes[1] || 0;
        const dpad = {
          left: pad.buttons[14]?.pressed || ax < -0.6,
          right: pad.buttons[15]?.pressed || ax > 0.6,
          up: pad.buttons[12]?.pressed || ay < -0.6,
          down: pad.buttons[13]?.pressed || ay > 0.6,
        };
        for (const dir of ["left", "right", "up", "down"]) {
          if (dpad[dir]) {
            const now = performance.now();
            const h = held[dir];
            if (!h) {
              held[dir] = { since: now, last: 0 };
              move(dir);
            } else if (now - h.since > HOLD_DELAY && now - h.last > 130) {
              h.last = now;
              move(dir);
            }
          } else {
            delete held[dir];
          }
        }
        const a = !!pad.buttons[0]?.pressed;
        const b = !!pad.buttons[1]?.pressed || !!pad.buttons[9]?.pressed;
        if (a && !edge.a) {
          // with a button focused, press it; otherwise let the active screen
          // (e.g. the player) react - that is how A plays/pauses a video
          if (document.activeElement?.hasAttribute?.("data-nav")) activate();
          else window.dispatchEvent(new CustomEvent("cj:activate"));
        }
        if (b && !edge.b) goBack();
        edge.a = a;
        edge.b = b;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener("keydown", keyHandler);
      cancelAnimationFrame(raf);
    };
  }, []);
}
