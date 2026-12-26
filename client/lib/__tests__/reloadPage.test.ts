import { reloadPageAt } from "../reloadPage";

const globals = globalThis as unknown as Record<"history" | "location", unknown>;
const { history, location } = globals;
let calls: unknown[][];

beforeEach(() => {
  calls = [];
  globals.history = {
    state: { id: "entry" },
    replaceState: (...args: unknown[]) => calls.push(["replaceState", ...args]),
  };
  globals.location = { reload: () => calls.push(["reload"]) };
});

afterEach(() => {
  Object.assign(globals, { history, location });
});

it("puts the address back in the same history entry, then reloads", () => {
  reloadPageAt("/tasks?filter=open#today");

  expect(calls).toEqual([
    ["replaceState", { id: "entry" }, "", "/tasks?filter=open#today"],
    ["reload"],
  ]);
});

it("still reloads when the browser refuses the address", () => {
  (globals.history as { replaceState: unknown }).replaceState = () => {
    throw new Error("SecurityError");
  };

  reloadPageAt("//elsewhere.example/");

  expect(calls).toEqual([["reload"]]);
});
