export const APP_TIMEZONE = "America/Mazatlan";
export const APP_LOCALE = "es-MX";

function getTimezoneOffset(tz: string, date: Date): number {
  const fmt = (timeZone: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(date);

  const getDate = (parts: Intl.DateTimeFormatPart[]) => {
    const g = (type: string) => parseInt(parts.find((p) => p.type === type)?.value || "0", 10);
    return new Date(
      g("year"),
      g("month") - 1,
      g("day"),
      g("hour"),
      g("minute"),
      g("second"),
    ).getTime();
  };

  return Math.round((getDate(fmt("UTC")) - getDate(fmt(tz))) / 60000);
}

export function parseAsTimezone(dateStr: string): Date {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return new Date();
  const browserOffset = d.getTimezoneOffset();
  const tzOffset = getTimezoneOffset(APP_TIMEZONE, d);
  return new Date(d.getTime() + (browserOffset - tzOffset) * 60000);
}

export function nowUTC(): string {
  return new Date().toISOString();
}

export function formatInTimezone(
  date: Date | string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(APP_LOCALE, {
    timeZone: APP_TIMEZONE,
    ...options,
  }).format(d);
}
