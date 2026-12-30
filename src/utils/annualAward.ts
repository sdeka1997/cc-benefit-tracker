import { addYears, isValid, parseISO, startOfDay } from 'date-fns';

/** Annual awards begin at the first anniversary, independent of the annual fee's saved year. */
export function annualAwardPeriod(openedOn: string | undefined, now = new Date(), anniversaryOn?: string) {
  if (!openedOn || !/^\d{4}-\d{2}-\d{2}$/.test(openedOn)) return null;
  const opening = parseISO(openedOn);
  if (!isValid(opening)) return null;
  const today = startOfDay(now);
  const firstAward = addYears(opening, 1);
  if (anniversaryOn && isValid(parseISO(anniversaryOn))) {
    const override = parseISO(anniversaryOn);
    firstAward.setMonth(override.getMonth(), override.getDate());
  }
  let years = today.getFullYear() - opening.getFullYear();
  if (addYears(firstAward, years - 1) > today) years--;
  const eligible = years >= 1;
  return {
    eligible, firstAward,
    start: eligible ? addYears(firstAward, years - 1) : firstAward,
    end: eligible ? addYears(firstAward, years) : addYears(firstAward, 1),
  };
}
