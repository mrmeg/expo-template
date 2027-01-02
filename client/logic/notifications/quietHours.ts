/** Quiet hours as Settings offers them: one span, on or off. */
export interface QuietHours {
  start: string;
  end: string;
  timeZone: string;
}

/** What turning the switch on sets, in the device's time zone. */
export function defaultQuietHours(timeZone: string): QuietHours {
  return { start: "22:00", end: "07:00", timeZone };
}

/** `22:00` as the language writes it: `10:00 PM`, `22:00`. */
export function formatWallTime(time: string, language: string): string {
  const [hour, minute] = time.split(":").map(Number);
  return new Intl.DateTimeFormat(language, { hour: "numeric", minute: "2-digit", timeZone: "UTC" })
    .format(new Date(Date.UTC(2000, 0, 1, hour, minute)));
}
