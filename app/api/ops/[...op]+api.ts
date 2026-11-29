// Every operation, one route: /api/ops/<name> and the journal routes. No logic
// here; see server/ops/http.ts (and docs/server-guide.md, Operations).
import { getPreflightHeaders } from "@/server/api/shared/cors";
import { handleOpsRequest } from "@/server/ops/http";

export function OPTIONS(request: Request) {
  return new Response(null, { status: 200, headers: getPreflightHeaders(request) });
}

export function GET(request: Request) {
  return handleOpsRequest(request);
}

export function POST(request: Request) {
  return handleOpsRequest(request);
}
