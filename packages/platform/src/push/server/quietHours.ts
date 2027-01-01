import type { QuietHours } from "../operations";

export function inQuietHours(at: Date, hours: QuietHours | null): boolean {
  if (!hours || hours.start === hours.end) return false;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: hours.timeZone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const hour = parts.find(({ type }) => type === "hour")?.value;
  const minute = parts.find(({ type }) => type === "minute")?.value;
  const time = `${hour}:${minute}`;
  if (hours.start < hours.end) return time >= hours.start && time < hours.end;
  return time >= hours.start || time < hours.end;
}
