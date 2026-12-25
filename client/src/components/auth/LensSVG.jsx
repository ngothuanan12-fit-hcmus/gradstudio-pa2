// The lens of `cinema` (goi-dang-nhap, MO-TA.md section 4): nine blades leave a nine-sided opening of radius r, which
// is 182 at rest, grows with the e-mail typed (up to 236), closes to 74 on the password (128 with it shown), to 0 on
// sending and opens to 236 once signed in. The ring of f-numbers turns with it. Drawn here so its colours are tokens.
const R_OUTER = 300;
const F_STOPS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16];
const BLADE_KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
const BLADE_FILLS = [
  'var(--login-surface-2)',
  'var(--login-surface-2)',
  'var(--login-surface-3)',
  'var(--login-surface-3)',
  'var(--login-surface-2)',
  'var(--login-surface-2)',
  'var(--login-surface)',
  'var(--login-surface)',
  'var(--login-surface)',
];

// Each side of the opening is drawn on past its second corner until it meets the circle of radius 300; a blade lies
// between two such neighbouring sides and the arc. Neighbours share that whole edge, so nothing shows between them.
function computeBlades(r) {
  const rc = Math.max(r, 1);
  const rotation = (1 - rc / 236) * 1.1;
  const step = (2 * Math.PI) / 9;
  // From a corner, along the side drawn on, to the circle: the same length at all nine.
  const reach = Math.sqrt(R_OUTER ** 2 - (rc * Math.cos(step / 2)) ** 2) - rc * Math.sin(step / 2);
  function side(i) {
    const angle = rotation + i * step;
    const heading = angle + (Math.PI - step) / 2;
    const x = rc * Math.cos(angle);
    const y = rc * Math.sin(angle);
    const outerX = x + reach * Math.cos(heading);
    const outerY = y + reach * Math.sin(heading);
    return {
      corner: `${x.toFixed(1)} ${y.toFixed(1)}`,
      outer: `${outerX.toFixed(1)} ${outerY.toFixed(1)}`,
    };
  }
  return BLADE_KEYS.map((_, i) => {
    const from = side(i + 1);
    const to = side(i + 2);
    return `M${from.corner}L${from.outer}A${R_OUTER} ${R_OUTER} 0 0 1 ${to.outer}L${to.corner}Z`;
  });
}

export default function LensSVG({ r }) {
  const blades = computeBlades(r);
  const pos = Math.max(0, Math.min(7, (236 - r) / 27));
  const rot = -17 * pos;
  const cur = Math.round(pos);

  return (
    <svg className="login-lens-art" viewBox="-440 -440 880 880" aria-hidden="true">
      <defs>
        <clipPath id="login-glass">
          <circle r="296" />
        </clipPath>
      </defs>
      <circle r="428" fill="var(--login-surface)" stroke="var(--login-line)" strokeWidth="2" />
      <circle r="414" fill="none" stroke="var(--login-surface-3)" strokeWidth="22" strokeDasharray="7 6.01" />
      <circle r="396" fill="var(--login-surface)" stroke="var(--login-line)" strokeWidth="2" />
      <g className="login-ring" transform={`rotate(${rot.toFixed(1)})`}>
        {F_STOPS.map((f, i) => (
          <g key={f} className={`login-stop${i === cur ? ' is-current' : ''}`} transform={`rotate(${i * 17})`}>
            <line y1="-392" y2="-380" stroke="var(--login-line-strong)" strokeWidth="2" />
            <text y="-346" textAnchor="middle">
              {f}
            </text>
          </g>
        ))}
      </g>
      <path d="M-9 -424 L9 -424 L0 -402 Z" fill="var(--login-accent)" />
      <circle r="322" fill="var(--login-ground)" stroke="var(--login-line)" strokeWidth="2" />
      <g clipPath="url(#login-glass)">
        <circle r="300" fill="var(--login-accent)" />
        <path
          d="M-220 300 C-214 168 -132 134 -40 108 C-22 132 22 132 40 108 C132 134 214 168 220 300 Z"
          fill="var(--login-ground)"
        />
        <path
          d="M-94 -22 C-104 -138 -54 -176 2 -176 C66 -176 108 -132 96 -14 C92 34 102 74 88 98 C70 112 44 100 40 84 L-40 84 C-44 102 -72 112 -90 96 C-102 70 -90 26 -94 -22 Z"
          fill="var(--login-on-accent)"
        />
        <path d="M-26 40 L26 40 L27 116 C20 128 -20 128 -27 116 Z" fill="var(--login-skin)" />
        <path d="M-26 40 L26 40 L27 116 C20 128 -20 128 -27 116 Z" fill="var(--login-on-accent)" opacity="0.24" />
        <path
          d="M-66 -40 C-66 -118 66 -118 66 -40 C66 26 36 68 0 68 C-36 68 -66 26 -66 -40 Z"
          fill="var(--login-skin)"
        />
        <path
          d="M-72 -20 C-82 -118 -30 -136 8 -134 C58 -132 80 -98 72 -20 C66 -52 54 -76 38 -90 C10 -62 -44 -62 -72 -20 Z"
          fill="var(--login-on-accent)"
        />
        <g fill="none" stroke="var(--login-on-accent)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <g className="login-eyes-open">
            <path d="M-28 -22 L-28 -16" />
            <path d="M28 -22 L28 -16" />
          </g>
          <g className="login-eyes-shut">
            <path d="M-38 -20 C-33 -12 -23 -12 -18 -20" />
            <path d="M18 -20 C23 -12 33 -12 38 -20" />
          </g>
          <path d="M1 -8 C5 2 5 8 -2 9" strokeWidth="3.5" />
          <path d="M-14 28 C-6 37 8 37 16 27" />
        </g>
        <circle cx="-44" cy="8" r="11" fill="var(--login-accent)" opacity="0.55" />
        <circle cx="44" cy="8" r="11" fill="var(--login-accent)" opacity="0.55" />
        {blades.map((d, i) => (
          <path
            key={BLADE_KEYS[i]}
            className="login-blade"
            d={d}
            fill={BLADE_FILLS[i]}
            stroke="var(--login-ground)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        ))}
      </g>
      <path
        d="M-196 -190 A273 273 0 0 1 -60 -266"
        fill="none"
        stroke="var(--login-skin)"
        strokeWidth="7"
        strokeLinecap="round"
        opacity="0.16"
      />
    </svg>
  );
}
