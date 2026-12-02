import { NavLink, Outlet, useLocation } from 'react-router';
import AdminLayout from '../layouts/AdminLayout.jsx';
import '../styles/superadmin.css';

// The two tabs of the settings page, one route each. The short label is the one shown on a narrow screen.
const TABS = [
  { to: '/quan-tri/admin', long: 'Tài khoản Admin', short: 'Admin' },
  { to: '/quan-tri/gio-nhac-lich', long: 'Giờ mở cửa & nhắc lịch', short: 'Giờ & nhắc lịch' },
];

// Step G11, the Superadmin's settings page, after the Minimal Soft UI design's AdminAccess shell: the title, the tab
// pills (router links; NavLink marks the open one with aria-current="page") and the open tab. /quan-tri itself opens
// the first tab (App.jsx).
export default function QuanTri() {
  const { pathname } = useLocation();
  const tab = TABS.find((t) => pathname.startsWith(t.to));
  return (
    <AdminLayout title={`${tab ? tab.long : 'Cài đặt studio'}: GradStudio`}>
      <div className="qt-app">
        <h1 className="page-title qt-title">Cài đặt studio</h1>
        <nav className="qt-pills" aria-label="Mục cài đặt">
          <ul>
            {TABS.map((t) => (
              <li key={t.to}>
                <NavLink className="qt-pill" to={t.to}>
                  <span className="qt-pill-long">{t.long}</span>
                  <span className="qt-pill-short">{t.short}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <Outlet />
      </div>
    </AdminLayout>
  );
}
