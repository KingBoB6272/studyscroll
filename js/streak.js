// Streak rules. Days are local 'YYYY-MM-DD' strings, so "today" always means
// the day on your phone's clock, never UTC.

export function localDay(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Calendar-day arithmetic done on the date parts, so 23- and 25-hour days are safe.
const dayNumber = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};
export const daysBetween = (from, to) => dayNumber(to) - dayNumber(from);
export const addDays = (day, n) => new Date((dayNumber(day) + n) * 86_400_000).toISOString().slice(0, 10);

// Run whenever the date may have changed. Each fully missed day costs one freeze;
// if there are not enough freezes to cover the gap, the streak ends.
// Returns {frozen: n} or {lost: n} when something happened, else {}.
export function settle(streak, today) {
  if (!streak.last || !streak.current) return {};
  const missed = daysBetween(streak.last, today) - 1;
  if (missed <= 0) return {};
  if (streak.freezes >= missed) {
    for (let i = 1; i <= missed; i++) streak.frozen.push(addDays(streak.last, i));
    streak.freezes -= missed;
    streak.last = addDays(today, -1);
    return { frozen: missed };
  }
  const lost = streak.current;
  streak.current = 0;
  return { lost };
}

// Call when today's count reaches the goal. Counts each day once.
// Returns null if today already counted, else {current, earnedFreeze, earnedTest}.
export const TEST_EVERY = 10;
export function reachGoal(streak, today) {
  settle(streak, today);
  if (streak.last && daysBetween(streak.last, today) <= 0 && streak.current) return null;
  streak.current += 1;
  streak.last = today;
  streak.longest = Math.max(streak.longest, streak.current);
  const earnedFreeze = streak.current % 7 === 0;
  if (earnedFreeze) streak.freezes += 1;
  return { current: streak.current, earnedFreeze, earnedTest: streak.current % TEST_EVERY === 0 };
}

export const daysToTest = (streak) => TEST_EVERY - (streak.current % TEST_EVERY);

export const goalMetToday = (streak, today) => streak.current > 0 && streak.last != null && daysBetween(streak.last, today) <= 0;
