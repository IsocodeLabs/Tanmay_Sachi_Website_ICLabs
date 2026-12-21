import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { ContentForm } from "@/components/admin/content-form";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { deleteTemplate, saveTemplate } from "./actions";
import { CHANNELS, KEYS, LANGUAGES, STATUSES, TEMPLATE_FIELDS } from "./fields";

export const metadata: Metadata = { title: "Message templates" };

const cell = { padding: "10px 8px 10px 0", borderBottom: "1px solid var(--rule)", verticalAlign: "top" } as const;
const label = (options: ReadonlyArray<readonly [string, string]>, value: string) => options.find(([v]) => v === value)?.[1] ?? value;

type Search = { edit?: string; saved?: string; deleted?: string; error?: string };

export default async function MessageTemplatesPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireStaff("administrator");
  const { edit, saved, deleted, error: problem } = await searchParams;
  const { data, error } = await (await adminDb())
    .from("message_templates")
    .select("id, key, channel, language, status, provider_ref, body")
    .order("channel")
    .order("key")
    .order("language");
  const editing = data?.find((t) => t.id === edit);
  return (
    <>
      <h1 className="h-xl">Message templates</h1>
      <p className="small" style={{ margin: "8px 0 20px" }}>
        The WhatsApp and SMS messages for scheme alerts. Meta and the DLT registry must approve each wording before it may be sent, so keep this list the same as theirs. A channel appears on the scheme pages once its sign-up message is approved here and the channel is configured.
      </p>
      {saved && <p className="small" role="status">Saved.</p>}
      {deleted && <p className="small" role="status">Deleted.</p>}
      {problem && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{problem}</p>}
      {error && <p className="small" role="alert">Could not load the messages.</p>}
      {data?.length === 0 && <p className="small">No messages yet.</p>}
      {data && data.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left" }}>
                <th scope="col" style={cell}>Message</th>
                <th scope="col" style={cell}>Channel</th>
                <th scope="col" style={cell}>Language</th>
                <th scope="col" style={cell}>Name or ID</th>
                <th scope="col" style={cell}>Status</th>
                <th scope="col" style={cell}><span className="sr-only">Delete</span></th>
              </tr>
            </thead>
            <tbody>
              {data.map((t) => (
                <tr key={t.id}>
                  <td style={cell}><Link href={`/admin/message-templates?edit=${t.id}#form`}>{label(KEYS, t.key)}</Link></td>
                  <td style={cell}>{label(CHANNELS, t.channel)}</td>
                  <td style={cell}>{label(LANGUAGES, t.language)}</td>
                  <td style={cell}>{t.provider_ref}</td>
                  <td style={cell}>{label(STATUSES, t.status)}</td>
                  <td style={cell}>
                    <ConfirmDelete action={deleteTemplate.bind(null, t.id)} item={`${label(KEYS, t.key)}, ${label(CHANNELS, t.channel)}, ${label(LANGUAGES, t.language)}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h2 id="form" className="h-sm" style={{ margin: "32px 0 16px" }}>
        {editing ? `Edit: ${label(KEYS, editing.key)}, ${label(CHANNELS, editing.channel)}, ${label(LANGUAGES, editing.language)}` : "Add a message"}
      </h2>
      {/* The key starts the form afresh when another message is chosen or one was added. */}
      <ContentForm
        key={editing?.id ?? `new-${data?.length}`}
        action={saveTemplate.bind(null, editing?.id ?? null)}
        initial={editing ? { ...editing } : { key: "confirm", channel: "whatsapp", language: "en", status: "draft" }}
        fields={TEMPLATE_FIELDS}
        translated={[]}
        submitLabel={editing ? "Save" : "Add message"}
      />
      {editing && <p className="small" style={{ marginTop: "16px" }}><Link href="/admin/message-templates">Add a new message instead</Link></p>}
    </>
  );
}
