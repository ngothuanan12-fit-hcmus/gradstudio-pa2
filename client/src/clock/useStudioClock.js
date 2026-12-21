import { useContext } from 'react';
import { studioMinutes, todayStudioIso } from '../utils/date.js';
import { ClockContext } from './ClockContext.jsx';

// The studio's today (YYYY-MM-DD) and the minutes since its midnight, in Vietnam's time, by the server's clock
// (ClockContext). Every calendar and time list of the client starts from these instead of the browser's clock.
export default function useStudioClock() {
  const offset = useContext(ClockContext);
  const at = new Date(new Date().getTime() + offset);
  return { today: todayStudioIso(at), minutes: studioMinutes(at) };
}
