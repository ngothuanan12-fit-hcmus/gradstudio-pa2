import { useEffect, useId, useRef, useState } from 'react';
import Icon from '../Icon.jsx';
import listRoom from './listRoom.js';

// Custom accessible listbox select with keyboard navigation and automatic viewport boundary flip.
// MENU_MAX is .cs-menu's height at most (admin.css). The keys stay on the button, so the list is no Tab stop, which a
// browser would make of a list that scrolls.
const MENU_MAX = 240;
export default function Select({
  id,
  label,
  value,
  options = [],
  onChange,
  placeholder = 'Chọn…',
  disabled = false,
  error,
  hint,
  className = '',
}) {
  const autoId = useId();
  const fieldId = id || autoId;
  const listboxId = `${fieldId}-listbox`;
  const labelId = `${fieldId}-label`;
  const hintId = hint ? `${fieldId}-hint` : null;
  const errorId = error ? `${fieldId}-error` : null;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [pos, setPos] = useState({ above: false, alignEnd: false, room: MENU_MAX });

  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const pointed = useRef(false);

  const selected = options.find((opt) => opt.value === value) || null;

  function findNextEnabled(start, step) {
    if (!options.length) return -1;
    let idx = start;
    for (let i = 0; i < options.length; i += 1) {
      idx = (idx + step + options.length) % options.length;
      if (!options[idx].disabled) return idx;
    }
    return -1;
  }

  function openMenu(initialIndex) {
    if (disabled || !options.length) return;
    const currentIdx = options.findIndex((opt) => opt.value === value && !opt.disabled);
    const startIdx = initialIndex >= 0 ? initialIndex : currentIdx >= 0 ? currentIdx : findNextEnabled(-1, 1);
    setActiveIndex(startIdx);
    setOpen(true);
  }

  function commit(opt) {
    if (!opt || opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return undefined;

    function updatePosition() {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) return;
      const rect = trigger.getBoundingClientRect();
      const menuWidth = menu.offsetWidth || rect.width;
      // The height of all its options, not the one it has now, which may already be cut to the room.
      const { above, room } = listRoom(trigger, Math.min(menu.scrollHeight + 2, MENU_MAX));
      const alignEnd = rect.left + menuWidth > window.innerWidth - 12 && rect.right - menuWidth >= 12;
      setPos({ above, alignEnd, room });
    }

    updatePosition();

    function handlePointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  // The option the keys are on stays in view: the list's own scrollTop, not scrollIntoView, which would scroll the page
  // too. Not for the option under the pointer, or the list would slip away from it.
  useEffect(() => {
    const menu = menuRef.current;
    const option = menu?.children[activeIndex];
    if (!open || !option || pointed.current) return undefined;
    const least = option.offsetTop + option.offsetHeight - menu.clientHeight;
    menu.scrollTop = Math.max(least, Math.min(menu.scrollTop, option.offsetTop));
    return undefined;
  }, [open, activeIndex, pos.room]);

  function handleTriggerKeyDown(event) {
    if (disabled) return;
    pointed.current = false;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open)
        openMenu(
          findNextEnabled(
            options.findIndex((o) => o.value === value),
            1,
          ),
        );
      else setActiveIndex((prev) => findNextEnabled(prev, 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open)
        openMenu(
          findNextEnabled(
            options.findIndex((o) => o.value === value),
            -1,
          ),
        );
      else setActiveIndex((prev) => findNextEnabled(prev, -1));
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      setActiveIndex(findNextEnabled(-1, 1));
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      setActiveIndex(findNextEnabled(0, -1));
    } else if ((event.key === 'Enter' || event.key === ' ') && open) {
      event.preventDefault();
      if (activeIndex >= 0 && options[activeIndex]) commit(options[activeIndex]);
      else setOpen(false);
    }
  }

  return (
    <div className={`field custom-select ${className}`.trim()} ref={rootRef}>
      <label className="field-label" id={labelId} htmlFor={fieldId}>
        {label}
      </label>
      <div className="cs-wrap">
        <button
          ref={triggerRef}
          id={fieldId}
          type="button"
          className="cs-trigger"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-labelledby={`${labelId} ${fieldId}-value`}
          aria-activedescendant={open && activeIndex >= 0 ? `${fieldId}-opt-${activeIndex}` : undefined}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          disabled={disabled}
          onClick={() => {
            pointed.current = false;
            if (open) setOpen(false);
            else openMenu(-1);
          }}
          onKeyDown={handleTriggerKeyDown}
        >
          <span id={`${fieldId}-value`} className={selected ? 'cs-value' : 'cs-placeholder'}>
            {selected ? selected.label : placeholder}
          </span>
          <span className="cs-chevron" aria-hidden="true">
            <Icon name="chevron-down" />
          </span>
        </button>

        {open ? (
          <ul
            ref={menuRef}
            id={listboxId}
            style={{ '--room': `${pos.room}px` }}
            className={`cs-menu${pos.above ? ' is-above' : ''}${pos.alignEnd ? ' is-align-end' : ''}`}
            role="listbox"
            tabIndex={-1}
            aria-labelledby={labelId}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <li
                  key={opt.value}
                  id={`${fieldId}-opt-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled ? 'true' : undefined}
                  className={`cs-option${isSelected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}${opt.disabled ? ' is-disabled' : ''}`}
                  onMouseEnter={() => {
                    pointed.current = true;
                    if (!opt.disabled) setActiveIndex(idx);
                  }}
                  onClick={() => commit(opt)}
                >
                  <span className="cs-option-main">
                    <span>{opt.label}</span>
                    {opt.sub ? <span className="cs-option-sub">{opt.sub}</span> : null}
                  </span>
                  {isSelected ? (
                    <span className="cs-option-check" aria-hidden="true">
                      <Icon name="check" />
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
      {hint ? (
        <span className="field-hint" id={hintId}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span className="field-error" id={errorId}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
