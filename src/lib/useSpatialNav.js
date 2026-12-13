// Spatial navigation for gamepad (dpad/stick) and keyboard arrows.
// Elements opt in with the [data-nav] attribute; Enter/A activates, B/Escape goes back.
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

function move(dir) {
  let current = document.activeElement;
  if (!current || !current.hasAttribute?.("data-nav")) {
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
  }
}

function activate() {
  const el = document.activeElement;
  if (el && el.hasAttribute?.("data-nav")) el.click();
}

export function goBack() {
  window.dispatchEvent(new CustomEvent("cj:back"));
}

export default function useSpatialNav() {
  const ref = useRef({});
  useEffect(() => {
    const state = ref.current;
    const keyHandler = (e) => {
      const map = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      const typing = ["input", "textarea", "select"].includes(tag);
      if (map[e.key] && !typing) {
        e.preventDefault();
        move(map[e.key]);
      } else if (e.key === "Enter" && !typing) {
        activate();
      } else if ((e.key === "Escape" || e.key === "BrowserBack") && !typing) {
        goBack();
      }
    };
    window.addEventListener("keydown", keyHandler);

    let raf;
    const held = {};
    const HOLD_DELAY = 260;
    const loop = () => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = Array.from(pads).find(Boolean);
      if (pad) {
        const ax = pad.axes[0] || 0;
        const ay = pad.axes[1] || 0;
        const state = {
          left: pad.buttons[14]?.pressed || ax < -0.6,
          right: pad.buttons[15]?.pressed || ax > 0.6,
          up: pad.buttons[12]?.pressed || ay < -0.6,
          down: pad.buttons[13]?.pressed || ay > 0.6,
        };
        for (const dir of ["left", "right", "up", "down"]) {
          if (state[dir]) {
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
        const a = pad.buttons[0]?.pressed;
        const b = pad.buttons[1]?.pressed;
        const start = pad.buttons[9]?.pressed;
        if (a && !state.prevA) activate();
        if ((b || start) && !state.prevB) goBack();
        state.prevA = a;
        state.prevB = b || start;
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
