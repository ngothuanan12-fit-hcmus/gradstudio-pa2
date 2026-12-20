import { Link, NavLink, useLocation } from 'react-router';
import useAuth from '../auth/useAuth.js';
import AccountBar, { SignOutItem } from '../components/AccountBar.jsx';
import Icon from '../components/Icon.jsx';
import usePageMeta from '../hooks/usePageMeta.js';
import useFoldMenu from './useFoldMenu.js';

// Customer screens, dark theme. Includes the header, menu and footer landmarks. The main part grows, so the footer
// stays at the foot of the screen. /dang-nhap and /dang-ky are kept to one screen: a short header, the card, and only the footer's
// bottom line.
// `wide` lets a page run edge to edge and set its own section widths.
// `variant="workspace"` (/tu-van, /tu-van/:id): the footer is only its bottom line, and from 1280 px the page is one
// screen tall, like /quan-ly: the main part takes what the header and footer leave, and the page's own parts scroll.
export default function CustomerLayout({
  title = 'GradStudio: chụp ảnh tốt nghiệp',
  theme = 'cinema',
  wide = false,
  variant = 'page',
  children,
}) {
  usePageMeta(title, theme);
  const { pathname, state } = useLocation();
  const auth = useAuth();
  const signIn = pathname === '/dang-nhap' || pathname === '/dang-ky';
  const workspace = variant === 'workspace';
  let shellClass = 'page-shell';
  if (signIn) shellClass = 'page-shell page-shell-short';
  else if (workspace) shellClass = 'page-shell customer-shell';
  // Below 1280 px the menu folds under a Menu button (useFoldMenu.js), with Đăng xuất as its last item.
  const menu = useFoldMenu();
  const { open, close } = menu;

  const bottomLine = <p className="site-footer-bottom">GradStudio. Bản mẫu cho môn CSC13008, dữ liệu minh họa.</p>;

  return (
    <div className={shellClass}>
      {signIn ? (
        // The sign-in screens keep a short menu instead of the customer's (its pages all need a sign-in) and no account
        // part: the way home, the packages a visitor may want to see first, and the other form. The other form keeps
        // the router state, so a sign-up started from a protected page still returns there.
        <header className="page-header sign-in-header">
          <Link className="page-brand" to="/">
            GradStudio
          </Link>
          <nav className="sign-in-nav" aria-label="Trang khách">
            <ul>
              <li>
                <Link className="header-back" to="/">
                  <span aria-hidden="true">‹</span> Trang chủ
                </Link>
              </li>
              <li>
                <Link className="header-back" to="/#goi-chup">
                  Gói chụp
                </Link>
              </li>
              <li>
                {pathname === '/dang-nhap' ? (
                  <Link className="header-back" to="/dang-ky" state={state}>
                    Đăng ký
                  </Link>
                ) : (
                  <Link className="header-back" to="/dang-nhap" state={state}>
                    Đăng nhập
                  </Link>
                )}
              </li>
            </ul>
          </nav>
        </header>
      ) : (
        // Source order brand, Menu, menu, account: the links follow the button that opens them. The stylesheet shows
        // the account part before the button, and from 1280 px puts the menu in the middle with no button.
        <header className="page-header customer-header">
          <Link className="page-brand" to="/">
            GradStudio
          </Link>
          <button type="button" className="nav-toggle" aria-controls="customer-nav" {...menu.toggleProps}>
            <Icon name={open ? 'close' : 'menu'} />
          </button>
          <nav id="customer-nav" className="page-nav" aria-label="Trang khách" data-open={open ? 'true' : 'false'}>
            <ul>
              <li>
                <NavLink to="/" end onClick={close}>
                  Trang chủ
                </NavLink>
              </li>
              <li>
                <NavLink to="/tu-van" onClick={close}>
                  Hội thoại
                </NavLink>
              </li>
              <li>
                <NavLink to="/lich-chup" onClick={close}>
                  Lịch chụp của tôi
                </NavLink>
              </li>
              <SignOutItem onDone={close} />
            </ul>
          </nav>
          <AccountBar iconOnly />
        </header>
      )}
      <main className={wide ? 'page-main-wide' : 'page-main'}>{children}</main>
      {signIn || workspace ? (
        // The sign-in screen and the chat workspace: the footer landmark with only its bottom line.
        <footer className="page-footer site-footer site-footer-short">
          <div className="site-footer-inner">{bottomLine}</div>
        </footer>
      ) : (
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
                    {auth.status === 'signed-in' ? null : (
                      <>
                        <li>
                          <Link to="/dang-nhap">Đăng nhập</Link>
                        </li>
                        <li>
                          <Link to="/dang-ky">Đăng ký</Link>
                        </li>
                      </>
                    )}
                  </ul>
                </div>
              </nav>
              <div className="site-footer-col site-footer-booking">
                <h2 className="site-footer-heading">Đặt lịch</h2>
                <p>Tư vấn và thống nhất giờ chụp trong chat với studio.</p>
                <p>Lịch được giữ khi bạn cọc 30% thành công.</p>
              </div>
            </div>
            {bottomLine}
          </div>
        </footer>
      )}
    </div>
  );
}
