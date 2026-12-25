import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import listRoom from './ui/listRoom.js';

// A time picker after the Minimal Soft UI design's ControlsPopovers dropdown, written for React: a button with a clock,
// the time and a chevron, opening a listbox of times (always 24-hour, unlike <input type="time">). The label is a real,
// visible <label> for the button, and the button is named by the label and the time ("Từ 08:00").
// Keys on the button: ↓ ↑ Enter Space open. In the list: ↑ ↓ move, Home End, PageUp PageDown by 8, Enter Space choose,
// Esc closes back to the button, Tab closes; typing digits jumps ("18" → 18:00). It opens with the chosen time in the
// middle of the list (its scrollTop set, not scrollIntoView, which would scroll the page too), above the button when
// there is no room below, and closes on a press outside. `name` is on the button, so a form can focus it by name.
// LIST_MAX is .tl-list's height at most, with the 8 px round it (ui.css).
const LIST_MAX = 288;
export default function TimeListbox({
  id,
  label,
  name,
  value,
  options,
  error,
  onChange,
  inline = false,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [{ above, room }, setPlace] = useState({ above: false, room: LIST_MAX });
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const typed = useRef({ text: '', at: 0 });
  const start = useRef(0);
  const listId = `${id}-list`;
  const errorId = error ? `${id}-error` : undefined;

  function show() {
    setPlace(listRoom(buttonRef.current, LIST_MAX));
    start.current = Math.max(0, options.indexOf(value));
    setActive(start.current);
    setOpen(true);
  }
  function close(focusButton = true) {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  }
  function choose(time) {
    onChange(time);
    close();
  }

  // An option kept in the middle of the list.
  function centre(i) {
    const list = listRef.current;
    const option = list?.children[i];
    if (list && option) list.scrollTop = option.offsetTop - list.clientHeight / 2 + option.offsetHeight / 2;
  }
  function moveTo(i) {
    setActive(i);
    centre(i);
  }

  // While open: the list takes focus with the chosen time in the middle, and a press outside closes it.
  useEffect(() => {
    if (!open) return undefined;
    listRef.current?.focus();
    centre(start.current);
    const outside = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  function onButtonKey(event) {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      show();
    }
  }

  function onListKey(event) {
    const last = options.length - 1;
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[event.key];
    if (step) {
      event.preventDefault();
      moveTo(Math.min(last, Math.max(0, active + step)));
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      moveTo(event.key === 'Home' ? 0 : last);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === 'Escape') {
      // Only the list closes, not a dialog around it.
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') {
      close(false);
    } else if (/^\d$/.test(event.key)) {
      const now = Date.now();
      const text = now - typed.current.at < 800 ? typed.current.text + event.key : event.key;
      typed.current = { text, at: now };
      const hit = options.findIndex((t) => t.replace(':', '').startsWith(text) || t.startsWith(text));
      if (hit >= 0) moveTo(hit);
    }
  }

  return (
    <div className={inline ? 'field tl is-inline' : 'field tl'}>
      <label className="field-label" id={`${id}-label`} htmlFor={id}>
        {label}
      </label>
      <div className="tl-wrap" ref={rootRef}>
        <button
          ref={buttonRef}
          id={id}
          name={name}
          type="button"
          className="tl-trigger"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-labelledby={`${id}-label ${id}`}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={errorId}
          disabled={disabled}
          onClick={() => (open ? close() : show())}
          onKeyDown={onButtonKey}
        >
          <Icon name="clock" />
          <span className="tl-value">{value}</span>
          <Icon name="chevron-down" />
        </button>
        {open ? (
          <ul
            ref={listRef}
            id={listId}
            style={{ '--room': `${room}px` }}
            className={above ? 'tl-list is-above' : 'tl-list'}
            role="listbox"
            tabIndex={-1}
            aria-labelledby={`${id}-label`}
            aria-activedescendant={`${id}-opt-${active}`}
            onKeyDown={onListKey}
          >
            {options.map((t, i) => (
              <li
                key={t}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={t === value}
                className={i === active ? 'is-active' : undefined}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(t)}
              >
                {t}
                {t === value ? <Icon name="check" /> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {error ? (
        <span className="field-error" id={errorId}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
