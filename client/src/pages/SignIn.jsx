import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { HOME } from '../auth/roles.js';
import useAuth from '../auth/useAuth.js';
import Button from '../components/Button.jsx';
import LoadingState from '../components/LoadingState.jsx';
import PasswordField from '../components/PasswordField.jsx';
import TextField from '../components/TextField.jsx';
import useForm from '../forms/useForm.js';
import useAuthFrame from '../layouts/useAuthFrame.js';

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

// Step G2, inside AuthLayout. After sign-in: back to the protected screen that sent the user here, or to their role's
// home. Moving on happens in the form's submit, not in a click handler (CLAUDE.md, NEVER 5).
export default function SignIn() {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const from = location.state?.from;

  const form = useForm({
    initial: { email: '', password: '' },
    validate,
    onSubmit: async ({ email, password }) => {
      const user = await auth.signIn(email.trim(), password);
      if (theme === 'studio') {
        flash();
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      navigate(from || HOME[user.role], { replace: true });
    },
  });
  const { theme, flash } = useAuthFrame({ emailLen: form.values.email.length, busy: form.busy });

  // Already signed in: to the screen the user came for, or to their home. The same place as the submit's own move,
  // because right after a sign-in both run, and the router's move (a transition) may land after this one.
  if (auth.status === 'signed-in' && !form.busy) return <Navigate to={from || HOME[auth.user.role]} replace />;

  return (
    <>
      <h1 className="page-title" id="auth-title">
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
        <form className="sign-in-form" noValidate onSubmit={form.handleSubmit}>
          {form.formError ? (
            <p className="form-error" role="alert">
              {form.formError}
            </p>
          ) : null}
          <TextField id="sign-in-email" label="E-mail" type="email" autoComplete="username" {...form.field('email')} />
          <PasswordField
            id="sign-in-password"
            label="Mật khẩu"
            autoComplete="current-password"
            {...form.field('password')}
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
    </>
  );
}
