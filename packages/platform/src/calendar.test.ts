/** @jest-environment node */
import { buildIcs } from "./calendar";

const stamp = new Date("2026-01-02T03:04:05Z");

test("folds UTF-8 and escaping without breaking code points or content lines", () => {
  const start = new Date("2026-07-05T14:30:00Z");
  const title = `Event ;,\\\r\n${"é🐈".repeat(35)}`;
  const result = buildIcs([{ uid: "event@example.com", start, title, url: "https://example.com/event?a=1,b=2" }], { stamp });
  const lines = result.split("\r\n");
  expect(lines.every((line) => Buffer.byteLength(line) <= 75)).toBe(true);
  expect(result).not.toMatch(/(?<!\r)\n/);
  const text = result.replace(/\r\n /g, "");
  expect(text).toContain(`SUMMARY:Event \\;\\,\\\\\\n${"é🐈".repeat(35)}\r\n`);
  expect(text).toContain("URL:https://example.com/event?a=1,b=2\r\n");
  expect(text).toContain("DTSTAMP:20260102T030405Z\r\n");
  expect(text).toContain("DTEND:20260705T153000Z\r\n");
});

test("writes exclusive all-day dates across DST and uses stable identifiers", () => {
  const events = [{ uid: "vacation@example.com", title: "Vacation", allDay: true, start: "2026-03-07", end: "2026-03-08" }] as const;
  const result = buildIcs(events, { stamp });
  expect(result).toEqual(buildIcs(events, { stamp }));
  expect(result).toContain("UID:vacation@example.com\r\n");
  expect(result).toContain("DTSTART;VALUE=DATE:20260307\r\nDTEND;VALUE=DATE:20260309\r\n");
  expect(() => buildIcs([{ ...events[0], start: "2026-02-29" }], { stamp })).toThrow("Invalid calendar date");
});

test("converts named zone wall time to UTC, including DST ambiguity", () => {
  const event = { uid: "event@example.com", title: "Event", start: "2026-11-01T01:30:00", timeZone: "America/New_York" };
  expect(buildIcs([event], { stamp })).toContain("DTSTART:20261101T053000Z");
  expect(buildIcs([{ ...event, start: "2026-11-01T01:30:00-05:00" }], { stamp })).toContain("DTSTART:20261101T063000Z");
  expect(() => buildIcs([{ ...event, start: "2026-03-08T02:30:00" }], { stamp })).toThrow("does not exist");
});
