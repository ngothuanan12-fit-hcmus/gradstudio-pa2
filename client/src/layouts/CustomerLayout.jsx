import { Link, NavLink } from 'react-router';
import AccountBar from '../components/AccountBar.jsx';
import usePageMeta from '../hooks/usePageMeta.js';

// Customer screens, dark theme. Includes the header, menu and footer landmarks. The main part grows, so the footer
// stays at the foot of the screen on a short page such as /dang-nhap.
// `wide` lets a page run edge to edge and set its own section widths.
export default function CustomerLayout({ title = 'GradStudio: chụp ảnh tốt nghiệp', wide = false, children }) {
  usePageMeta(title, 'cinema');
  return (
    <div className="page-shell">
      <header className="page-header">
        <Link className="page-brand" to="/">
          GradStudio
        </Link>
        <nav className="page-nav" aria-label="Trang khách">
          <ul>
            <li>
              <NavLink to="/" end>
                Trang chủ
              </NavLink>
            </li>
            <li>
              <NavLink to="/tu-van">Hội thoại</NavLink>
            </li>
            <li>
              <NavLink to="/lich-chup">Lịch chụp của tôi</NavLink>
            </li>
          </ul>
        </nav>
        <AccountBar />
      </header>
      <main className={wide ? 'page-main-wide' : 'page-main'}>{children}</main>
      <footer className="page-footer site-footer">
        <div className="site-footer-inner">
          <div className="site-footer-cols">
            <div className="site-footer-brand">
              <p className="site-footer-name">GradStudio</p>
              <p>
                Studio chụp kỷ yếu lớp, ảnh tốt nghiệp và chân dung CV. Hỏi gói, chọn giờ và nhận ảnh ngay trên web.
              </p>
            </div>
            <nav className="site-footer-nav" aria-label="Điều hướng chân trang">
              <div className="site-footer-col">
                <h2 className="site-footer-heading">Dịch vụ</h2>
                <ul className="site-footer-links">
                  {/* Plain links: they lead to the sections of the home page, from any page. */}
                  <li>
                    <a href="/#goi-chup">Gói chụp</a>
                  </li>
                  <li>
                    <a href="/#dich-vu-them">Dịch vụ thêm</a>
                  </li>
                  <li>
                    <a href="/#danh-gia">Đánh giá của khách</a>
                  </li>
                  <li>
                    <a href="/#chat">Nhắn cho studio</a>
                  </li>
                </ul>
              </div>
              <div className="site-footer-col">
                <h2 className="site-footer-heading">Tài khoản</h2>
                <ul className="site-footer-links">
                  <li>
                    <Link to="/tu-van">Hội thoại</Link>
                  </li>
                  <li>
                    <Link to="/lich-chup">Lịch chụp của tôi</Link>
                  </li>
                  <li>
                    <Link to="/dang-nhap">Đăng nhập</Link>
                  </li>
                </ul>
              </div>
            </nav>
            <div className="site-footer-col site-footer-booking">
              <h2 className="site-footer-heading">Đặt lịch</h2>
              <p>Tư vấn và thống nhất giờ chụp trong chat với studio.</p>
              <p>Lịch được giữ khi bạn cọc 30% thành công.</p>
            </div>
          </div>
          <p className="site-footer-bottom">GradStudio. Bản mẫu cho môn CSC13008, dữ liệu minh họa.</p>
        </div>
      </footer>
    </div>
  );
}
