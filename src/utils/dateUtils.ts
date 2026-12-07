import { parseAsTimezone, nowUTC, formatInTimezone } from "@/config/timezone";

export { parseAsTimezone, nowUTC, formatInTimezone };

/**
 * Creates a local date from date string parts to avoid timezone issues.
 * Use this instead of `new Date(dateString)` for date-only strings (YYYY-MM-DD).
 */
export const createLocalDateFromString = (dateString: string): Date => {
  if (!dateString || !dateString.match(/^\d{4}-\d{2}-\d{2}$/)) {
    console.warn("Invalid date string format:", dateString);
    return new Date();
  }

  const [year, month, day] = dateString.split("-").map((num) => parseInt(num, 10));
  return new Date(year, month - 1, day, 12, 0, 0, 0);
};

/**
 * Formats a date to YYYY-MM-DD string using local time to avoid timezone issues.
 * Use this instead of `date.toISOString().split('T')[0]`.
 */
export const formatDateToLocalString = (date: Date): string => {
  if (!date || !(date instanceof Date) || isNaN(date.getTime())) {
    console.warn("Invalid date provided:", date);
    return "";
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

/**
 * Converts an HTML input date value to a properly formatted date string.
 * HTML date inputs always return YYYY-MM-DD format.
 */
export const formatInputDateToString = (inputValue: string): string => {
  if (!inputValue) return "";

  if (inputValue.match(/^\d{4}-\d{2}-\d{2}$/)) {
    return inputValue;
  }

  console.warn("Invalid input date format:", inputValue);
  return "";
};

/**
 * Creates a Date object from HTML input date value maintaining local timezone.
 */
export const createDateFromInput = (inputValue: string): Date | undefined => {
  if (!inputValue) return undefined;

  const [year, month, day] = inputValue.split("-").map((num) => parseInt(num, 10));
  return new Date(year, month - 1, day, 12, 0, 0, 0);
};
