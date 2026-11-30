import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { HOME } from '../auth/roles.js';
import useAuth from '../auth/useAuth.js';
import Button from '../components/Button.jsx';
import Icon from '../components/Icon.jsx';
import LoadingState from '../components/LoadingState.jsx';
import TextField from '../components/TextField.jsx';
import useForm from '../forms/useForm.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import '../styles/sign-in.css';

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
  [/^\/thanh-toan\/[^/]+\/ket-qua$/, () => 'Kết quả thanh toán'],
  [/^\/thanh-toan\/[^/]+$/, () => 'Cổng thanh toán thử nghiệm'],
  [/^\/quan-ly\/booking\/([^/]+)$/, (id) => `Chi tiết booking ${id}`],
  [/^\/quan-ly\/booking$/, () => 'Quản lý booking'],
  [/^\/quan-ly(\/|$)/, () => 'Quản lý hội thoại'],
  [/^\/cong-viec$/, () => 'Việc của tôi'],
  [/^\/quan-tri$/, () => 'Quản trị hệ thống'],
];
function pageName(from) {
  const path = from.split(/[?#]/)[0];
  for (const [pattern, name] of PAGES) {
    const match = path.match(pattern);
    if (match) return name(match[1]);
  }
  return null;
}

// Step G2. After sign-in: back to the protected screen that sent the user here, or to their role's home.
// Moving on happens in the form's submit, not in a click handler (CLAUDE.md, NEVER 5).
export default function SignIn() {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const from = location.state?.from;
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm({
    initial: { email: '', password: '' },
    validate,
    onSubmit: async ({ email, password }) => {
      const user = await auth.signIn(email.trim(), password);
      navigate(from || HOME[user.role], { replace: true });
    },
  });

  // Already signed in: to the screen the user came for, or to their home. The same place as the submit's own move,
  // because right after a sign-in both run, and the router's move (a transition) may land after this one.
  if (auth.status === 'signed-in' && !form.busy) return <Navigate to={from || HOME[auth.user.role]} replace />;

  return (
    <CustomerLayout title="Đăng nhập: GradStudio">
      <section className="sign-in" aria-labelledby="sign-in-title">
        <h1 className="page-title" id="sign-in-title">
          Đăng nhập
        </h1>
        {/* Sent here from a protected page, or come here on purpose: one line either way. */}
        <p className="sign-in-note" id="sign-in-note">
          {from
            ? `Đăng nhập để mở ${pageName(from) || 'trang bạn vừa chọn'}.`
            : 'Đăng nhập tài khoản GradStudio để xem lịch chụp, hội thoại hoặc công việc.'}
        </p>
        {auth.status === 'checking' ? (
          <LoadingState label="Đang kiểm tra đăng nhập…" />
        ) : (
          <form className="sign-in-form" noValidate onSubmit={form.handleSubmit}>
            {form.formError ? (
              <p className="form-error" role="alert">
                {form.formError}
              </p>
            ) : null}
            <TextField id="sign-in-email" label="E-mail" type="email" autoComplete="email" {...form.field('email')} />
            <TextField
              id="sign-in-password"
              label="Mật khẩu"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              {...form.field('password')}
              after={
                // The eye inside the field. Its name says what a press does; no aria-pressed, as the name changes.
                <button
                  type="button"
                  className="password-eye"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  data-tooltip={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  onClick={() => setShowPassword((on) => !on)}
                >
                  <Icon name={showPassword ? 'eye-off' : 'eye'} />
                </button>
              }
            />
            <Button {...form.submitProps}>{form.busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</Button>
          </form>
        )}
        <p className="sign-in-foot">
          Muốn xem bảng giá và gói chụp trước? <Link to="/">Về trang chủ</Link>
        </p>
      </section>
    </CustomerLayout>
  );
}
