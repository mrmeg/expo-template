/**
 * Data for the Material Lab: the Daylight skies from the Terlo redesign
 * canvas. Each sky is a start-time band: its color (the glow, the chip's dot,
 * the filled action), the two neighbours that join it in the ambient glow,
 * and an ink shade of the same hue for text on a light ground, where the sky
 * itself is too pale to read.
 *
 * Raw colors are data here; the screen takes them from this file.
 */

export type Sky = {
  id: string;
  label: string;
  /** When the sky applies, as the event's chip reads it. */
  time: string;
  /** The sky: glow source, chip dot, filled action. */
  color: string;
  /** Text in the sky's hue on a light ground (4.5:1 on white). */
  ink: string;
  /** The glow's sources, this sky first. */
  glow: readonly [string, string, string];
};

const MORNING = "#FFC857";
const AFTERNOON = "#FF8A4C";
const DUSK = "#FF5E8A";
const EVENING = "#A77BFF";
const LATE = "#6C8CFF";

export const SKIES: readonly Sky[] = [
  { id: "morning", label: "Morning", time: "9:30 AM", color: MORNING, ink: "#8A6402", glow: [MORNING, AFTERNOON, DUSK] },
  { id: "afternoon", label: "Afternoon", time: "3:30 PM", color: AFTERNOON, ink: "#AF4A00", glow: [AFTERNOON, MORNING, DUSK] },
  { id: "dusk", label: "Dusk", time: "6:00 PM", color: DUSK, ink: "#C6235C", glow: [DUSK, AFTERNOON, EVENING] },
  { id: "evening", label: "Evening", time: "7:30 PM", color: EVENING, ink: "#7D4ECE", glow: [EVENING, DUSK, LATE] },
  { id: "late", label: "Late", time: "10:00 PM", color: LATE, ink: "#3A56C8", glow: [LATE, EVENING, DUSK] },
];

/** Text on a filled sky: near-black, 6.4:1 on the darkest sky. */
export const SKY_INK_ON_FILL = "#0B0A10";
