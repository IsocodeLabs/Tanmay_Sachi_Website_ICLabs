import { toCsv } from "@/lib/csv";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

// CSV of both subscriber lists with full addresses (the screen masks them). Administrators only; RLS also requires it.
export async function GET() {
  await requireStaff("administrator");
  const db = await adminDb();
  const [news, alerts] = await Promise.all([
    db.from("newsletter_subscribers").select("email, locale, confirmed_at, unsubscribed_at, created_at").order("created_at", { ascending: false }),
    db.from("alert_subscriptions").select("channel, address, states, categories, double_opt_in_confirmed, unsubscribed_at, created_at").order("created_at", { ascending: false }),
  ]);
  if (news.error || alerts.error) return new Response("Could not export subscribers.", { status: 500 });
  const csv = toCsv(
    ["List", "Address", "Language or channel", "States", "Categories", "Confirmed", "Unsubscribed", "Since"],
    [
      ...news.data.map((n) => ["Newsletter", n.email, n.locale, "", "", n.confirmed_at ? "Yes" : "No", n.unsubscribed_at, n.created_at]),
      ...alerts.data.map((a) => ["Scheme alerts", a.address, a.channel, (a.states ?? []).join("; "), (a.categories ?? []).join("; "), a.double_opt_in_confirmed ? "Yes" : "No", a.unsubscribed_at, a.created_at]),
    ],
  );
  // The byte-order mark makes Excel read UTF-8.
  return new Response(`﻿${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="subscribers-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
