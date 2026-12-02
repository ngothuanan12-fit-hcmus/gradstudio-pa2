import { useEffect, useRef, useState } from 'react';

// The three steps of G9 (Chọn ảnh → Thanh toán 70% → Nhận ảnh) as one indicator, after the Minimal Soft UI design's
// FulfillmentStepper. Each step is { title, line, state, target }: state is todo, current, wait (the studio is
// working) or done; target is the id of the heading the step's dot jumps to, or null (the dot is then disabled).
// The dots show the steps one render late: the new states are applied two animation frames after the old ones have
// been painted, so the rail fill and the check really transition. The list, aria-current and the hidden status line
// use the real states at once. The rail's progress is the index of the step the customer is at (all done: the last),
// given as data-from and data-to, so the CSS can delay each dot until the rail reaches it.
const WORD = { todo: 'chưa tới', current: 'đang ở bước này', wait: 'đang chờ studio', done: 'đã xong' };

function progress(states) {
  const at = states.findIndex((state) => state === 'current' || state === 'wait');
  if (at >= 0) return at;
  return states.every((state) => state === 'done') ? states.length - 1 : 0;
}

function Check() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" />
    </svg>
  );
}

function Hourglass() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M7 3.5h10M7 20.5h10M8 3.5c0 4.5 4 5.5 4 8.5s-4 4-4 8.5M16 3.5c0 4.5-4 5.5-4 8.5s4 4 4 8.5" />
    </svg>
  );
}

export default function GalleryStepper({ steps }) {
  const key = steps.map((step) => step.state).join(' ');
  const [shown, setShown] = useState(() => steps.map(() => 'todo'));
  const [from, setFrom] = useState(0);
  const applied = useRef(shown);
  const [stop, setStop] = useState(null);
  const dots = useRef([]);

  useEffect(() => {
    const next = key.split(' ');
    const before = progress(applied.current);
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        applied.current = next;
        setFrom(before);
        setShown(next);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [key]);

  const open = steps.map((step, i) => (step.target ? i : -1)).filter((i) => i >= 0);
  const here = steps.findIndex((step) => step.state === 'current' || step.state === 'wait');
  const home = open.includes(here) ? here : open[open.length - 1];
  const tabStop = open.includes(stop) ? stop : home;

  // ←/→ (and Home/End) move between the dots that can be pressed: one tab stop for the whole list.
  function move(i, event) {
    const at = open.indexOf(i);
    const to = {
      ArrowRight: open[Math.min(at + 1, open.length - 1)],
      ArrowLeft: open[Math.max(at - 1, 0)],
      Home: open[0],
      End: open[open.length - 1],
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setStop(to);
    dots.current[to]?.focus();
  }

  const now = steps[here];

  return (
    <div className="g-flow">
      <ol className="g-steps" data-from={from} data-to={progress(shown)} aria-label="Các bước nhận ảnh">
        {steps.map((step, i) => {
          const label = `Bước ${i + 1}: ${step.title}, ${WORD[step.state]}`;
          const face = (
            <span className="g-face" aria-hidden="true">
              <span className="g-num">{i + 1}</span>
              <span className="g-check">
                <Check />
              </span>
              <span className="g-wait">
                <Hourglass />
              </span>
            </span>
          );
          return (
            <li
              key={step.title}
              className="g-step"
              data-state={shown[i]}
              aria-current={step.state === 'current' || step.state === 'wait' ? 'step' : undefined}
            >
              {step.target ? (
                <a
                  className="g-dot"
                  href={`#${step.target}`}
                  aria-label={label}
                  tabIndex={i === tabStop ? 0 : -1}
                  ref={(el) => {
                    dots.current[i] = el;
                  }}
                  onKeyDown={(event) => move(i, event)}
                  onFocus={() => setStop(i)}
                >
                  {face}
                </a>
              ) : (
                <button className="g-dot" type="button" disabled aria-label={label}>
                  {face}
                </button>
              )}
              <span className="g-title" data-text={step.title}>
                {step.title}
              </span>
              <span className="g-line">{step.line}</span>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" role="status">
        {now ? `Bước ${here + 1}: ${now.title}. ${now.line}` : ''}
      </p>
    </div>
  );
}
