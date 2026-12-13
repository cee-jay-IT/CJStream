// CJ wordmark - bold, near corner-less geometric letterforms
export default function Logo({ size = 26, withStream = true }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 8, userSelect: "none" }}>
      <svg
        width={size * 1.55}
        height={size}
        viewBox="0 0 62 40"
        fill="none"
        aria-label="CJ"
      >
        {/* C */}
        <path
          d="M22 4 H8 V36 H22 V26 H16 V14 H22 Z"
          fill="currentColor"
        />
        {/* J */}
        <path
          d="M30 4 H54 V36 H36 V28 H42 V12 H30 Z"
          fill="currentColor"
        />
      </svg>
      {withStream && (
        <span style={{ fontSize: size * 0.62, fontWeight: 700, letterSpacing: 3 }}>
          STREAM
        </span>
      )}
    </div>
  );
}
