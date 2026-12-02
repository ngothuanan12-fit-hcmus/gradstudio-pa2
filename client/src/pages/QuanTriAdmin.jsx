import { flushSync } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import DataState from '../components/DataState.jsx';
import Icon from '../components/Icon.jsx';
import TextField from '../components/TextField.jsx';
import useForm from '../forms/useForm.js';
import useApi from '../hooks/useApi.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The form's own field names do not look like a sign-in form (staffLogin, not email), so the browser does not fill in
// the signed-in Superadmin's own e-mail and password. The API's field names map onto them.
const FROM_API = { name: 'staffName', email: 'staffLogin', password: 'staffPassword' };

// The checks of POST /api/admins (docs/api/10-admin.md), made before sending; an e-mail already in the list is caught
// here too, with the 409's own message (any other account with that e-mail still gets the API's 409).
function validator(admins) {
  return ({ staffName, staffLogin, staffPassword }) => {
    const errors = {};
    const login = staffLogin.trim().toLowerCase();
    if (staffName.trim() === '') errors.staffName = 'Nhập họ tên.';
    else if (staffName.length > 100) errors.staffName = 'Họ tên tối đa 100 ký tự.';
    if (login === '') errors.staffLogin = 'Nhập e-mail.';
    else if (staffLogin.length > 254 || !EMAIL.test(login)) errors.staffLogin = 'E-mail chưa đúng định dạng.';
    else if (admins.some((a) => a.email.toLowerCase() === login)) errors.staffLogin = 'E-mail này đã có tài khoản.';
    if (staffPassword.length < 8 || staffPassword.length > 128) errors.staffPassword = 'Mật khẩu từ 8 đến 128 ký tự.';
    return errors;
  };
}

// A temporary password: 12 characters with lower case, upper case, a digit and a symbol, without the look-alikes
// 0/O and 1/l/I. crypto.getRandomValues, never Math.random; a value that would favour some characters is drawn again.
const SETS = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%&*?+-'];
function randomIndex(n) {
  const limit = 256 - (256 % n);
  const byte = new Uint8Array(1);
  do {
    crypto.getRandomValues(byte);
  } while (byte[0] >= limit);
  return byte[0] % n;
}
function randomPassword() {
  const all = SETS.join('');
  const chars = SETS.map((set) => set[randomIndex(set.length)]);
  while (chars.length < 12) chars.push(all[randomIndex(all.length)]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

// How strong a password looks, for the meter only: the contract asks 8 to 128 characters and nothing more, so the
// meter advises and never blocks. One point each for 8+ and 12+ characters, and for three and four kinds of character.
const LEVELS = ['Yếu', 'Trung bình', 'Mạnh', 'Rất mạnh'];
function strength(password) {
  if (password.length < 8) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  return Math.min(3, (password.length >= 12 ? 1 : 0) + (kinds >= 3 ? 1 : 0) + (kinds === 4 ? 1 : 0));
}

// Opens a <dialog> as modal when it mounts (focus goes to its first field, the name). A module-level function, so React calls it once: an inline ref callback is
// called again on every render, and after close() it would open the dialog again.
function showModalOnMount(dialog) {
  if (dialog && !dialog.open) dialog.showModal();
}

const EMPTY = { staffName: '', staffLogin: '', staffPassword: '' };

// The add-Admin dialog (after the design's InviteAdminDialog): a native <dialog> opened with showModal, so focus stays
// inside, Esc closes it and the page behind is inert; it exists only while open, so it starts empty every time. After
// the API creates the account the dialog turns into the sign-in details, with a copy button; the password is not
// shown again once it closes.
function AddAdminDialog({ admins, onCreated, onClose }) {
  const [shown, setShown] = useState(false);
  const [created, setCreated] = useState(null);
  const [copy, setCopy] = useState('idle');
  const copyBoxRef = useRef(null);

  const form = useForm({
    initial: EMPTY,
    validate: validator(admins),
    onSubmit: async ({ staffName, staffLogin, staffPassword }) => {
      try {
        const admin = await api('/admins', {
          method: 'POST',
          body: { name: staffName.trim(), email: staffLogin.trim(), password: staffPassword },
        });
        onCreated(admin);
        setCreated({ ...admin, password: staffPassword });
      } catch (error) {
        const fields = Object.fromEntries(Object.entries(error.fields || {}).map(([k, v]) => [FROM_API[k] || k, v]));
        // The e-mail already has an account: the message belongs next to the e-mail field.
        error.fields = error.status === 409 ? { staffLogin: error.message } : fields;
        throw error;
      }
    },
  });

  const level = strength(form.values.staffPassword);
  const details = created
    ? `Trang đăng nhập: ${window.location.origin}/dang-nhap\nE-mail: ${created.email}\nMật khẩu tạm: ${created.password}`
    : '';

  function generate() {
    form.setValue('staffPassword', randomPassword());
    setShown(true);
  }

  async function copyDetails() {
    try {
      await navigator.clipboard.writeText(details);
      setCopy('done');
    } catch {
      // The browser refused: the details in a selected box, for Ctrl+C.
      flushSync(() => setCopy('manual'));
      copyBoxRef.current?.select();
    }
  }

  return (
    <dialog
      className="qt-dialog"
      ref={showModalOnMount}
      aria-labelledby="add-admin-title"
      onCancel={(event) => {
        if (form.busy) event.preventDefault();
      }}
      onClose={onClose}
    >
      {created ? (
        <div className="qt-dialog-body">
          <h2 id="add-admin-title" className="qt-dialog-title">
            Đã tạo tài khoản cho {created.name}
          </h2>
          <p className="qt-dialog-text">
            Gửi riêng thông tin này cho người được tạo tài khoản. Mật khẩu tạm không hiện lại sau khi đóng hộp thoại.
          </p>
          <dl className="qt-cred">
            <dt>Trang đăng nhập</dt>
            <dd>{window.location.origin}/dang-nhap</dd>
            <dt>E-mail</dt>
            <dd>{created.email}</dd>
            <dt>Mật khẩu tạm</dt>
            <dd className="qt-cred-secret">{created.password}</dd>
          </dl>
          {copy === 'manual' ? (
            <p className="field">
              <label className="field-label" htmlFor="cred-copy">
                Trình duyệt chặn sao chép: nhấn Ctrl+C để sao chép
              </label>
              <textarea
                id="cred-copy"
                className="input qt-cred-box"
                ref={copyBoxRef}
                readOnly
                rows={3}
                value={details}
              />
            </p>
          ) : null}
          <p className="qt-dialog-status" role="status">
            {copy === 'done' ? 'Đã sao chép thông tin đăng nhập.' : ''}
          </p>
          <div className="qt-dialog-actions">
            <form method="dialog">
              <Button variant="secondary" type="submit">
                Đóng
              </Button>
            </form>
            <Button onClick={copyDetails}>Sao chép thông tin đăng nhập</Button>
          </div>
        </div>
      ) : (
        <form className="qt-dialog-body" noValidate onSubmit={form.handleSubmit} aria-busy={form.busy || undefined}>
          <h2 id="add-admin-title" className="qt-dialog-title">
            Thêm admin
          </h2>
          <p className="qt-dialog-text">Tạo tài khoản đăng nhập cho người quản lý studio.</p>
          {form.formError ? (
            <p className="form-error" role="alert">
              {form.formError}
            </p>
          ) : null}
          <TextField id="staff-name" label="Họ và tên" autoComplete="off" {...form.field('staffName')} />
          <TextField
            id="staff-login"
            label="E-mail đăng nhập"
            type="email"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck="false"
            {...form.field('staffLogin')}
          />
          <div className="field">
            <div className="qt-pw-head">
              <label className="field-label" htmlFor="staff-password">
                Mật khẩu ban đầu
              </label>
              <button type="button" className="btn btn-secondary qt-pw-gen" onClick={generate}>
                Tạo ngẫu nhiên
              </button>
            </div>
            <span className="qt-pw-wrap">
              <input
                className="input"
                id="staff-password"
                name="staffPassword"
                type={shown ? 'text' : 'password'}
                autoComplete="new-password"
                value={form.values.staffPassword}
                onChange={(e) => form.setValue('staffPassword', e.target.value)}
                aria-invalid={form.errors.staffPassword ? 'true' : undefined}
                aria-describedby={[
                  'staff-password-strength',
                  'staff-password-hint',
                  form.errors.staffPassword && 'staff-password-error',
                ]
                  .filter(Boolean)
                  .join(' ')}
              />
              <button
                type="button"
                className="qt-pw-eye"
                aria-label="Hiện mật khẩu"
                aria-pressed={shown}
                data-tooltip={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                onClick={() => setShown((s) => !s)}
              >
                <Icon name={shown ? 'eye-off' : 'eye'} />
              </button>
            </span>
            <span
              className="qt-meter"
              id="staff-password-strength"
              data-level={form.values.staffPassword ? level : undefined}
            >
              <span className="qt-meter-bars" aria-hidden="true">
                {LEVELS.map((name) => (
                  <span key={name} />
                ))}
              </span>
              {form.values.staffPassword ? `Độ mạnh: ${LEVELS[level]}` : 'Độ mạnh: chưa có mật khẩu'}
            </span>
            <span className="field-hint" id="staff-password-hint">
              Từ 8 đến 128 ký tự. Gửi riêng cho người được tạo tài khoản.
            </span>
            {form.errors.staffPassword ? (
              <span className="field-error" id="staff-password-error">
                {form.errors.staffPassword}
              </span>
            ) : null}
          </div>
          <div className="qt-dialog-actions">
            <Button variant="secondary" onClick={(e) => e.currentTarget.closest('dialog').close()} disabled={form.busy}>
              Huỷ
            </Button>
            <Button {...form.submitProps}>
              {form.busy ? (
                <>
                  <span className="qt-spinner" aria-hidden="true" />
                  Đang tạo…
                </>
              ) : (
                'Tạo tài khoản'
              )}
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}

// Step G11, the Tài khoản Admin tab (/quan-tri/admin): the Admin accounts as a table, Thêm admin (the screen's one
// accent action) and its dialog. A new account joins the table from the API's answer, flashes once, and a toast says so.
export default function QuanTriAdmin() {
  const admins = useApi('/admins');
  const [adding, setAdding] = useState(false);
  const [fresh, setFresh] = useState(null);
  const [toast, setToast] = useState('');
  const addRef = useRef(null);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  function created(admin) {
    admins.setData((list) => [...(list || []), admin]);
    setFresh(admin.id);
    setToast(`Đã tạo tài khoản Admin cho ${admin.name}.`);
  }

  return (
    <section className="qt-sec" aria-labelledby="admins-title">
      <div className="qt-sec-head">
        <h2 id="admins-title">Tài khoản Admin</h2>
        <p>Những người vào được trang quản lý studio. Mỗi người đăng nhập bằng e-mail riêng.</p>
      </div>
      <div className="qt-card">
        <div className="qt-card-head">
          <h3 className="qt-sub">
            Admin <span className="qt-count">({admins.data ? admins.data.length : '…'})</span>
          </h3>
          <Button ref={addRef} onClick={() => setAdding(true)} aria-haspopup="dialog">
            <Icon name="compose" />
            Thêm admin
          </Button>
        </div>
        <DataState query={admins} emptyText="Chưa có tài khoản Admin nào." loadingLabel="Đang tải tài khoản Admin…">
          {(list) => (
            <table className="qt-table">
              <caption className="sr-only">Các tài khoản Admin, theo thứ tự tạo</caption>
              <thead>
                <tr>
                  <th scope="col">Tên</th>
                  <th scope="col">E-mail</th>
                </tr>
              </thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id} className={a.id === fresh ? 'is-new' : undefined}>
                    <td className="admin-name">{a.name}</td>
                    <td className="admin-email">{a.email}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </DataState>
      </div>
      <p className={toast ? 'qt-toast is-shown' : 'qt-toast'} role="status">
        {toast}
      </p>
      {adding ? (
        <AddAdminDialog
          admins={admins.data || []}
          onCreated={created}
          onClose={() => {
            setAdding(false);
            addRef.current?.focus();
          }}
        />
      ) : null}
    </section>
  );
}
