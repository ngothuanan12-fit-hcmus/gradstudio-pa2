import { startTransition } from 'react';
import { Link, useLocation } from 'react-router';
import { ROLE_NAME } from '../auth/roles.js';
import useAuth from '../auth/useAuth.js';

// The signed-in user and Đăng xuất, or Đăng nhập for a visitor. Nothing while a stored token is being checked.
// Đăng xuất is a router link to the home page (moving between screens is a link, CLAUDE.md NEVER 5) that also signs out.
// The sign-out runs in a transition, like the router's own navigation, so both land in one render: otherwise a protected
// screen would see 'signed-out' first and send the user to sign-in instead of home.
export default function AccountBar() {
  const auth = useAuth();
  const { pathname } = useLocation();
  if (auth.status === 'signed-in') {
    // The Superadmin's display name is the role's own name: say it once.
    const role = ROLE_NAME[auth.user.role];
    return (
      <div className="account-bar">
        {/* The role in its own span, so a narrow header can leave it out of view and keep the name. */}
        <p className="account-who">
          {auth.user.name === role ? (
            role
          ) : (
            <>
              <span className="account-name">{auth.user.name}</span>
              <span className="account-role"> · {role}</span>
            </>
          )}
        </p>
        <Link className="btn btn-secondary" to="/" onClick={() => startTransition(auth.signOut)}>
          Đăng xuất
        </Link>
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
