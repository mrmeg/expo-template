/** "Save an event", declared once. Every caller imports this file; it has no server code in it. */
import * as z from "zod";

import { defineOperation } from "@mrmeg/ops";

const saved = z.object({ eventId: z.uuid(), saved: z.boolean() });

export const saveEvent = defineOperation({
  name: "events.save",
  title: "Save an event",
  description: "Add an event to the person's saved list. Saving it twice changes nothing. Can be undone.",
  kind: "update",
  openWorld: false,
  access: "user",
  surfaces: ["assistant", "siri"],
  undoable: true,
  input: z.object({ eventId: z.uuid() }),
  output: saved,
  errors: { event_not_found: "That event no longer exists. Pick another." },
});

export const unsaveEvent = defineOperation({
  name: "events.unsave",
  title: "Remove a saved event",
  description: "Take an event off the person's saved list.",
  kind: "update",
  openWorld: false,
  access: "user",
  surfaces: ["assistant", "siri"],
  input: z.object({ eventId: z.uuid() }),
  output: saved,
});
