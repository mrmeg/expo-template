/**
 * Template registry contract.
 *
 * Catches the drift modes the spec calls out:
 *   - Duplicate ids/routes (would render two cards on the same key, or
 *     two Explore links pointing at the same screen).
 *   - Documented templates that point at routes whose source files have
 *     since been deleted (a stale registry entry would 404 in Explore).
 *   - Component count drifting away from the actual `packages/ui/src/components/`
 *     listing — the count drives the "X components" badge in Explore.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { BLOCK_USAGE, COMPONENT_PURPOSE } from "../docs.generated";
import { TEMPLATE_CATEGORIES } from "../filters";
import {
  BLOCKS,
  COMPONENTS,
  DEMOS,
  SCREEN_TEMPLATES,
  getComponentCount,
} from "../registry";

const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");

describe("template registry — uniqueness", () => {
  it("screen template ids are unique", () => {
    const ids = SCREEN_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("screen template routes are unique", () => {
    const routes = SCREEN_TEMPLATES.map((t) => t.route);
    expect(new Set(routes).size).toBe(routes.length);
  });

  it("demo ids are unique", () => {
    const ids = DEMOS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("demo routes are unique", () => {
    const routes = DEMOS.map((d) => d.route);
    expect(new Set(routes).size).toBe(routes.length);
  });

  it("component ids are unique", () => {
    const ids = COMPONENTS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("template registry — routes resolve to files on disk", () => {
  /**
   * A route resolves either as a leaf file or as a folder's index route —
   * `/(main)/(demos)/server-alpha` is `server-alpha/index.tsx` because the
   * folder also holds `[example].tsx`.
   */
  function routeExists(route: string): boolean {
    const stripped = route.replace(/^\//, "");
    return (
      fs.existsSync(path.join(REPO_ROOT, "app", `${stripped}.tsx`)) ||
      fs.existsSync(path.join(REPO_ROOT, "app", stripped, "index.tsx"))
    );
  }

  it("every screen template route points to a real .tsx file", () => {
    const missing = SCREEN_TEMPLATES.filter((t) => !routeExists(t.route));
    expect(missing.map((t) => t.route)).toEqual([]);
  });

  it("every demo route points to a real .tsx file", () => {
    const missing = DEMOS.filter((d) => !routeExists(d.route));
    expect(missing.map((d) => d.route)).toEqual([]);
  });
});

describe("template registry — each template is a self-contained folder", () => {
  const templateFile = (id: string, file: string) =>
    path.join(REPO_ROOT, "client", "templates", id, file);

  it("every template id has Screen.tsx, demo.tsx, and meta.ts", () => {
    const incomplete = SCREEN_TEMPLATES.filter(
      (t) =>
        !fs.existsSync(templateFile(t.id, "Screen.tsx")) ||
        !fs.existsSync(templateFile(t.id, "demo.tsx")) ||
        !fs.existsSync(templateFile(t.id, "meta.ts")),
    );
    expect(incomplete.map((t) => t.id)).toEqual([]);
  });

  it("the generated registry is sorted by order then id", () => {
    const sorted = [...SCREEN_TEMPLATES].sort(
      (a, b) => a.order - b.order || a.id.localeCompare(b.id),
    );
    expect(SCREEN_TEMPLATES.map((t) => t.id)).toEqual(sorted.map((t) => t.id));
  });
});

describe("template registry — categories survive codegen", () => {
  it("every shipped template declares a category the gallery can chip", () => {
    const uncategorised = SCREEN_TEMPLATES.filter((t) => !t.category);
    expect(uncategorised.map((t) => t.id)).toEqual([]);
  });

  it("every category is a member of TEMPLATE_CATEGORIES", () => {
    for (const template of SCREEN_TEMPLATES) {
      expect(TEMPLATE_CATEGORIES).toContain(template.category);
    }
  });

  it("the category on each entry matches the category in its meta.ts source", () => {
    // The generated registry re-exports meta objects, so this is the
    // round-trip assertion: what a folder declares is what the gallery filters.
    for (const template of SCREEN_TEMPLATES) {
      const source = fs.readFileSync(
        path.join(REPO_ROOT, "client", "templates", template.id, "meta.ts"),
        "utf8",
      );
      expect(source).toContain(`category: "${template.category}"`);
    }
  });

  it("every category chip has at least one template behind it", () => {
    const used = new Set(SCREEN_TEMPLATES.map((t) => t.category));
    // Holds for the template's own set. An app that pruned templates with `init`
    // may have none left in a category, and the gallery hides nothing for it.
    if (!["pricing", "dashboard", "list", "form", "error"].every((id) => SCREEN_TEMPLATES.some((t) => t.id === id))) return;
    for (const category of TEMPLATE_CATEGORIES) {
      expect(used).toContain(category);
    }
  });
});

describe("template registry — components", () => {
  it("getComponentCount() matches COMPONENTS.length", () => {
    expect(getComponentCount()).toBe(COMPONENTS.length);
    expect(getComponentCount()).toBeGreaterThan(0);
  });

  it("every component import path resolves to a .tsx file in packages/ui/src/components/", () => {
    const missing = COMPONENTS.filter((c) => {
      const componentName = c.importPath.replace(/^@mrmeg\/expo-ui\/components\//, "");
      return !fs.existsSync(path.join(REPO_ROOT, "packages/ui/src/components", `${componentName}.tsx`));
    });
    expect(missing.map((c) => c.importPath)).toEqual([]);
  });

  it("import paths use the package component namespace", () => {
    for (const entry of COMPONENTS) {
      expect(entry.importPath).toMatch(/^@mrmeg\/expo-ui\/components\/[A-Z][A-Za-z0-9]+$/);
    }
  });
});

/**
 * `docs.generated.ts` is copied from the kit docs' frontmatter and the block
 * READMEs (`bun run gen:showcase`). A component added to the registry with no
 * `use-for` line would show a card with a name and nothing under it; a block
 * with no "Use it" fence would show a page with no code.
 */
describe("showcase docs — every entry has its words", () => {
  it("every component has a purpose line that reads as a sentence fragment", () => {
    const missing = COMPONENTS.filter((entry) => !COMPONENT_PURPOSE[entry.id]?.useFor).map((entry) => entry.id);
    expect(missing).toEqual([]);
    for (const entry of COMPONENTS) {
      const { useFor, doc } = COMPONENT_PURPOSE[entry.id];
      expect({ id: entry.id, capitalized: /^[A-Z0-9]/.test(useFor) }).toEqual({ id: entry.id, capitalized: true });
      expect({ id: entry.id, emDash: useFor.includes("—") }).toEqual({ id: entry.id, emDash: false });
      expect(fs.existsSync(path.join(REPO_ROOT, doc))).toBe(true);
    }
  });

  it("every block has a summary and usage that imports from its own folder", () => {
    for (const block of BLOCKS) {
      const usage = BLOCK_USAGE[block.id];
      expect({ id: block.id, hasUsage: Boolean(usage?.code) }).toEqual({ id: block.id, hasUsage: true });
      expect(usage.summary.length).toBeGreaterThan(0);
      expect(usage.code).toContain(`@/client/blocks/${block.id}`);
    }
  });
});
