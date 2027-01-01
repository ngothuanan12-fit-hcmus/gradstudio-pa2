import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';

// The answer about a picked slot (utils/slotNotice.js): free, or busy and why. When the API refused a send or a save,
// `notDone` says what did not happen, and the focus moves here from the button, so the reason is in view and read out.
export default function SlotNotice({ notice, notDone, children, ...rest }) {
  const boxRef = useRef(null);
  const refused = Boolean(notice.refused);

  useEffect(() => {
    if (refused) boxRef.current?.focus();
    return undefined;
  }, [refused]);

  return (
    <div
      ref={boxRef}
      className={`avail-banner ${notice.available ? 'is-free' : 'is-conflict'}`}
      tabIndex={refused ? -1 : undefined}
      {...rest}
    >
      {refused ? (
        <p>
          <strong>{notDone}</strong>
        </p>
      ) : null}
      <p>
        <Icon name={notice.available ? 'check' : 'alert'} /> {notice.message}
      </p>
      {children}
    </div>
  );
}
