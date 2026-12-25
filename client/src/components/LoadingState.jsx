// Shown while a screen's data is on its way (the mock's slow mode takes 2 s). Read out once by screen readers.
// `tall`: the data will fill the screen, so the page keeps that height already (base.css) and its footer does not jump.
export default function LoadingState({ label = 'Đang tải…', tall = false }) {
  return (
    <p className={tall ? 'state state-loading is-tall' : 'state state-loading'} role="status">
      {label}
    </p>
  );
}
