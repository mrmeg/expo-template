import {
  BOARD_INPUT,
  BOARD_QUERY_KEY,
  tasksView,
  validateTaskDraft,
  withoutTask,
  withTaskDone,
  type TasksBoard,
} from "../board";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const C = "00000000-0000-4000-8000-00000000000c";
const DONE_AT = "2026-11-29T10:00:00.000Z";

const board: TasksBoard = {
  open: {
    count: 2,
    tasks: [
      { id: A, title: "Water the plants", doneAt: null, canEdit: true, version: 1 },
      { id: B, title: "Book the dentist", doneAt: null, canEdit: true, version: 1 },
    ],
  },
  done: { count: 1, tasks: [{ id: C, title: "Renew passport", doneAt: DONE_AT, canEdit: true, version: 1 }] },
};

describe("the board's query key", () => {
  it("is the key opQuery builds, shared by the loader and the screen", () => {
    expect(BOARD_QUERY_KEY).toEqual(["tasks.board", {}]);
    expect(BOARD_INPUT).toEqual({});
  });
});

describe("validateTaskDraft", () => {
  it("uses tasks.create's own input schema: trimmed, 1 to 200 characters", () => {
    expect(validateTaskDraft("  Call mum ")).toEqual({ ok: true, input: { title: "Call mum" } });
    expect(validateTaskDraft("   ")).toEqual({ ok: false, reason: "empty" });
    expect(validateTaskDraft("")).toEqual({ ok: false, reason: "empty" });
    expect(validateTaskDraft("x".repeat(201))).toEqual({ ok: false, reason: "too_long" });
    expect(validateTaskDraft("x".repeat(200)).ok).toBe(true);
  });
});

describe("withTaskDone", () => {
  it("moves an open task to the top of done and adjusts both counts", () => {
    const next = withTaskDone(board, B, "2026-11-29T11:00:00.000Z");
    expect(next.open).toEqual({ count: 1, tasks: [board.open.tasks[0]] });
    expect(next.done.count).toBe(2);
    expect(next.done.tasks.map((task) => [task.id, task.doneAt])).toEqual([
      [B, "2026-11-29T11:00:00.000Z"],
      [C, DONE_AT],
    ]);
  });

  it("moves a done task to the end of open (its reopen)", () => {
    const next = withTaskDone(board, C, null);
    expect(next.done).toEqual({ count: 0, tasks: [] });
    expect(next.open.count).toBe(3);
    expect(next.open.tasks.at(-1)).toEqual({ id: C, title: "Renew passport", doneAt: null, canEdit: true, version: 1 });
  });

  it("leaves the board alone for a task that is not where it is moving from", () => {
    expect(withTaskDone(board, C, DONE_AT)).toBe(board);
    expect(withTaskDone(board, A, null)).toBe(board);
    expect(withTaskDone(board, "missing", DONE_AT)).toBe(board);
  });
});

describe("withoutTask", () => {
  it("drops the task from its section and counts it out", () => {
    expect(withoutTask(board, A).open).toEqual({ count: 1, tasks: [board.open.tasks[1]] });
    expect(withoutTask(board, C).done).toEqual({ count: 0, tasks: [] });
    expect(withoutTask(board, "missing")).toEqual(board);
  });
});

describe("tasksView", () => {
  const base = { authConfigured: true, session: "signed_in" as const, board: undefined, refusal: null };

  it("puts no database first, whatever the session", () => {
    const notConfigured = { code: "not_configured", message: "" };
    expect(tasksView({ ...base, refusal: notConfigured })).toEqual({ kind: "not_configured" });
    expect(tasksView({ ...base, session: "signed_out", refusal: notConfigured })).toEqual({ kind: "not_configured" });
    expect(tasksView({ ...base, authConfigured: false, refusal: notConfigured })).toEqual({ kind: "not_configured" });
  });

  it("a signed-out answer is 'sign-in not configured' without an auth provider, 'sign in' with one", () => {
    const unauthenticated = { code: "unauthenticated", message: "Sign in, then try again." };
    expect(tasksView({ ...base, authConfigured: false, session: null, refusal: unauthenticated })).toEqual({
      kind: "sign_in_unavailable",
    });
    expect(tasksView({ ...base, session: "signed_out", refusal: unauthenticated })).toEqual({ kind: "signed_out" });
  });

  it("waits for the server's answer before saying anything (so no database still wins when signed out)", () => {
    expect(tasksView({ ...base, session: "signed_out" })).toEqual({ kind: "loading" });
    expect(tasksView(base)).toEqual({ kind: "loading" });
  });

  it("shows the board, but not one cached from before signing out", () => {
    expect(tasksView({ ...base, board })).toEqual({ kind: "board", board });
    expect(tasksView({ ...base, session: "signed_out", board })).toEqual({ kind: "signed_out" });
  });

  it("keeps a board on screen through a failed refresh, and shows other refusals with their sentence", () => {
    const busy = { code: "busy", message: "The service is busy right now. Try again in a moment." };
    expect(tasksView({ ...base, board, refusal: busy })).toEqual({ kind: "board", board });
    expect(tasksView({ ...base, refusal: busy })).toEqual({ kind: "error", message: busy.message });
  });
});
