import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import useAuth from '../auth/useAuth.js';
import LensSVG from '../components/auth/LensSVG.jsx';
import StudioSetSVG from '../components/auth/StudioSetSVG.jsx';
import usePageMeta from '../hooks/usePageMeta.js';
import '../styles/sign-in.css';
import useAperture from './useAperture.js';

const TITLES = { '/dang-nhap': 'Đăng nhập: GradStudio', '/dang-ky': 'Đăng ký: GradStudio' };

// The frame of /dang-nhap and /dang-ky: the scene, the light/dark toggle, and the card with the way home. It is one
// layout route around both (App.jsx), so going from one form to the other changes only what is inside the card: the
// scene, the brand and the toggle stay where they are, and so does the mode. No menu and no footer.
// A page inside gives its title (an <h1 id="auth-title">), its note, its form and the link to the other form, and
// reports to the frame through useAuthFrame.
export default function AuthLayout() {
  const auth = useAuth();
  const { pathname } = useLocation();
  const [theme, setTheme] = useState('cinema');
  const [form, setForm] = useState({ emailLen: 0, busy: false });
  const [focusField, setFocusField] = useState(null);
  const [pwVisible, setPwVisible] = useState(false);
  const [flashing, setFlashing] = useState(false);
  const toggleRef = useRef(null);
  const cardRef = useRef(null);

  usePageMeta(TITLES[pathname], theme);

  const [r, resetAperture] = useAperture(focusField, form.emailLen, pwVisible, form.busy, auth.status === 'signed-in');
  const eyesShut = focusField === 'password' && !pwVisible;

  // Whether the password is shown, read from its input's type: PasswordField keeps that state to itself, and the lens
  // and the eyes follow it. `childList` because the input itself is another one when the form changes.
  useEffect(() => {
    const card = cardRef.current;
    const observer = new MutationObserver(() =>
      setPwVisible(card.querySelector('input[name="password"]')?.type === 'text'),
    );
    observer.observe(card, { attributes: true, attributeFilter: ['type'], childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  // A form left by the browser's Back while one of its fields has the focus sends no blur.
  useEffect(() => () => setFocusField(null), [pathname]);

  // The field in focus drives the lens. The eye button counts as the password, so the lens does not jump when it is
  // pressed; everything else on the card counts as neither.
  function handleFocus(e) {
    const { name } = e.target;
    if (name === 'email' || name === 'password') setFocusField(name);
    else if (!e.target.closest('.password-wrap')) setFocusField(null);
  }
  function handleBlur(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) setFocusField(null);
  }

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

  const flash = useCallback(() => setFlashing(true), []);
  const context = useMemo(() => ({ theme, flash, report: setForm }), [theme, flash]);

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

          <section
            ref={cardRef}
            className="login-card"
            aria-labelledby="auth-title"
            onFocus={handleFocus}
            onBlur={handleBlur}
          >
            <p className="login-brand">
              <Link to="/">GradStudio</Link>
            </p>
            <Outlet context={context} />
          </section>
        </div>
      </div>

      {flashing ? <div className="login-flash" aria-hidden="true" /> : null}
    </main>
  );
}
