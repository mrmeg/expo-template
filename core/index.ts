/**
 * Every operation definition the app serves, by domain: the registry
 * `bun run ops:snapshot` and `ops:snapshot:check` read
 * (`core/operations.snapshot.json`). `bun run generate operation` adds a
 * domain's line here.
 */
export * from "./notifications/operations";
export * from "./tasks/operations";
