// One labelled input (or `as="textarea"` / `as="select"`, with the options as children) with its message. The visible <label> is tied to the input; the message sits right after the input
// and is named by aria-describedby, so a screen reader reads it with the field and Tab reaches the field it belongs to.
// `after` (optional) is a control laid over the input's right end, such as the eye that shows a password; the message
// stays outside that wrapper, so the control does not move when a message appears.
export default function TextField({ id, label, error, hint, after, as = 'input', children, ...input }) {
  const Tag = as;
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;
  return (
    <p className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {after ? (
        <span className="password-wrap">
          <Tag
            className="input"
            id={id}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={describedBy}
            {...input}
          >
            {children}
          </Tag>
          {after}
        </span>
      ) : (
        <Tag
          className="input"
          id={id}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          {...input}
        >
          {children}
        </Tag>
      )}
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
