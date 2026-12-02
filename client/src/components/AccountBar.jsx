import { startTransition } from 'react';
import { Link, useLocation } from 'react-router';
import { ROLE_NAME } from '../auth/roles.js';
import useAuth from '../auth/useAuth.js';
import Icon from './Icon.jsx';

// The signed-in user and Đăng xuất, or Đăng nhập for a visitor. Nothing while a stored token is being checked.
// Đăng xuất is a router link to the home page (moving between screens is a link, CLAUDE.md NEVER 5) that also signs out.
// The sign-out runs in a transition, like the router's own navigation, so both land in one render: otherwise a protected
// screen would see 'signed-out' first and send the user to sign-in instead of home.
export default function AccountBar({ iconOnly = false, guard }) {
  const auth = useAuth();
  const { pathname } = useLocation();
  // A screen with unsaved edits may pass `guard`: it gets the click first, and returning false keeps the user signed in.
  const signOut = (event) => {
    if (guard && guard(event) === false) return;
    startTransition(auth.signOut);
  };
  if (auth.status === 'signed-in') {
    // The Superadmin's display name is the role's own name: say it once.
    const role = ROLE_NAME[auth.user.role];
    return (
      <div className="account-bar">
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
