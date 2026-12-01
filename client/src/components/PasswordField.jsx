import { useState } from 'react';
import Icon from './Icon.jsx';

// A labelled password input with a button that shows or hides what was typed (/dang-nhap, /dang-ky). Written out
// instead of TextField, so that only the input and the eye button share the wrapper: the hint and the message stay
// below it, and the button stays centred on the input when a message appears. Takes form.field(name)'s props.
export default function PasswordField({ id, label, hint, autoComplete, name, value, error, onChange }) {
  const [shown, setShown] = useState(false);
  const eyeLabel = shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu';
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;
  return (
    <p className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <span className="password-wrap">
        <input
          className="input"
          id={id}
          name={name}
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
        />
        <button
          type="button"
          className="password-eye"
          aria-label={eyeLabel}
          data-tooltip={eyeLabel}
          onClick={() => setShown((s) => !s)}
        >
          <Icon name={shown ? 'eye-off' : 'eye'} />
        </button>
      </span>
      {hint ? (
        <span className="field-hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span className="field-error" id={`${id}-error`}>
          {error}
        </span>
      ) : null}
    </p>
  );
}
