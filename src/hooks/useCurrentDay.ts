import { useEffect, useState } from 'react';
import { format } from 'date-fns';
const systemClock = () => new Date();

/** Refresh date-dependent views after midnight and when returning to the app. */
export function useCurrentDay(clock = systemClock): string {
  const [day, setDay] = useState(() => format(clock(), 'yyyy-MM-dd'));
  useEffect(() => {
    const refresh = () => setDay(format(clock(), 'yyyy-MM-dd'));
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [clock]);
  return day;
}
