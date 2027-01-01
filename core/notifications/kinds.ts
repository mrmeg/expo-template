/**
 * The notifications the app sends, declared once: the server renders the words
 * in the recipient's language and sends them (`server/push/server.ts`), and the
 * app reads the same kinds for its settings, Android channels and the path a
 * tap opens (`client/lib/push/`).
 *
 * `data` goes through Expo, Apple and Google and shows on a locked screen, so
 * it carries only what the words and the path need.
 */
import { defineNotification } from "@mrmeg/expo-platform/push";

/** Sent by `tasks.complete` to the owner's other devices. */
export const taskCompletedNotification = defineNotification<{ taskId: string; title: string }>({
  kind: "task.completed",
  strings: {
    en: { title: "Task completed", body: "{title}" },
    es: { title: "Tarea completada", body: "{title}" },
  },
  route: () => "/tasks",
  // One notification per task: completing it again replaces the last one.
  collapseKey: (data) => data.taskId,
  androidChannel: { id: "tasks", name: "Tasks" },
});

export const notificationKinds = [taskCompletedNotification] as const;
