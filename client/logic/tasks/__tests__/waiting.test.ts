import type { TasksBoard } from "../board";
import { withWaitingWrites } from "../waiting";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const AT = "2026-12-31T10:00:00.000Z";

const task = (id: string, title: string, doneAt: string | null = null, version = 1) => ({ id, title, doneAt, canEdit: true, version });
const board: TasksBoard = { open: { count: 1, tasks: [task(A, "Water the plants")] }, done: { count: 0, tasks: [] } };
const create = { name: "tasks.create", input: { id: B, title: " Call mum " }, createdAt: AT };
const complete = (id: string) => ({ name: "tasks.complete", input: { id }, createdAt: AT });
const reopen = (id: string) => ({ name: "tasks.reopen", input: { id }, createdAt: AT });

describe("withWaitingWrites", () => {
  it("returns the server's board itself when nothing waits", () => {
    expect(withWaitingWrites(board, []).board).toBe(board);
  });

  it("adds a task that only this device has, and lets it be completed there", () => {
    const { board: next, waiting } = withWaitingWrites(board, [create, complete(B)]);
    expect(next.open).toEqual(board.open);
    expect(next.done).toEqual({ count: 1, tasks: [task(B, "Call mum", AT, 2)] });
    expect([...waiting]).toEqual([B]);
  });

  it("raises the version per change, as the server will, so the next queued change expects the right one", () => {
    const { board: next } = withWaitingWrites(board, [complete(A), reopen(A), complete(A)]);
    expect(next.done.tasks).toEqual([task(A, "Water the plants", AT, 4)]);
  });

  it("changes nothing on a board that has the writes already: the answer was lost, or the refetch came first", () => {
    const saved: TasksBoard = { open: { count: 1, tasks: [task(B, "Call mum")] }, done: { count: 1, tasks: [task(A, "Water the plants", AT, 2)] } };
    const { board: next, waiting } = withWaitingWrites(saved, [create, complete(A)]);
    expect(next).toEqual(saved);
    expect([...waiting]).toEqual([B, A]);
  });

  it("ignores a change to a task that is gone, and an operation it does not know", () => {
    const { board: next, waiting } = withWaitingWrites(board, [complete(B), { name: "tasks.other", input: { id: A }, createdAt: AT }]);
    expect(next).toBe(board);
    expect(waiting.size).toBe(0);
  });
});
