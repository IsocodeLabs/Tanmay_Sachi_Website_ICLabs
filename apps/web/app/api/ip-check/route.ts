// Temporary, dev only: shows the caller their own forwarding headers, to fix clientIp() in lib/forms/guard.ts.
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  if (!request.headers.get("x-forwarded-host")?.startsWith("dev.") && !request.headers.get("host")?.startsWith("dev.")) return new Response(null, { status: 404 });
  return Response.json([...request.headers].filter(([k]) => /forward|client|-ip$|^via$|^host$/.test(k)), { headers: { "cache-control": "no-store" } });
}
