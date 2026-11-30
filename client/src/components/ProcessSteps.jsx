import { useEffect, useRef, useState } from 'react';
import useMediaQuery from './useMediaQuery.js';

// "Từ một tin nhắn đến bộ ảnh hoàn chỉnh": the five steps as an ordered list. From 768 px every step is open
// (rows up to 1023 px, five columns from 1024 px). Below 768 px the steps are folded, step 01 open at first, and
// each opens by itself: when it scrolls into view, or when the pointer rests on it where there is one. It then
// stays open. Each title is still a button, so a step can be opened or folded by tap or keyboard.
export default function ProcessSteps({ steps }) {
  const narrow = useMediaQuery('(max-width: 767px)');
  const canHover = useMediaQuery('(hover: hover)');
  const [open, setOpen] = useState(() => new Set(steps[0] ? [steps[0].id] : []));
  const itemRefs = useRef([]);

  const openStep = (id) => setOpen((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  const toggleStep = (id) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // A step opens once most of its title is in the upper two thirds of the screen.
  useEffect(() => {
    if (!narrow) return undefined;
    const seen = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) openStep(entry.target.dataset.step);
        });
      },
      { rootMargin: '0px 0px -33% 0px', threshold: 0.6 },
    );
    itemRefs.current.forEach((el) => el && seen.observe(el));
    return () => seen.disconnect();
  }, [narrow]);

  return (
    <ol className="process">
      {steps.map((step, i) => {
        const number = String(i + 1).padStart(2, '0');
        const bodyId = `buoc-${step.id}`;
        const expanded = !narrow || open.has(step.id);
        return (
          <li
            key={step.id}
            className="process-step"
            onPointerEnter={narrow && canHover ? () => openStep(step.id) : undefined}
          >
            {narrow ? (
              <h3
                className="process-title"
                data-step={step.id}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
              >
                <button
                  type="button"
                  className="process-toggle"
                  aria-expanded={expanded}
                  aria-controls={bodyId}
                  onClick={() => toggleStep(step.id)}
                >
                  <span className="process-num" aria-hidden="true">
                    {number}
                  </span>
                  <span>{step.title}</span>
                </button>
              </h3>
            ) : (
              <h3 className="process-title">
                <span className="process-num" aria-hidden="true">
                  {number}
                </span>
                <span>{step.title}</span>
              </h3>
            )}
            <div className="process-body" id={bodyId} data-open={expanded ? 'true' : 'false'}>
              <div className="process-body-inner">
                <p>{step.text}</p>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
