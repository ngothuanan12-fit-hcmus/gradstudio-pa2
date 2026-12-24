import { startTransition } from 'react';
import { Link, useLocation } from 'react-router';
import { ROLE_NAME } from '../auth/roles.js';
import useAuth from '../auth/useAuth.js';
import Icon from './Icon.jsx';

// The signed-in user and Đăng xuất, or Đăng nhập for a visitor. Nothing while a stored token is being checked.
// Đăng xuất is a router link to the home page (moving between screens is a link, CLAUDE.md NEVER 5) that also signs out.
// The sign-out runs in a transition, like the router's own navigation, so both land in one render: otherwise a protected
// screen would see 'signed-out' first and send the user to sign-in instead of home.
// A screen with unsaved edits may pass `guard`: it gets the click first, and returning false keeps the user signed in.
function useSignOut(guard) {
  const auth = useAuth();
  return (event) => {
    if (guard && guard(event) === false) return;
    startTransition(auth.signOut);
  };
}

// Đăng xuất as the last item of the folded menu below 1280 px (CustomerLayout, AdminLayout): the same link as the
// header's icon, which the stylesheet hides there, so the menu holds every way out of the page as words.
export function SignOutItem({ guard, onDone }) {
  const auth = useAuth();
  const signOut = useSignOut(guard);
  if (auth.status !== 'signed-in') return null;
  return (
    <li className="nav-signout">
      <Link
        to="/"
        onClick={(event) => {
          signOut(event);
          if (!event.defaultPrevented) onDone?.();
        }}
      >
        Đăng xuất
      </Link>
    </li>
  );
}

// `children`: a control of the page's own, before the name (the chat pages' light/dark button).
export default function AccountBar({ iconOnly = false, guard, children }) {
  const auth = useAuth();
  const { pathname } = useLocation();
  const signOut = useSignOut(guard);
  if (auth.status === 'signed-in') {
    // The Superadmin's display name is the role's own name: say it once.
    const role = ROLE_NAME[auth.user.role];
    return (
      <div className="account-bar">
        {children}
        <p className="account-who">{auth.user.name === role ? role : `${auth.user.name} · ${role}`}</p>
        {iconOnly ? (
          <Link className="account-logout-btn" to="/" aria-label="Đăng xuất" onClick={signOut}>
            <Icon name="logout" />
            <span className="panel-tooltip" aria-hidden="true">
              Đăng xuất
            </span>
          </Link>
        ) : (
          <Link className="btn btn-secondary" to="/" onClick={signOut}>
            Đăng xuất
          </Link>
        )}
      </div>
    );
  }
  // On the sign-in screen itself a link to it would lead nowhere new.
  if (auth.status === 'signed-out' && pathname !== '/dang-nhap') {
    return (
      <Link className="btn btn-secondary" to="/dang-nhap">
        Đăng nhập
      </Link>
    );
  }
  return null;
}
