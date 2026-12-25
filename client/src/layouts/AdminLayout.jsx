import { Link, useLocation } from 'react-router';
import { ROLE_NAME } from '../auth/roles.js';
import useAuth from '../auth/useAuth.js';
import AccountBar, { SignOutItem } from '../components/AccountBar.jsx';
import Icon from '../components/Icon.jsx';
import useKeyboardRoom from '../hooks/useKeyboardRoom.js';
import usePageMeta from '../hooks/usePageMeta.js';
import useFoldMenu from './useFoldMenu.js';
import '../styles/admin.css';

// The studio's screens (Admin, staff, Superadmin), light theme. Access is checked by RequireRole on the route; this is
// only the layout. Admin routes show Hội thoại + Booking in both workspace and page variants; staff and superadmin
// never see Admin links. A staff member's menu is Việc của tôi + Trang khách (/cong-viec has no other screen). Below
// 1280 px the Admin's and the staff member's menu folds under a Menu button, as the customer's does (useFoldMenu.js),
// and Đăng xuất is its last item, in words; from 1280 px the menu is a row and Đăng xuất the icon.
export default function AdminLayout({
  title = 'Quản lý booking: GradStudio',
  sections = [],
  variant = 'page',
  fixedShell = false,
  scheduleOpen = false,
  onOpenSchedule,
  scheduleTriggerRef,
  menuButtonRef,
  signOutGuard,
  children,
}) {
  usePageMeta(title, 'studio');
  const auth = useAuth();
  const { pathname } = useLocation();
  const isAdmin = auth.user?.role === 'admin';
  const isStaff = auth.user?.role === 'staff';
  const hasMenu = isAdmin || isStaff;
  const isConvRoute = pathname === '/quan-ly' || pathname.startsWith('/quan-ly/hoi-thoai');
  const isBookingRoute = pathname === '/quan-ly/booking' || pathname.startsWith('/quan-ly/booking/');
  const role = auth.user ? ROLE_NAME[auth.user.role] : null;
  const roleLabel = auth.user ? (auth.user.name === role ? role : `${role} · ${auth.user.name}`) : null;
  const menu = useFoldMenu(menuButtonRef);
  const { open, close } = menu;
  const shell = useKeyboardRoom();
  const toggle = hasMenu ? (
    <button type="button" className="nav-toggle" aria-controls="admin-nav" {...menu.toggleProps}>
      <Icon name={open ? 'close' : 'menu'} />
    </button>
  ) : null;

  if (variant === 'workspace') {
    return (
      <div className="admin-shell" ref={shell}>
        <header className={isAdmin ? 'admin-header has-menu' : 'admin-header'}>
          <div className="admin-header-left">
            <Link className="page-brand" to="/">
              GradStudio
            </Link>
            <span className="page-role">{roleLabel || 'Admin'}</span>
          </div>
          {toggle}
          <nav id="admin-nav" className="admin-nav" aria-label="Điều hướng quản lý" data-open={open ? 'true' : 'false'}>
            <ul>
              {isAdmin ? (
                <>
                  <li>
                    <Link
                      to="/quan-ly"
                      className={isConvRoute ? 'admin-nav-link is-active' : 'admin-nav-link'}
                      aria-current={isConvRoute ? 'page' : undefined}
                      onClick={close}
                    >
                      Hội thoại
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/quan-ly/booking"
                      className={isBookingRoute ? 'admin-nav-link is-active' : 'admin-nav-link'}
                      aria-current={isBookingRoute ? 'page' : undefined}
                      onClick={close}
                    >
                      Booking
                    </Link>
                  </li>
                </>
              ) : null}
              {onOpenSchedule ? (
                <li>
                  <button
                    ref={scheduleTriggerRef}
                    type="button"
                    className="page-nav-btn"
                    aria-haspopup="dialog"
                    aria-expanded={scheduleOpen}
                    aria-controls={scheduleOpen ? 'schedule-sheet' : undefined}
                    onClick={() => {
                      close();
                      onOpenSchedule();
                    }}
                  >
                    Lịch thợ và phòng
                  </button>
                </li>
              ) : null}
              <li>
                <Link className="admin-nav-link" to="/" onClick={close}>
                  Trang khách
                </Link>
              </li>
              {isAdmin ? <SignOutItem guard={signOutGuard} onDone={close} /> : null}
            </ul>
          </nav>
          <AccountBar iconOnly guard={signOutGuard} />
        </header>
        <main className="admin-workspace-main">{children}</main>
        <footer className="admin-footer">GradStudio · Đồ án môn CSC13008, 2026.</footer>
      </div>
    );
  }

  const pageHeader = (
    <header className={hasMenu ? 'page-header admin-page-header has-menu' : 'page-header admin-page-header'}>
      <div className="admin-header-left">
        <Link className="page-brand" to="/">
          GradStudio
        </Link>
        {roleLabel ? <span className="page-role">{roleLabel}</span> : null}
      </div>
      {toggle}
      {isAdmin ? (
        <nav id="admin-nav" className="page-nav" aria-label="Điều hướng quản lý" data-open={open ? 'true' : 'false'}>
          <ul>
            <li>
              <Link
                to="/quan-ly"
                className={isConvRoute ? 'is-active' : undefined}
                aria-current={isConvRoute ? 'page' : undefined}
                onClick={close}
              >
                Hội thoại
              </Link>
            </li>
            <li>
              <Link
                to="/quan-ly/booking"
                className={isBookingRoute ? 'is-active' : undefined}
                aria-current={isBookingRoute ? 'page' : undefined}
                onClick={close}
              >
                Booking
              </Link>
            </li>
            <li>
              <Link to="/" onClick={close}>
                Trang khách
              </Link>
            </li>
            <SignOutItem guard={signOutGuard} onDone={close} />
          </ul>
        </nav>
      ) : isStaff ? (
        <nav id="admin-nav" className="page-nav" aria-label="Điều hướng nhân viên" data-open={open ? 'true' : 'false'}>
          <ul>
            <li>
              <Link
                to="/cong-viec"
                className={pathname === '/cong-viec' ? 'is-active' : undefined}
                aria-current={pathname === '/cong-viec' ? 'page' : undefined}
                onClick={close}
              >
                Việc của tôi
              </Link>
            </li>
            <li>
              <Link to="/" onClick={close}>
                Trang khách
              </Link>
            </li>
            <SignOutItem guard={signOutGuard} onDone={close} />
          </ul>
        </nav>
      ) : sections.length ? (
        <nav className="page-nav" aria-label="Các phần của trang">
          <ul>
            {sections.map((s) => (
              <li key={s.href}>
                <a href={s.href}>{s.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <AccountBar iconOnly guard={signOutGuard} />
    </header>
  );

  if (fixedShell) {
    return (
      <div className="admin-page-shell">
        {pageHeader}
        <div className="admin-page-scroll">
          <main className="page-main admin-main">{children}</main>
        </div>
        <footer className="page-footer">GradStudio · Đồ án môn CSC13008, 2026.</footer>
      </div>
    );
  }

  // The page variant: header, main and footer in a column at least a screen tall, so on a short page (the Admin tab of
  // /quan-tri) the footer sits at the bottom of the screen instead of halfway up it.
  return (
    <div className="page-shell page-shell-short">
      {pageHeader}
      <main className="page-main admin-main">{children}</main>
      <footer className="page-footer">GradStudio · Đồ án môn CSC13008, 2026.</footer>
    </div>
  );
}
