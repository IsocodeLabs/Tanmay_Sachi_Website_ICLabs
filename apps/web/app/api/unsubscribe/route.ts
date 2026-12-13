import { listOf, unsubscribeFrom } from "@/lib/forms/newsletter";
import { publicDb } from "@/lib/supabase/public";

/*
 * RFC 8058 one-click unsubscribe: mail apps POST `List-Unsubscribe=One-Click`
 * to the List-Unsubscribe address. The token is in the query string; no login.
 */
export async function POST(request: Request) {
  const params = new URL(request.url).searchParams;
  const ok = await unsubscribeFrom(publicDb(), params.get("token") ?? "", listOf(params.get("list")));
  return new Response(null, { status: ok ? 200 : 404 });
}
