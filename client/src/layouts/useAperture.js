import { useCallback, useEffect, useRef, useState } from 'react';

// The opening's radius: each frame covers 14 % of the way to its target (40 % while sending) and stops there. Under
// reduced motion it jumps. `reset` closes it, so it opens again from 0 when `cinema` comes back.
export default function useAperture(focusField, emailLen, pwVisible, submitting, done) {
  const rRef = useRef(182);
  const [r, setR] = useState(182);
  const rafRef = useRef(null);
  const reducedRef = useRef(false);
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedRef.current = mq.matches;
    function onChange() {
      reducedRef.current = mq.matches;
    }
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const reset = useCallback(() => {
    rRef.current = 0;
    setR(0);
    setResetKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let target;
    if (done) target = 236;
    else if (submitting) target = 0;
    else if (focusField === 'password') target = pwVisible ? 128 : 74;
    else if (focusField === 'email') target = Math.min(182 + 4 * emailLen, 236);
    else target = 182;

    if (reducedRef.current) {
      rRef.current = target;
      setR(target);
      return undefined;
    }

    const tgt = { v: target };

    function step() {
      const speed = submitting && !done ? 0.4 : 0.14;
      const next = rRef.current + (tgt.v - rRef.current) * speed;
      if (Math.abs(next - tgt.v) < 0.5) {
        rRef.current = tgt.v;
        setR(tgt.v);
        return;
      }
      rRef.current = next;
      setR(next);
      rafRef.current = requestAnimationFrame(step);
    }

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [focusField, emailLen, pwVisible, submitting, done, resetKey]);

  return [r, reset];
}
