const DEFAULT_TIMEZONE = "Asia/Karachi";

/**
 * Formats a Date (or timestamp/date string) as YYYY-MM-DD in Asia/Karachi local time.
 * Avoids the UTC off-by-one-day bug from `toISOString().split("T")[0]` between midnight and 5 AM PKT.
 */
export function getLocalDateString(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    return getLocalDateString(new Date());
  }
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: DEFAULT_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
}

/**
 * Formats a Date as hh:mm AM/PM in Asia/Karachi local time.
 */
export function getLocalTimeString(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    return getLocalTimeString(new Date());
  }
  try {
    return d.toLocaleTimeString("en-US", {
      timeZone: DEFAULT_TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
}

/**
 * Returns YYYY-MM-DD in Asia/Karachi shifted by `daysOffset` days from today.
 */
export function getRelativeLocalDateString(daysOffset = 0) {
  const todayStr = getLocalDateString(new Date());
  const [y, m, d] = todayStr.split("-").map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + daysOffset));
  return shifted.toISOString().split("T")[0];
}
