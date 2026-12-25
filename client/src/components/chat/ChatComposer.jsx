import Button from '../Button.jsx';
import Icon from '../Icon.jsx';
import useChatBox from './useChatBox.js';
import '../../styles/composer.css';

// The message row of the customer's chat, the same on an open conversation and on a new one: the round button for a
// booking request (`children`), the message box and the send button; what went wrong, right above it. Its styles are in
// composer.css, its keys and marks in useChatBox.js.
// - `field`: the box's props from useForm (`form.field('text')`), with the message of its check; `formError`: why the
//   message could not be sent. The text stays in the box then, and "Gửi" sends it again.
// - The box has no visible label, an exception An granted to the team's rule 8 on 2026-12-25: its name is there for a
//   screen reader, and the words in the empty box say what it is for.
// - `data-text` repeats the text for the stylesheet, which gives the box the height of that copy.
export default function ChatComposer({ id, field, formError, ready, busy, sendLabel, submitProps, children }) {
  const { error, ...input } = field;
  const box = useChatBox(input.value);

  // Pressing "Gửi" leaves the focus in the box, so a phone's keyboard stays open for the next message.
  function keepFocus(event) {
    if (document.activeElement?.id === id) event.preventDefault();
  }

  return (
    <div className="composer">
      {formError ? (
        <p className="form-error" role="alert">
          Tin chưa gửi được. {formError}
        </p>
      ) : null}
      {error ? (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
      <div className="composer-row" ref={box.row}>
        {children}
        <label className="composer-frame" htmlFor={id}>
          <span className="sr-only" id={`${id}-label`}>
            Tin nhắn cho studio
          </span>
          <span className="composer-text" data-text={input.value} ref={box.text}>
            <textarea
              className="composer-input"
              id={id}
              rows={1}
              placeholder="Nhắn cho studio…"
              aria-labelledby={`${id}-label`}
              aria-invalid={error ? 'true' : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              {...input}
              onKeyDown={box.onKeyDown}
              onScroll={box.onScroll}
            />
          </span>
        </label>
        <Button
          className={ready ? 'send-btn send-icon-btn' : 'send-btn send-icon-btn is-idle'}
          aria-label={busy ? 'Đang gửi tin nhắn' : sendLabel}
          onMouseDown={keepFocus}
          {...submitProps}
        >
          <Icon name="send" />
          <span className="send-tip" aria-hidden="true">
            {busy ? 'Đang gửi…' : sendLabel}
          </span>
        </Button>
      </div>
    </div>
  );
}
