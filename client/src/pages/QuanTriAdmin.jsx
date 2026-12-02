import { useState } from 'react';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import DataState from '../components/DataState.jsx';
import TextField from '../components/TextField.jsx';
import useForm from '../forms/useForm.js';
import useApi from '../hooks/useApi.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The checks of POST /api/admins (docs/api/10-admin.md), made before sending.
function validateAdmin({ name, email, password }) {
  const errors = {};
  if (name.trim() === '') errors.name = 'Nhập họ tên.';
  else if (name.length > 100) errors.name = 'Họ tên tối đa 100 ký tự.';
  if (email.trim() === '') errors.email = 'Nhập e-mail.';
  else if (email.length > 254 || !EMAIL.test(email.trim())) errors.email = 'E-mail chưa đúng định dạng.';
  if (password.length < 8 || password.length > 128) errors.password = 'Mật khẩu từ 8 đến 128 ký tự.';
  return errors;
}

// Step G11, the Tài khoản Admin tab (/quan-tri/admin): the Admin accounts and the form that adds one. A new account joins the list from the API's answer, with no reload.
export default function QuanTriAdmin() {
  const admins = useApi('/admins');
  const [done, setDone] = useState('');

  const form = useForm({
    initial: { name: '', email: '', password: '' },
    validate: validateAdmin,
    onSubmit: async ({ name, email, password }) => {
      setDone('');
      try {
        const admin = await api('/admins', {
          method: 'POST',
          body: { name: name.trim(), email: email.trim(), password },
        });
        admins.setData((list) => [...(list || []), admin]);
        form.reset();
        setDone(`Đã tạo tài khoản Admin cho ${admin.name}. Người này đăng nhập bằng ${admin.email}.`);
      } catch (error) {
        // The e-mail already has an account: the message belongs next to the e-mail field, not at the form's top.
        if (error.status === 409) error.fields = { email: error.message };
        throw error;
      }
    },
  });

  return (
    <section className="qt-sec" aria-labelledby="admins-title">
      <div className="qt-sec-head">
        <h2 id="admins-title">Tài khoản Admin</h2>
        <p>Những người vào được trang quản lý studio. Mỗi người đăng nhập bằng e-mail riêng.</p>
      </div>
      <div className="qt-card">
        <DataState query={admins} emptyText="Chưa có tài khoản Admin nào." loadingLabel="Đang tải tài khoản Admin…">
          {(list) => (
            <ul className="admin-list">
              {list.map((a) => (
                <li key={a.id}>
                  <span className="admin-name">{a.name}</span>
                  <span className="admin-email">{a.email}</span>
                </li>
              ))}
            </ul>
          )}
        </DataState>

        <h3 className="qt-sub">Thêm tài khoản Admin</h3>
        {/* Always in the page, so a screen reader announces the text when it appears. */}
        <p className="form-done" role="status">
          {done}
        </p>
        <form className="qt-form-grid" noValidate onSubmit={form.handleSubmit}>
          {form.formError ? (
            <p className="form-error" role="alert">
              {form.formError}
            </p>
          ) : null}
          <TextField id="admin-name" label="Họ tên" autoComplete="off" {...form.field('name')} />
          <TextField
            id="admin-email"
            label="E-mail đăng nhập"
            type="email"
            autoComplete="off"
            {...form.field('email')}
          />
          <TextField
            id="admin-password"
            label="Mật khẩu ban đầu"
            type="password"
            autoComplete="new-password"
            hint="Từ 8 đến 128 ký tự. Gửi riêng cho người được tạo tài khoản."
            {...form.field('password')}
          />
          <Button {...form.submitProps}>{form.busy ? 'Đang tạo…' : 'Tạo tài khoản'}</Button>
        </form>
      </div>
    </section>
  );
}
