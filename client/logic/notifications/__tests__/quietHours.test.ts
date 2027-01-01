import { defaultQuietHours, formatWallTime } from "../quietHours";

test("a wall time reads as the language writes it, in no time zone", () => {
  expect(formatWallTime("22:00", "en-US")).toMatch(/^10:00\sPM$/);
  expect(formatWallTime("07:30", "es-ES")).toBe("7:30");
});

test("the offered hours carry the device's zone", () => {
  expect(defaultQuietHours("America/Indiana/Indianapolis")).toEqual({ start: "22:00", end: "07:00", timeZone: "America/Indiana/Indianapolis" });
});
