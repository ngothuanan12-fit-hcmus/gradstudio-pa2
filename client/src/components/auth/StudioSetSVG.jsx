// The set of `studio`, behind the whole page: the backdrop and floor, and (from 861 px) the camera and the girl.
export default function StudioSetSVG() {
  return (
    <div className="login-set-wrap">
      <svg className="login-set" aria-hidden="true" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <rect width="1440" height="900" fill="var(--login-surface-2)" />
        <rect y="690" width="1440" height="210" fill="var(--login-surface-3)" />
        <path d="M0 690H1440" stroke="var(--login-line)" strokeWidth="2" />
        <path
          d="M232 44V790M232 694L170 790M232 694L294 790"
          fill="none"
          stroke="var(--login-text-muted)"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path d="M280 58H1440V900H150C230 812 280 742 280 640Z" fill="var(--login-accent)" />
        <path
          d="M280 640C280 742 230 812 150 900H1440V724H700C430 724 280 700 280 640Z"
          fill="var(--login-on-accent)"
          opacity="0.09"
        />
        <rect x="202" y="34" width="1300" height="28" rx="14" fill="var(--login-text)" />
        <rect x="274" y="28" width="1200" height="40" rx="8" fill="var(--login-accent)" />
        <rect x="274" y="56" width="1200" height="12" rx="4" fill="var(--login-on-accent)" opacity="0.16" />

        <g className="login-cast">
          <ellipse cx="640" cy="806" rx="150" ry="18" fill="var(--login-on-accent)" opacity="0.18" />
          <g transform="translate(640 420) scale(0.52)">
            <path
              d="M-88 470L-128 736M88 470L128 736M-112 630H112"
              fill="none"
              stroke="var(--login-text)"
              strokeWidth="17"
              strokeLinecap="round"
            />
            <rect x="-140" y="444" width="280" height="40" rx="20" fill="var(--login-text)" />
            <path
              d="M-30 100C-96 118 -136 138 -142 196L-122 420C-120 452 120 452 122 420L142 196C136 138 96 118 30 100C20 122 -20 122 -30 100Z"
              fill="var(--login-surface)"
            />
            <path
              d="M-108 402C-134 424 -134 476 -104 486L-96 700H-34L-14 500H14L34 700H96L104 486C134 476 134 424 108 402C60 432 -60 432 -108 402Z"
              fill="var(--login-text)"
            />
            <path
              d="M-96 690H-34V716C-34 730 -44 736 -58 736H-112C-122 736 -122 716 -96 708ZM96 690H34V716C34 730 44 736 58 736H112C122 736 122 716 96 708Z"
              fill="var(--login-surface)"
            />
            <path
              d="M-120 200C-150 268 -158 322 -132 356C-116 376 -88 388 -58 398M120 200C150 268 158 322 132 356C116 376 88 388 58 398"
              fill="none"
              stroke="var(--login-line-strong)"
              strokeWidth="58"
              strokeLinecap="round"
            />
            <path
              d="M-120 200C-150 268 -158 322 -132 356C-116 376 -88 388 -58 398M120 200C150 268 158 322 132 356C116 376 88 388 58 398"
              fill="none"
              stroke="var(--login-surface)"
              strokeWidth="52"
              strokeLinecap="round"
            />
            <circle cx="-34" cy="406" r="26" fill="var(--login-skin)" />
            <circle cx="34" cy="406" r="26" fill="var(--login-skin)" />
            <path
              d="M-94 -22C-104 -138 -54 -176 2 -176C66 -176 108 -132 96 -14C92 34 102 74 88 98C70 112 44 100 40 84L-40 84C-44 102 -72 112 -90 96C-102 70 -90 26 -94 -22Z"
              fill="var(--login-on-accent)"
            />
            <path d="M-26 40L26 40L27 108C20 122 -20 122 -27 108Z" fill="var(--login-skin)" />
            <path d="M-26 40L26 40L27 108C20 122 -20 122 -27 108Z" fill="var(--login-on-accent)" opacity="0.24" />
            <path
              d="M-66 -40C-66 -118 66 -118 66 -40C66 26 36 68 0 68C-36 68 -66 26 -66 -40Z"
              fill="var(--login-skin)"
            />
            <path
              d="M-72 -20C-82 -118 -30 -136 8 -134C58 -132 80 -98 72 -20C66 -52 54 -76 38 -90C10 -62 -44 -62 -72 -20Z"
              fill="var(--login-on-accent)"
            />
            <g fill="none" stroke="var(--login-on-accent)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
              <g className="login-eyes-open">
                <path d="M-28 -22V-15M28 -22V-15" />
              </g>
              <g className="login-eyes-shut">
                <path d="M-38 -20C-33 -12 -23 -12 -18 -20M18 -20C23 -12 33 -12 38 -20" />
              </g>
              <path d="M1 -8C5 2 5 8 -2 9M-14 28C-6 37 8 37 16 27" />
            </g>
            <circle cx="-44" cy="8" r="11" fill="var(--login-accent)" opacity="0.55" />
            <circle cx="44" cy="8" r="11" fill="var(--login-accent)" opacity="0.55" />
          </g>

          <g transform="translate(330 0)">
            <path
              d="M0 600V900M0 664L-128 930M0 664L128 930"
              fill="none"
              stroke="var(--login-text)"
              strokeWidth="17"
              strokeLinecap="round"
            />
            <rect x="-34" y="584" width="68" height="34" rx="10" fill="var(--login-text)" />
            <rect x="-52" y="392" width="104" height="60" rx="18" fill="var(--login-text)" />
            <rect x="-138" y="424" width="276" height="170" rx="34" fill="var(--login-text)" />
            <rect x="-116" y="452" width="176" height="116" rx="14" fill="var(--login-accent)" />
            <g transform="translate(-28 508) scale(0.36)">
              <path d="M-150 166C-146 128 -90 116 -30 100L30 100C90 116 146 128 150 166Z" fill="var(--login-surface)" />
              <path
                d="M-94 -22C-104 -138 -54 -152 2 -152C66 -152 108 -132 96 -14C92 34 102 74 88 98C70 112 44 100 40 84L-40 84C-44 102 -72 112 -90 96C-102 70 -90 26 -94 -22Z"
                fill="var(--login-on-accent)"
              />
              <path
                d="M-66 -40C-66 -118 66 -118 66 -40C66 26 36 68 0 68C-36 68 -66 26 -66 -40Z"
                fill="var(--login-skin)"
              />
              <path
                d="M-72 -20C-82 -118 -30 -136 8 -134C58 -132 80 -98 72 -20C66 -52 54 -76 38 -90C10 -62 -44 -62 -72 -20Z"
                fill="var(--login-on-accent)"
              />
              <g fill="none" stroke="var(--login-on-accent)" strokeWidth="8" strokeLinecap="round">
                <g className="login-eyes-open">
                  <path d="M-28 -22V-15M28 -22V-15" />
                </g>
                <g className="login-eyes-shut">
                  <path d="M-38 -20C-33 -12 -23 -12 -18 -20M18 -20C23 -12 33 -12 38 -20" />
                </g>
                <path d="M-14 28C-6 37 8 37 16 27" />
              </g>
            </g>
            <path
              d="M-104 476V464H-92M48 476V464H36M-104 544V556H-92M48 544V556H36"
              fill="none"
              stroke="var(--login-on-accent)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="98" cy="470" r="11" fill="var(--login-surface-3)" />
            <circle cx="98" cy="530" r="19" fill="var(--login-surface-3)" />
          </g>
        </g>
      </svg>
    </div>
  );
}
