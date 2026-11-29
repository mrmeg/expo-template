/**
 * @jest-environment node
 *
 * `ops-snapshot`: what a snapshot records, the rule that a released
 * definition only changes by addition, and the CLI over an in-memory file
 * system (the bin itself runs in the consumer smoke, against the packed tarball).
 */
import * as z from "zod";

import { appConfig, defineOperation, type AnyOperation, type OperationDef } from "../src/index";
import { opsFor } from "../src/server/index";
import { runCli, type SnapshotIo } from "../src/snapshot/cli";
import { definitionsIn, diffSnapshots, formatDiff, parseSnapshot, serializeSnapshot, snapshotOf, zodVersion } from "../src/snapshot/index";
import * as registry from "./app/server/registry";

const base = {
  name: "tasks.get",
  title: "Get a task",
  kind: "read",
  openWorld: false,
  access: "user",
  surfaces: ["assistant"],
  description: "Look up one task.",
  input: z.object({ id: z.uuid(), expand: z.boolean().optional() }),
  output: z.object({
    id: z.uuid(),
    title: z.string().max(120),
    note: z.string().optional(),
    tags: z.array(z.object({ label: z.string() })),
    status: z.enum(["open", "done"]),
  }),
  errors: { task_not_found: "That task is gone. Refresh the list." },
} as const;

/** The base definition with some fields replaced. */
const variant = (change: Partial<Record<keyof OperationDef, unknown>>) => defineOperation({ ...base, ...change } as unknown as OperationDef);
const diffOf = (released: AnyOperation[], current: AnyOperation[]) => diffSnapshots(snapshotOf(released), snapshotOf(current));
const released = [defineOperation(base as unknown as OperationDef)];

describe("a snapshot", () => {
  test("records each definition's kind, access, surfaces, codes and input and output JSON Schema, skipping internal ones", () => {
    const snapshot = snapshotOf(definitionsIn([registry]));
    expect(Object.keys(snapshot.operations)).toEqual(["events.cancel", "events.checkout", "events.create", "events.get", "events.list", "events.update"]);
    expect(snapshot.operations["events.get"]).toEqual({
      kind: "read",
      access: "user",
      surfaces: [],
      errors: ["event_not_found"],
      input: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        properties: { id: expect.objectContaining({ type: "string", format: "uuid" }) },
        required: ["id"],
      },
      output: expect.objectContaining({ type: "object", additionalProperties: false, required: expect.arrayContaining(["id", "ownerId", "version"]) }),
    });
    expect(snapshot.operations["events.cancel"]).toMatchObject({ surfaces: ["assistant"], errors: ["already_cancelled", "event_not_found"] });
    // The input as a caller sends it: a defaulted field is optional.
    expect(snapshot.operations["events.list"]!.input).toMatchObject({ properties: { limit: { default: 20 } } });
    expect((snapshot.operations["events.list"]!.input as { required?: unknown }).required).toBeUndefined();
  });

  test("records the zod version that emitted its schemas", () => {
    const { major, minor, patch } = z.core.version;
    expect(zodVersion()).toBe(`${major}.${minor}.${patch}`);
    expect(zodVersion()).toMatch(/^4\.\d+\.\d+$/);
    const snapshot = snapshotOf(released);
    expect(Object.keys(snapshot)).toEqual(["version", "zod", "operations"]);
    expect(snapshot.zod).toBe(zodVersion());
  });

  test("is written the same whatever order the registry lists its definitions in", () => {
    const definitions = definitionsIn([registry]);
    const text = serializeSnapshot(snapshotOf(definitions));
    expect(serializeSnapshot(snapshotOf([...definitions].reverse()))).toBe(text);
    expect(text.endsWith("}\n")).toBe(true);
    expect(parseSnapshot(text)).toEqual(snapshotOf(definitions));
  });

  test("reads definitions from implementations, lists and a runtime, under any export name", () => {
    const { implement, createRuntime } = opsFor<null>();
    const one = defineOperation({ ...base, name: "tasks.one" } as unknown as OperationDef);
    const two = defineOperation({ ...base, name: "tasks.two" } as unknown as OperationDef);
    const runtime = createRuntime({ adapter: { transaction: async (_mode, fn) => fn({ db: null, query: async () => [] }) }, operations: [implement(two, async () => ({}) as never)] });
    const names = definitionsIn([{ one, default: [implement(one, async () => ({}) as never)], runtime, count: 3, label: "x" }]).map((d) => d.name);
    expect(names.sort()).toEqual(["app.config", "tasks.one", "tasks.two"]);
    expect(definitionsIn([{ appConfig }]).map((d) => d.name)).toEqual(["app.config"]);
  });

  test("refuses two different definitions under one name, and a schema JSON cannot hold", () => {
    const again = defineOperation(base as unknown as OperationDef);
    expect(() => definitionsIn([{ a: released[0], b: again }])).toThrow('two different definitions are named "tasks.get"');
    const dated = variant({ output: z.object({ at: z.date() }) });
    expect(() => snapshotOf([dated])).toThrow("tasks.get output cannot be written as JSON Schema");
  });

  test("a file that is not a snapshot is refused with what to do", () => {
    expect(() => parseSnapshot("{")).toThrow("the snapshot file is not JSON");
    expect(() => parseSnapshot('{"version":2,"operations":{}}')).toThrow("is not an ops-snapshot");
    expect(() => parseSnapshot('{"version":1,"operations":{}}')).toThrow("is not an ops-snapshot");
    expect(() => parseSnapshot('{"version":1,"zod":"4.6.7","operations":{"a.b":{"kind":"read"}}}')).toThrow('the snapshot entry for "a.b" is incomplete');
  });
});

describe("changes by addition pass", () => {
  test.each<[string, AnyOperation[], string[]]>([
    ["nothing changed", released, []],
    ["a new optional input field", [variant({ input: z.object({ id: z.uuid(), expand: z.boolean().optional(), page: z.number().optional() }) })], ["input.page: new optional input field"]],
    ["a new input field with a default", [variant({ input: z.object({ id: z.uuid(), expand: z.boolean().optional(), limit: z.number().default(20) }) })], ["input.limit: new optional input field"]],
    [
      "a new output field, at the top or nested",
      [variant({ output: base.output.extend({ dueAt: z.iso.datetime(), tags: z.array(z.object({ label: z.string(), color: z.string() })) }) })],
      ["output.tags[].color: new output field", "output.dueAt: new output field"],
    ],
    ["a new error code", [variant({ errors: { ...base.errors, task_locked: "Someone else is editing this task." } })], ['errors: new error code "task_locked"']],
    ["a new surface", [variant({ surfaces: ["assistant", "widget"] })], ['surfaces: new surface "widget"']],
    ["a reworded refusal sentence", [variant({ errors: { task_not_found: "That task was deleted." } })], []],
  ])("%s", (_label, current, additions) => {
    const diff = diffOf(released, current);
    expect(diff.broken).toEqual([]);
    expect(diff.extended.flatMap((operation) => operation.additions)).toEqual(additions);
  });

  test("a new operation", () => {
    const diff = diffOf(released, [...released, defineOperation({ ...base, name: "tasks.list" } as unknown as OperationDef)]);
    expect(diff).toEqual({ broken: [], extended: [], added: ["tasks.list"], zod: { released: zodVersion(), current: zodVersion() } });
  });
});

describe("any other change to a released definition fails", () => {
  test.each<[string, AnyOperation[], string[]]>([
    ["the kind", [variant({ kind: "update" })], ["kind: changed from read to update"]],
    ["the access", [variant({ access: { role: "admin" } })], ['access: changed from "user" to {"role":"admin"}']],
    ["a removed surface", [variant({ surfaces: [], description: undefined })], ['surfaces: surface "assistant" was removed']],
    ["a removed error code", [variant({ errors: {} })], ['errors: error code "task_not_found" was removed']],
    ["a new required input field", [variant({ input: base.input.extend({ listId: z.uuid() }) })], ["input.listId: new required input field (a new input field must be optional)"]],
    ["a removed input field", [variant({ input: z.object({ id: z.uuid() }) })], ["input.expand: removed"]],
    ["an input field made required", [variant({ input: z.object({ id: z.uuid(), expand: z.boolean() }) })], ["input.expand: was optional, now required"]],
    ["an input field made optional", [variant({ input: z.object({ id: z.uuid().optional(), expand: z.boolean().optional() }) })], ["input.id: was required, now optional"]],
    ["a removed output field", [variant({ output: base.output.omit({ note: true }) })], ["output.note: removed"]],
    ["an output field made optional", [variant({ output: base.output.extend({ title: z.string().max(120).optional() }) })], ["output.title: was required, now optional"]],
    ["a changed field type", [variant({ output: base.output.extend({ title: z.number() }) })], ['output.title (type): changed from "string" to "number"', 'output.title (maxLength): removed (was 120)']],
    ["a changed constraint", [variant({ output: base.output.extend({ title: z.string().max(80) }) })], ["output.title (maxLength): changed from 120 to 80"]],
    ["a new enum value", [variant({ output: base.output.extend({ status: z.enum(["open", "done", "archived"]) }) })], ['output.status (enum): changed from ["open","done"] to ["open","done","archived"]']],
    ["a nested output field removed", [variant({ output: base.output.extend({ tags: z.array(z.object({})) }) })], ["output.tags[].label: removed"]],
    ["a nested input field changed", [variant({ input: base.input.extend({ expand: z.object({ notes: z.boolean() }).optional() }) })], ['input.expand (type): changed from "boolean" to "object"', 'input.expand (properties): added {}'.replace("{}", '{"notes":{"type":"boolean"}}'), 'input.expand (required): added ["notes"]']],
  ])("%s", (_label, current, breaking) => {
    const diff = diffOf(released, current);
    expect(diff.broken.map((operation) => operation.name)).toEqual(["tasks.get"]);
    expect(diff.broken[0]!.breaking).toEqual(breaking);
  });

  test("an input that is not an object is compared as a whole schema, items and all", () => {
    const list = (items: z.ZodType) => [variant({ input: z.array(items) })];
    expect(diffOf(list(z.string()), list(z.string())).broken).toEqual([]);
    expect(diffOf(list(z.string()), list(z.number())).broken[0]!.breaking).toEqual(['input[] (type): changed from "string" to "number"']);
  });

  test("a removed operation, or one made internal", () => {
    expect(diffOf(released, []).broken).toEqual([{ name: "tasks.get", breaking: ["removed, or made internal: installed app versions still call it"], additions: [] }]);
    const internal = variant({ internal: true, surfaces: [], description: undefined, kind: "create" });
    expect(diffOf(released, [internal]).broken.map((operation) => operation.name)).toEqual(["tasks.get"]);
  });

  test("the report lists every change and says the fix is a new operation name", () => {
    const diff = diffOf(released, [variant({ kind: "update", errors: {} })]);
    expect(formatDiff(diff, "core/operations.snapshot.json")).toBe(
      [
        "ops-snapshot: 1 released operation definition in core/operations.snapshot.json changed in a way installed callers cannot absorb:",
        "",
        "  tasks.get",
        "    kind: changed from read to update",
        '    errors: error code "task_not_found" was removed',
        "",
        "A released definition may only gain a new optional input field, a new output field, a new error code or a new surface:",
        "app versions already installed call it as it was. The fix is a new operation name: define the changed",
        "operation as a new one (for example tasks.getV2), keep the released one working until no installed version",
        "calls it, and run `ops-snapshot write` when the new one is released.",
      ].join("\n"),
    );
  });

  test("written with another zod version: still a failure, and the report leads with the upgrade", () => {
    const diff = diffSnapshots(snapshotOf(released, "4.0.5"), snapshotOf([variant({ errors: {} })], "4.6.7"));
    expect(diff.zod).toEqual({ released: "4.0.5", current: "4.6.7" });
    const report = formatDiff(diff, "core/operations.snapshot.json").split("\n");
    expect(report.slice(0, 5)).toEqual([
      "ops-snapshot: core/operations.snapshot.json was written with zod 4.0.5, and this check ran with zod 4.6.7. The schemas were",
      "emitted by a different zod version, so the differences below may come from the upgrade rather than from the",
      "definitions. Review them: if the definitions did not change, rewrite the snapshot with `ops-snapshot write`.",
      "",
      "ops-snapshot: 1 released operation definition in core/operations.snapshot.json changed in a way installed callers cannot absorb:",
    ]);
    expect(report).toContain('    errors: error code "task_not_found" was removed');
    // The same versions: no such lead.
    const same = formatDiff(diffSnapshots(snapshotOf(released, "4.6.7"), snapshotOf([variant({ errors: {} })], "4.6.7")), "x.json");
    expect(same).not.toContain("different zod version");
    expect(same.startsWith("ops-snapshot: 1 released operation definition in x.json")).toBe(true);
  });

  test("another zod version with no breaking change passes as usual", () => {
    const report = formatDiff(diffSnapshots(snapshotOf(released, "4.0.5"), snapshotOf(released, "4.6.7")), "x.json");
    expect(report).toBe("ops-snapshot: no released operation definition in x.json changed except by addition.");
  });
});

describe("the CLI", () => {
  function memoryIo(modules: Record<string, Record<string, unknown>>) {
    const files = new Map<string, string>();
    const out: string[] = [];
    const err: string[] = [];
    const io: SnapshotIo = {
      resolve: (path) => (path.startsWith("/") ? path : `/app/${path}`),
      readFile: async (path) => {
        const text = files.get(path);
        if (text === undefined) throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
        return text;
      },
      writeFile: async (path, text) => {
        files.set(path, text);
      },
      load: async (path) => {
        const module = modules[path];
        if (!module) throw new Error(`Cannot find module '${path}'`);
        return module;
      },
      out: (text) => out.push(text),
      err: (text) => err.push(text),
    };
    return { io, files, out, err };
  }

  test("write, then check: passes unchanged, fails a breaking change with exit 1", async () => {
    const modules: Record<string, Record<string, unknown>> = { "/app/core/index.ts": { getTask: released[0] } };
    const { io, files, out, err } = memoryIo(modules);
    expect(await runCli(["write", "--registry", "core/index.ts", "--out", "core/operations.snapshot.json"], io)).toBe(0);
    expect(out.pop()).toBe("ops-snapshot: wrote 1 operation definition to core/operations.snapshot.json");
    expect(files.get("/app/core/operations.snapshot.json")).toBe(serializeSnapshot(snapshotOf(released)));

    const check = ["check", "--registry", "core/index.ts", "--snapshot", "core/operations.snapshot.json"];
    expect(await runCli(check, io)).toBe(0);
    expect(out.pop()).toBe("ops-snapshot: no released operation definition in core/operations.snapshot.json changed except by addition.");

    modules["/app/core/index.ts"] = { getTask: variant({ errors: { ...base.errors, task_locked: "Locked." } }), listTasks: defineOperation({ ...base, name: "tasks.list" } as unknown as OperationDef) };
    expect(await runCli(check, io)).toBe(0);
    expect(out.pop()).toBe(
      [
        "ops-snapshot: no released operation definition in core/operations.snapshot.json changed except by addition.",
        "",
        "Changed by addition (allowed):",
        '  tasks.get: errors: new error code "task_locked"',
        "",
        "New operations, not in the snapshot yet: tasks.list. Run `ops-snapshot write` when they are released.",
      ].join("\n"),
    );

    modules["/app/core/index.ts"] = { getTask: variant({ input: base.input.extend({ listId: z.uuid() }) }) };
    expect(await runCli(check, io)).toBe(1);
    expect(err.pop()).toContain("input.listId: new required input field (a new input field must be optional)");
  });

  test("check against a snapshot from another zod version exits 1 and says so first", async () => {
    const modules: Record<string, Record<string, unknown>> = { "/app/core/index.ts": { getTask: released[0] } };
    const { io, files, err } = memoryIo(modules);
    expect(await runCli(["write", "--registry", "core/index.ts", "--out", "snap.json"], io)).toBe(0);
    const written = JSON.parse(files.get("/app/snap.json")!) as { zod: string };
    expect(written.zod).toBe(zodVersion());
    files.set("/app/snap.json", JSON.stringify({ ...written, zod: "4.0.0" }));
    modules["/app/core/index.ts"] = { getTask: variant({ output: base.output.omit({ note: true }) }) };
    expect(await runCli(["check", "--registry", "core/index.ts", "--snapshot", "snap.json"], io)).toBe(1);
    expect(err[0]!.startsWith(`ops-snapshot: snap.json was written with zod 4.0.0, and this check ran with zod ${zodVersion()}.`)).toBe(true);
    expect(err[0]).toContain("output.note: removed");
  });

  test("takes more than one registry module", async () => {
    const other = defineOperation({ ...base, name: "notes.get" } as unknown as OperationDef);
    const { io, files } = memoryIo({ "/app/a.ts": { a: released[0] }, "/app/b.ts": { b: other } });
    expect(await runCli(["write", "--registry", "a.ts", "--registry", "b.ts", "--out", "/snap.json"], io)).toBe(0);
    expect(Object.keys(parseSnapshot(files.get("/snap.json")!).operations)).toEqual(["notes.get", "tasks.get"]);
  });

  test.each<[string, string[], string]>([
    ["no command", [], "ops-snapshot: name a command"],
    ["an unknown command", ["diff"], 'ops-snapshot: unknown command "diff"'],
    ["a missing flag", ["write", "--registry", "core/index.ts"], "ops-snapshot write: --registry and --out are both required"],
    ["the other command's flag", ["check", "--registry", "core/index.ts", "--out", "x.json"], 'ops-snapshot: unexpected argument "--out"'],
    ["a module that does not load", ["write", "--registry", "nope.ts", "--out", "x.json"], "ops-snapshot: could not read the registry: Cannot find module '/app/nope.ts'"],
    ["a module with no definitions", ["write", "--registry", "empty.ts", "--out", "x.json"], "ops-snapshot: empty.ts exports no operation definitions."],
    ["no snapshot to check", ["check", "--registry", "core/index.ts", "--snapshot", "x.json"], "ops-snapshot: there is no snapshot at x.json."],
  ])("%s is exit 2 with what to do", async (_label, argv, message) => {
    const { io, err } = memoryIo({ "/app/core/index.ts": { getTask: released[0] }, "/app/empty.ts": { nothing: 1 } });
    expect(await runCli(argv, io)).toBe(2);
    expect(err[0]).toContain(message);
  });

  test("--help prints the usage", async () => {
    const { io, out } = memoryIo({});
    expect(await runCli(["--help"], io)).toBe(0);
    expect(out[0]).toContain("Usage: ops-snapshot write --registry <module>");
  });
});
