/**
 * @jest-environment node
 *
 * The suites must exercise the package source, not a stale build: Jest's
 * resolver enables the repo-only `@mrmeg/source` export condition.
 */

test("@mrmeg/ops resolves to src through the @mrmeg/source condition", () => {
  for (const entry of ["", "/server", "/http", "/client", "/react-query", "/mcp", "/testing"]) {
    expect(require.resolve(`@mrmeg/ops${entry}`)).toMatch(/\/packages\/ops\/src\/.*\.ts$/);
  }
});
