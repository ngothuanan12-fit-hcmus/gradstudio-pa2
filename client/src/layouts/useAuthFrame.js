import { useEffect } from 'react';
import { useOutletContext } from 'react-router';

// What /dang-nhap and /dang-ky tell the frame around them (AuthLayout), so that its lens follows the form: how much of
// the e-mail is typed, and whether the form is being sent. The frame is back at rest when the form leaves.
// Gives back the theme on show and `flash`, the camera's flash of `studio`.
export default function useAuthFrame({ emailLen, busy }) {
  const { theme, flash, report } = useOutletContext();
  useEffect(() => {
    report({ emailLen, busy });
    return () => report({ emailLen: 0, busy: false });
  }, [emailLen, busy, report]);
  return { theme, flash };
}
