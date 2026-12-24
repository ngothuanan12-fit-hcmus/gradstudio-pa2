import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { HOME } from '../auth/roles.js';
import useAuth from '../auth/useAuth.js';
import Button from '../components/Button.jsx';
import LoadingState from '../components/LoadingState.jsx';
import PasswordField from '../components/PasswordField.jsx';
import TextField from '../components/TextField.jsx';
import useForm from '../forms/useForm.js';
import usePageMeta from '../hooks/usePageMeta.js';
import '../styles/sign-in.css';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The checks of docs/api/01-auth.md, made before sending.
function validate({ email, password }) {
  const errors = {};
  if (email.trim() === '') errors.email = 'Nhập e-mail.';
  else if (email.length > 254 || !EMAIL.test(email)) errors.email = 'E-mail chưa đúng định dạng.';
  if (password === '') errors.password = 'Nhập mật khẩu.';
  else if (password.length > 128) errors.password = 'Mật khẩu tối đa 128 ký tự.';
  return errors;
}

// The page a signed-out visitor was sent from, by the heading it shows, so the line under the title can say what the
// sign-in opens. Paths not listed fall back to "the page you chose".
const PAGES = [
  [/^\/tu-van(\/|$)/, () => 'Hội thoại'],
  [/^\/lich-chup\/([^/]+)\/anh$/, (id) => `Ảnh buổi chụp ${id}`],
  [/^\/lich-chup$/, () => 'Lịch chụp của tôi'],
  [/^\/thanh-toan(\/[^/]+)?\/ket-qua$/, () => 'Kết quả thanh toán'],
  [/^\/thanh-toan\/[^/]+$/, () => 'Thanh toán qua VNPay'],
  [/^\/quan-ly\/booking\/([^/]+)$/, (id) => `Chi tiết booking ${id}`],
  [/^\/quan-ly\/booking$/, () => 'Quản lý booking'],
  [/^\/quan-ly(\/|$)/, () => 'Quản lý hội thoại'],
  [/^\/cong-viec$/, () => 'Việc của tôi'],
  [/^\/quan-tri\/admin$/, () => 'Tài khoản Admin'],
  [/^\/quan-tri\/gio-nhac-lich$/, () => 'Giờ mở cửa & nhắc lịch'],
  [/^\/quan-tri$/, () => 'Cài đặt studio'],
];
function pageName(from) {
  const path = from.split(/[?#]/)[0];
  for (const [pattern, name] of PAGES) {
    const match = path.match(pattern);
    if (match) return name(match[1]);
  }
  return null;
}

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

// Each blade lies between two neighbouring sides of the opening, drawn out to the circle of radius 300, and that arc.
function computeBlades(r) {
  const rc = Math.max(r, 1);
  const rotation = (1 - rc / 236) * 1.1;
  const pts = [];
  for (let i = 0; i < 9; i++) {
    const a = rotation + (i * 2 * Math.PI) / 9;
    pts.push([rc * Math.cos(a), rc * Math.sin(a)]);
  }
  const paths = [];
  for (let i = 0; i < 9; i++) {
    const A = pts[i];
    const B = pts[(i + 1) % 9];
    const C = pts[(i + 2) % 9];
    const dx1 = B[0] - A[0];
    const dy1 = B[1] - A[1];
    const len1 = Math.hypot(dx1, dy1) || 1;
    const dist = R_OUTER - rc;
    const raw1 = [A[0] - (dx1 / len1) * dist, A[1] - (dy1 / len1) * dist];
    const r1 = Math.hypot(raw1[0], raw1[1]) || 1;
    const e1 = [(raw1[0] * R_OUTER) / r1, (raw1[1] * R_OUTER) / r1];
    const dx2 = C[0] - B[0];
    const dy2 = C[1] - B[1];
    const len2 = Math.hypot(dx2, dy2) || 1;
    const raw2 = [B[0] - (dx2 / len2) * dist, B[1] - (dy2 / len2) * dist];
    const r2 = Math.hypot(raw2[0], raw2[1]) || 1;
    const e2 = [(raw2[0] * R_OUTER) / r2, (raw2[1] * R_OUTER) / r2];
    const sa = Math.atan2(e1[1], e1[0]);
    const sb = Math.atan2(e2[1], e2[0]);
    let sweep = sb - sa;
    if (sweep < 0) sweep += 2 * Math.PI;
    paths.push(
      `M${B[0].toFixed(1)} ${B[1].toFixed(1)}` +
        `L${e1[0].toFixed(1)} ${e1[1].toFixed(1)}` +
        `A${R_OUTER} ${R_OUTER} 0 ${sweep > Math.PI ? 1 : 0} 1 ${e2[0].toFixed(1)} ${e2[1].toFixed(1)}Z`,
    );
  }
  return paths;
}

// The opening's radius: each frame covers 14 % of the way to its target (40 % while sending) and stops there. Under
// reduced motion it jumps. `reset` closes it, so it opens again from 0 when `cinema` comes back.
function useAperture(focusField, emailLen, pwVisible, submitting, done) {
  const rRef = useRef(182);
  const [r, setR] = useState(182);
  const rafRef = useRef(null);
  const reducedRef = useRef(false);
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedRef.current = mq.matches;
    function onChange() {
      reducedRef.current = mq.matches;
    }
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const reset = useCallback(() => {
    rRef.current = 0;
    setR(0);
    setResetKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let target;
    if (done) target = 236;
    else if (submitting) target = 0;
    else if (focusField === 'password') target = pwVisible ? 128 : 74;
    else if (focusField === 'email') target = Math.min(182 + 4 * emailLen, 236);
    else target = 182;

    if (reducedRef.current) {
      rRef.current = target;
      setR(target);
      return undefined;
    }

    const tgt = { v: target };

    function step() {
      const speed = submitting && !done ? 0.4 : 0.14;
      const next = rRef.current + (tgt.v - rRef.current) * speed;
      if (Math.abs(next - tgt.v) < 0.5) {
        rRef.current = tgt.v;
        setR(tgt.v);
        return;
      }
      rRef.current = next;
      setR(next);
      rafRef.current = requestAnimationFrame(step);
    }

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [focusField, emailLen, pwVisible, submitting, done, resetKey]);

  return [r, reset];
}

function LensSVG({ r }) {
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

// The set of `studio`, behind the whole page: the backdrop and floor, and (from 861 px) the camera and the girl.
function StudioSetSVG() {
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

// Step G2. After sign-in: back to the protected screen that sent the user here, or to their role's home.
// Moving on happens in the form's submit, not in a click handler (CLAUDE.md, NEVER 5).
export default function SignIn() {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const from = location.state?.from;
  const [theme, setTheme] = useState('cinema');
  const [focusField, setFocusField] = useState(null);
  const [pwVisible, setPwVisible] = useState(false);
  const [flash, setFlash] = useState(false);
  const toggleRef = useRef(null);

  usePageMeta('Đăng nhập: GradStudio', theme);

  const form = useForm({
    initial: { email: '', password: '' },
    validate,
    onSubmit: async ({ email, password }) => {
      const user = await auth.signIn(email.trim(), password);
      if (theme === 'studio') {
        setFlash(true);
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      navigate(from || HOME[user.role], { replace: true });
    },
  });

  // Whether the password is shown, read from its input's type: PasswordField (shared with /dang-ky) keeps that state
  // to itself, and the lens and the eyes follow it.
  useEffect(() => {
    const input = document.getElementById('sign-in-password');
    if (!input) return undefined;
    const observer = new MutationObserver(() => setPwVisible(input.type === 'text'));
    observer.observe(input, { attributes: true, attributeFilter: ['type'] });
    return () => observer.disconnect();
  }, [auth.status]);

  const emailField = form.field('email');
  const passwordField = form.field('password');
  const emailLen = emailField.value.length;
  const [r, resetAperture] = useAperture(focusField, emailLen, pwVisible, form.busy, auth.status === 'signed-in');
  const eyesShut = focusField === 'password' && !pwVisible;

  // The field in focus drives the lens. The eye button counts as the password, so the lens does not jump when it is
  // pressed; the submit button counts as neither.
  const handleFocus = useCallback((e) => {
    const { name } = e.target;
    if (name === 'email' || name === 'password') setFocusField(name);
    else if (!e.target.closest('.password-wrap')) setFocusField(null);
  }, []);
  const handleBlur = useCallback((e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setFocusField(null);
  }, []);

  // Back to `cinema` the lens opens again from 0.
  function toggleTheme() {
    if (theme === 'studio') resetAperture();
    setTheme(theme === 'cinema' ? 'studio' : 'cinema');
  }
  // The lamp's cord turns the light off. The cord goes with the lamp, so the focus moves to the toggle.
  function pullCord() {
    resetAperture();
    setTheme('cinema');
    toggleRef.current?.focus();
  }

  // Already signed in: to the screen the user came for, or to their home. The same place as the submit's own move,
  // because right after a sign-in both run, and the router's move (a transition) may land after this one.
  if (auth.status === 'signed-in' && !form.busy) return <Navigate to={from || HOME[auth.user.role]} replace />;

  return (
    <main className="sign-in-page" data-eyes={eyesShut ? 'shut' : 'open'}>
      <button
        ref={toggleRef}
        type="button"
        className="login-toggle"
        aria-label={theme === 'cinema' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
        onClick={toggleTheme}
      >
        {theme === 'cinema' ? (
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
            <path
              d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </button>

      <StudioSetSVG />
      <div className="login-scene">
        <div className="login-lens">
          <LensSVG r={r} />
        </div>
      </div>

      <div className="login-form-wrap">
        <div className="login-stage">
          <div className="login-lamp">
            <svg className="login-lamp-art" viewBox="0 0 300 204" aria-hidden="true">
              <path d="M50 140H250L440 1000H-140Z" fill="var(--login-skin)" opacity="0.2" />
              <path d="M150 -600V30" stroke="var(--login-text)" strokeWidth="7" />
              <rect x="122" y="22" width="56" height="34" rx="10" fill="var(--login-text)" />
              <path d="M126 54H174L272 124H28Z" fill="var(--login-text)" />
              <path
                d="M126 54L82 124M174 54L218 124M150 54V124"
                stroke="var(--login-line-strong)"
                strokeWidth="2"
                opacity="0.6"
              />
              <rect x="24" y="122" width="252" height="20" rx="10" fill="var(--login-skin)" />
            </svg>
            <button
              type="button"
              className="login-cord"
              aria-label="Kéo dây tắt đèn, chuyển sang giao diện tối"
              onClick={pullCord}
            >
              <svg className="login-cord-art" viewBox="0 0 48 72" aria-hidden="true">
                <path d="M24 -8V46" stroke="var(--login-text)" strokeWidth="3" />
                <circle cx="24" cy="54" r="11" fill="var(--login-surface)" stroke="var(--login-text)" strokeWidth="3" />
              </svg>
            </button>
          </div>

          <section className="login-card" aria-labelledby="sign-in-title">
            <p className="login-brand">
              <Link to="/">GradStudio</Link>
            </p>
            <h1 className="page-title" id="sign-in-title">
              Đăng nhập
            </h1>
            {auth.sessionEnded ? (
              // Signed out because the API refused the token (AuthContext): say why, then where the sign-in leads.
              <p className="login-note login-ended" role="status">
                {`Phiên đăng nhập đã hết. Đăng nhập lại để mở ${(from && pageName(from)) || 'trang của bạn'}.`}
              </p>
            ) : (
              <p className={from ? 'login-note' : 'login-note login-tagline'}>
                {from
                  ? `Đăng nhập để mở ${pageName(from) || 'trang bạn vừa chọn'}.`
                  : 'Lịch chụp, tin nhắn và ảnh của bạn ở cùng một nơi.'}
              </p>
            )}
            {auth.status === 'checking' ? (
              <LoadingState label="Đang kiểm tra đăng nhập…" />
            ) : (
              <form
                className="sign-in-form"
                noValidate
                onSubmit={form.handleSubmit}
                onFocus={handleFocus}
                onBlur={handleBlur}
              >
                {form.formError ? (
                  <p className="form-error" role="alert">
                    {form.formError}
                  </p>
                ) : null}
                <TextField id="sign-in-email" label="E-mail" type="email" autoComplete="username" {...emailField} />
                <PasswordField
                  id="sign-in-password"
                  label="Mật khẩu"
                  autoComplete="current-password"
                  {...passwordField}
                />
                <Button {...form.submitProps}>{form.busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</Button>
              </form>
            )}
            <p className="login-switch">
              Chưa có tài khoản?{' '}
              <Link to="/dang-ky" state={location.state}>
                Đăng ký
              </Link>
            </p>
          </section>
        </div>
      </div>

      {flash ? <div className="login-flash" aria-hidden="true" /> : null}
    </main>
  );
}
