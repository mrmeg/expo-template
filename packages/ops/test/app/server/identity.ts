/**
 * A stand-in token verifier for the fixture app. A real app verifies a JWT here,
 * before any transaction opens. Token forms: `<subject>` signs in from the
 * app; `<surface>:<subject>` (widget, siri, assistant) from another surface,
 * as an OAuth grant scoped to that surface would.
 */
import type { Caller } from "@mrmeg/ops/server";
import type { Surface } from "@mrmeg/ops";

import type { AppIdentity } from "./ops";

const SURFACES = new Set<Surface>(["app", "assistant", "siri", "widget"]);

function token(request: Request): string | null {
  const header = request.headers.get("authorization");
  return header?.startsWith("Bearer ") ? header.slice(7).trim() || null : null;
}

function parse(request: Request): { surface: Surface; subject: string } | null {
  const value = token(request);
  if (!value) return null;
  const [first, second] = value.split(":");
  if (second && SURFACES.has(first as Surface)) return { surface: first as Surface, subject: second };
  return { surface: "app", subject: value };
}

export async function resolveIdentity(request: Request): Promise<AppIdentity | null> {
  const parsed = parse(request);
  return parsed ? { subject: parsed.subject } : null;
}

export function resolveCaller(request: Request): Caller {
  return { surface: parse(request)?.surface ?? "app" };
}
