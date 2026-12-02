import { startTransition, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import useAuth from '../auth/useAuth.js';
import Button from '../components/Button.jsx';
import AdminLayout from '../layouts/AdminLayout.jsx';
import '../styles/superadmin.css';

// The two tabs of the settings page, one route each. The short label is the one shown on a narrow screen.
const TABS = [
  { to: '/quan-tri/admin', long: 'Tài khoản Admin', short: 'Admin' },
  { to: '/quan-tri/gio-nhac-lich', long: 'Giờ mở cửa & nhắc lịch', short: 'Giờ & nhắc lịch' },
];

// Opens a <dialog> as modal when it mounts. A module-level function, so React calls it once: an inline ref callback is
// called again on every render, and after close() it would open the dialog again.
function showModalOnMount(dialog) {
  if (dialog && !dialog.open) dialog.showModal();
}

// Step G11, the Superadmin's settings page, after the Minimal Soft UI design's AdminAccess shell: the title, the tab
// pills (router links; NavLink marks the open one with aria-current="page") and the open tab. /quan-tri itself opens
// the first tab (App.jsx).
// The hours tab's unsaved edits are kept here ({ base, values }), so moving to the Admin tab and back loses nothing.
// While they differ from what was saved, closing or reloading the browser tab asks first (beforeunload), and Đăng xuất
// opens a dialog instead of signing out at once.
export default function QuanTri() {
  const { pathname } = useLocation();
  const auth = useAuth();
  const tab = TABS.find((t) => pathname.startsWith(t.to));
  const [hoursDraft, setHoursDraft] = useState(null);
  const [nudge, setNudge] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const dirty = Boolean(hoursDraft) && JSON.stringify(hoursDraft.values) !== JSON.stringify(hoursDraft.base);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Đăng xuất with unsaved hours: stay, and ask.
  function guardSignOut(event) {
    if (!dirty) return true;
    event.preventDefault();
    setNudge((n) => n + 1);
    setLeaving(true);
    return false;
  }

  return (
    <AdminLayout title={`${tab ? tab.long : 'Cài đặt studio'}: GradStudio`} signOutGuard={guardSignOut}>
      <div className="qt-app">
        <h1 className="page-title qt-title">Cài đặt studio</h1>
        <nav className="qt-pills" aria-label="Mục cài đặt">
          <ul>
            {TABS.map((t) => (
              <li key={t.to}>
                <NavLink className="qt-pill" to={t.to}>
                  <span className="qt-pill-long">{t.long}</span>
                  <span className="qt-pill-short">{t.short}</span>
                  {t.to === '/quan-tri/gio-nhac-lich' && dirty ? (
                    <span className="qt-pill-dot">
                      <span className="sr-only">(chưa lưu)</span>
                    </span>
                  ) : null}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <Outlet context={{ hoursDraft, setHoursDraft, nudge }} />
      </div>
      {leaving ? (
        <dialog
          className="qt-dialog qt-dialog-small"
          role="alertdialog"
          aria-labelledby="leave-title"
          aria-describedby="leave-text"
          ref={showModalOnMount}
          onClose={() => setLeaving(false)}
        >
          <div className="qt-dialog-body">
            <h2 id="leave-title" className="qt-dialog-title">
              Đăng xuất khi chưa lưu?
            </h2>
            <p id="leave-text" className="qt-dialog-text">
              Thay đổi về giờ mở cửa và nhắc lịch chưa được lưu sẽ mất nếu bạn đăng xuất bây giờ.
            </p>
            <div className="qt-dialog-actions">
              <form method="dialog">
                <Button type="submit" autoFocus>
                  Ở lại
                </Button>
              </form>
              <Link className="btn btn-secondary" to="/" onClick={() => startTransition(auth.signOut)}>
                Bỏ thay đổi và đăng xuất
              </Link>
            </div>
          </div>
        </dialog>
      ) : null}
    </AdminLayout>
  );
}
