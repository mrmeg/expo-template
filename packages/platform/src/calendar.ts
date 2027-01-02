interface CommonEvent {
  /** Stable, globally unique identifier, typically an app id plus its domain. */
  uid: string;
  title: string;
  description?: string;
  location?: string;
  url?: string;
}

export type CalendarEvent = CommonEvent & (
  | { allDay: true; start: string; /** Last included calendar day. */ end?: string }
  | { allDay?: false; start: Date | string; end?: Date | string; timeZone?: string }
);

export interface CalendarOptions {
  stamp?: Date;
  productId?: string;
  /** Duration of timed events with no end, in minutes. Defaults to 60. */
  defaultDurationMinutes?: number;
}

export function escapeIcsText(value: string): string {
  // eslint-disable-next-line no-control-regex -- iCalendar TEXT excludes ASCII controls other than tabs and line feeds.
  return value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "")
    .replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

function utf8Bytes(value: string) {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0)!;
    bytes += code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
  }
  return bytes;
}

export function foldIcsLine(line: string): string {
  const lines: string[] = [];
  let current = "";
  let width = 0;
  for (const char of line.match(/\\[\s\S]|[\s\S]/gu) ?? []) {
    const size = utf8Bytes(char);
    if (width + size > 75) {
      lines.push(current);
      current = " ";
      width = 1;
    }
    current += char;
    width += size;
  }
  return [...lines, current].join("\r\n");
}

const ONEDAY = 86_400_000;

function calendarDay(value: string): Date {
  const day = /^(\d{4}-\d{2}-\d{2})(?:$|[T ])/.exec(value)?.[1];
  const date = new Date(`${day}T00:00:00Z`);
  if (!day || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) throw new RangeError("Invalid calendar date");
  return date;
}

function utc(value: Date): string {
  return value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function localToUtc(local: string, timeZone: string): Date {
  const format = new Intl.DateTimeFormat("en-GB", {
    timeZone, calendar: "iso8601", numberingSystem: "latn",
    hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  calendarDay(local);
  const requested = new Date(`${local}Z`).getTime();
  if (!Number.isFinite(requested) || Number(local.slice(11, 13)) > 23) throw new RangeError("Invalid local calendar time");
  const second = Math.floor(requested / 1000) * 1000;
  const localAsUtc = (instant: number) => {
    const parts = Object.fromEntries(format.formatToParts(instant).map(({ type, value }) => [type, value]));
    return new Date(`${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`).getTime();
  };
  // Probe offsets on both sides of a possible transition. In a repeated
  // hour the earlier instant wins. A skipped local time has no valid instant.
  const candidates = [-ONEDAY, 0, ONEDAY].map((delta) => {
    const sample = second + delta;
    return second - (localAsUtc(sample) - sample);
  });
  const instant = Math.min(...candidates.filter((value) => localAsUtc(value) === second));
  if (!Number.isFinite(instant)) throw new RangeError("Local calendar time does not exist in this time zone");
  return new Date(instant + requested - second);
}

function timed(value: Date | string, zone?: string): Date {
  if (value instanceof Date) return value;
  const normalized = value.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00");
  if (/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,6})?)?$/.test(normalized)) {
    if (!zone) throw new RangeError("Local calendar times need an IANA time zone");
    return localToUtc(normalized, zone);
  }
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,6})?)?(?:Z|[+-]\d\d:?\d\d)$/.test(normalized)) {
    throw new RangeError("Use an ISO calendar time with an offset or IANA time zone");
  }
  calendarDay(normalized);
  return new Date(normalized);
}

function eventDates(event: CalendarEvent, duration: number) {
  if (event.allDay) {
    const first = calendarDay(event.start);
    const last = calendarDay(event.end ?? event.start);
    if (last < first) throw new RangeError("Calendar end precedes start");
    return [
      `DTSTART;VALUE=DATE:${utc(first).slice(0, 8)}`,
      `DTEND;VALUE=DATE:${utc(new Date(last.getTime() + ONEDAY)).slice(0, 8)}`,
    ];
  }
  const start = timed(event.start, event.timeZone);
  const end = event.end === undefined ? new Date(start.getTime() + duration * 60_000) : timed(event.end, event.timeZone);
  if (!(end > start)) throw new RangeError("Calendar end must be after start");
  return [`DTSTART:${utc(start)}`, `DTEND:${utc(end)}`];
}

function eventUrl(value: string): string {
  const url = value.trim();
  // URL is an RFC 5545 URI value and is never escaped as TEXT.
  // eslint-disable-next-line no-control-regex -- A URI value must not inject iCalendar content lines.
  if (!/^https?:\/\/[^\s\u0000-\u001f\u007f]+$/i.test(url)) throw new RangeError("Invalid calendar URL");
  return url;
}

export function buildIcs(
  events: readonly CalendarEvent[],
  { stamp = new Date(), productId = "-//mrmeg//Expo Platform//EN", defaultDurationMinutes = 60 }: CalendarOptions = {},
): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:${escapeIcsText(productId)}`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  const stamped = utc(stamp);
  for (const event of events) {
    if (!event.uid.trim()) throw new RangeError("Calendar events need a stable UID");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${escapeIcsText(event.uid)}`,
      `DTSTAMP:${stamped}`,
      ...eventDates(event, defaultDurationMinutes),
      `SUMMARY:${escapeIcsText(event.title)}`,
    );
    if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
    if (event.location) lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    if (event.url) lines.push(`URL:${eventUrl(event.url)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}
