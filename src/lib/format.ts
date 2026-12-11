/** Dates are stored as YYYY-MM-DD; format without timezone shifts. */
function parse(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function formatDate(d: string, short = false): string {
  return parse(d).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: short ? undefined : "short",
    month: "short",
    day: "numeric",
    year: short ? undefined : "numeric",
  });
}

export function formatMonth(ym: string): string {
  return parse(`${ym}-01`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
}

export function todayLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
