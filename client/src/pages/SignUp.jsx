import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { HOME } from '../auth/roles.js';
import useAuth from '../auth/useAuth.js';
import Button from '../components/Button.jsx';
import LoadingState from '../components/LoadingState.jsx';
import PasswordField from '../components/PasswordField.jsx';
import TextField from '../components/TextField.jsx';
import useForm from '../forms/useForm.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import '../styles/sign-in.css';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The checks of POST /api/auth/register (docs/api/01-auth.md), made before sending.
function validate({ name, email, password }) {
  const errors = {};
  if (name.trim() === '') errors.name = 'Nhập họ tên.';
  else if (name.length > 100) errors.name = 'Họ tên tối đa 100 ký tự.';
  if (email.trim() === '') errors.email = 'Nhập e-mail.';
  else if (email.length > 254 || !EMAIL.test(email)) errors.email = 'E-mail chưa đúng định dạng.';
  if (password.length < 8 || password.length > 128) errors.password = 'Mật khẩu từ 8 đến 128 ký tự.';
  return errors;
}

// Step G2, sign-up: a visitor creates a customer account and is signed in by the answer, then goes to the protected
// screen that sent them to sign-in (carried in the router's state from /dang-nhap), or to the customer's home.
// Moving on happens in the form's submit, not in a click handler (CLAUDE.md, NEVER 5).
export default function SignUp() {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const from = location.state?.from;

  const form = useForm({
    initial: { name: '', email: '', password: '' },
    validate,
    onSubmit: async ({ name, email, password }) => {
      try {
        const user = await auth.signUp(name.trim(), email.trim(), password);
        navigate(from || HOME[user.role], { replace: true });
      } catch (error) {
        // The e-mail already has an account: the message belongs next to the e-mail field, not at the form's top.
        if (error.status === 409) error.fields = { email: error.message };
        throw error;
      }
    },
  });

  // Already signed in: there is nothing to sign up for; to the screen the user came for, or to their home.
  if (auth.status === 'signed-in' && !form.busy) return <Navigate to={from || HOME[auth.user.role]} replace />;

  return (
    <CustomerLayout title="Đăng ký: GradStudio">
      <section className="sign-in" aria-labelledby="sign-up-title">
        <h1 className="page-title" id="sign-up-title">
          Đăng ký
        </h1>
        <p className="sign-in-note">
          Tạo tài khoản khách hàng để nhắn cho studio, gửi yêu cầu đặt lịch và xem lịch chụp của bạn.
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
            <TextField id="sign-up-name" label="Họ tên" autoComplete="name" {...form.field('name')} />
            <TextField id="sign-up-email" label="E-mail" type="email" autoComplete="email" {...form.field('email')} />
            <PasswordField
              id="sign-up-password"
              label="Mật khẩu"
              hint="Từ 8 đến 128 ký tự."
              autoComplete="new-password"
              {...form.field('password')}
            />
            <Button {...form.submitProps}>{form.busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}</Button>
          </form>
        )}
        <p className="sign-in-switch">
          Đã có tài khoản?{' '}
          <Link to="/dang-nhap" state={location.state}>
            Đăng nhập
          </Link>
        </p>
        <p className="sign-in-home">
          Muốn xem bảng giá và gói chụp trước? <Link to="/">Về trang chủ</Link>
        </p>
      </section>
    </CustomerLayout>
  );
}
