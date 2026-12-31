import * as operations from "@/core/tasks/operations";
import en from "@/client/features/i18n/translations/en";
import es from "@/client/features/i18n/translations/es";
import { describeWrite, editableText, operationKey, QUEUED_OPERATIONS, refreshedInput, withText } from "../writes";

const A = "00000000-0000-4000-8000-00000000000a";
const board = {
  open: { count: 1, tasks: [{ id: A, title: "Water the plants", doneAt: null, canEdit: true, version: 7 }] },
  done: { count: 0, tasks: [] },
};
const complete = (code: string) => ({ name: "tasks.complete", input: { id: A, expectedVersion: 3 }, error: { code } });
const create = { name: "tasks.create", input: { id: A, title: "Call mum" }, error: { code: "invalid_input" } };

describe("the registry of writes that may wait", () => {
  it("has every operation the app declares as offline: queue, and no other", () => {
    const declared = Object.values(operations).filter((value) => (value as { offline?: string })?.offline === "queue");
    expect(new Set(QUEUED_OPERATIONS)).toEqual(new Set(declared));
    expect(declared.length).toBeGreaterThan(0);
  });

  it("names each one in both languages", () => {
    for (const { name } of QUEUED_OPERATIONS) {
      const key = operationKey(name) as keyof typeof en.offline.operations;
      expect(en.offline.operations[key]).toBeTruthy();
      expect(es.offline.operations[key]).toBeTruthy();
    }
  });

  it("describes a write in the person's words, or not at all", () => {
    expect(describeWrite(create, { board: undefined })).toBe("Call mum");
    expect(describeWrite(complete("task_changed"), { board })).toBe("Water the plants");
    expect(describeWrite(complete("task_changed"), { board: undefined })).toBeNull();
    expect(describeWrite({ name: "gone.operation", input: {} }, { board })).toBeNull();
  });

  it("offers a correction only where there is text to correct", () => {
    expect(editableText(create)).toBe("Call mum");
    expect(withText(create, "Call dad")).toEqual({ id: A, title: "Call dad" });
    expect(editableText(complete("task_changed"))).toBeNull();
  });

  it("retries a change refused as stale against the task as it is now", () => {
    expect(refreshedInput(complete("task_changed"), { board })).toEqual({ id: A, expectedVersion: 7 });
    expect(refreshedInput(complete("internal"), { board })).toBeUndefined();
    expect(refreshedInput(complete("task_changed"), { board: undefined })).toBeUndefined();
    expect(refreshedInput(create, { board })).toBeUndefined();
  });
});
