// The trackers' ingest endpoint, /api/analytics/e. No logic here; see
// server/analytics/http.ts (and docs/server-guide.md, Analytics). GET is
// exported so the closed dashboard and report paths answer the package's 404.
import { getPreflightHeaders } from "@/server/api/shared/cors";
import { handleAnalyticsRequest } from "@/server/analytics/http";

export function OPTIONS(request: Request) {
  return new Response(null, { status: 200, headers: getPreflightHeaders(request) });
}

export function GET(request: Request) {
  return handleAnalyticsRequest(request);
}

export function POST(request: Request) {
  return handleAnalyticsRequest(request);
}
