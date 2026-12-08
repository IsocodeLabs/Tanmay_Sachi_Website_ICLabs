import { unsubscribeNewsletter } from "@/lib/forms/newsletter";
import { publicDb } from "@/lib/supabase/public";

/*
 * RFC 8058 one-click unsubscribe: mail apps POST `List-Unsubscribe=One-Click`
 * to the List-Unsubscribe address. The token is in the query string; no login.
 */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const ok = await unsubscribeNewsletter(publicDb(), token);
  return new Response(null, { status: ok ? 200 : 404 });
}
