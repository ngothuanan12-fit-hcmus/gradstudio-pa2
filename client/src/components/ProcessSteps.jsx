import { useState } from 'react';
import useMediaQuery from './useMediaQuery.js';

// "Từ một tin nhắn đến bộ ảnh hoàn chỉnh": the five steps as an ordered list. From 768 px every step is open
// (rows up to 1023 px, five columns from 1024 px). Below 768 px each step's title is a button that opens its text,
// one step at a time, step 01 open at first; the text stays in the page, only folded away.
export default function ProcessSteps({ steps }) {
  const narrow = useMediaQuery('(max-width: 767px)');
  const [open, setOpen] = useState(steps[0]?.id ?? null);

  return (
    <ol className="process">
      {steps.map((step, i) => {
        const number = String(i + 1).padStart(2, '0');
        const bodyId = `buoc-${step.id}`;
        const expanded = !narrow || open === step.id;
        return (
          <li key={step.id} className="process-step">
            {narrow ? (
              <h3 className="process-title">
                <button
                  type="button"
                  className="process-toggle"
                  aria-expanded={expanded}
                  aria-controls={bodyId}
                  onClick={() => setOpen(expanded ? null : step.id)}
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
