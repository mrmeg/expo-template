/** The suites must exercise the package source, not a stale build. */
import { expect, test } from "bun:test";

test("@mrmeg/ops resolves to src through the @mrmeg/source condition", () => {
  for (const entry of ["", "/server", "/http", "/client", "/react-query", "/mcp", "/testing"]) {
    expect(import.meta.resolve(`@mrmeg/ops${entry}`)).toMatch(/\/packages\/ops\/src\/.*\.ts$/);
  }
});
