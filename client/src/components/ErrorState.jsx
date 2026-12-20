import Button from './Button.jsx';

// Shown when the API could not answer: the API's own message and a Retry that loads again without a page reload.
// `children` may add a line under the message (the home page names the parts that did not load). `busy` keeps the
// block, and the focus on its button, while the retry is out: the button then says so and sends nothing more.
export default function ErrorState({ error, onRetry, busy = false, children }) {
  return (
    <div className="state state-error" role="alert">
      <p>{error?.message || 'Có lỗi xảy ra.'}</p>
      {children}
      <Button variant="secondary" aria-disabled={busy ? 'true' : undefined} onClick={busy ? undefined : onRetry}>
        {busy ? 'Đang tải lại…' : 'Thử lại'}
      </Button>
    </div>
  );
}
