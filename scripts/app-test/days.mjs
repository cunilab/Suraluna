// The calendar of the rules, worked out independently of the app.

export function jakartaDay(ms = Date.now()) {
  return new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
}

export function daysAfter(date, days) {
  const instant = new Date(`${date}T00:00:00Z`);
  instant.setUTCDate(instant.getUTCDate() + days);
  return instant.toISOString().slice(0, 10);
}

export function threeMonthsAfter(date) {
  const instant = new Date(`${date}T00:00:00Z`);
  const day = instant.getUTCDate();
  instant.setUTCDate(1);
  instant.setUTCMonth(instant.getUTCMonth() + 3);
  const lastDay = new Date(instant);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  instant.setUTCDate(Math.min(day, lastDay.getUTCDate()));
  return instant.toISOString().slice(0, 10);
}
