"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/primitives";
import { useAnswerFocus } from "@/components/ui/use-answer-focus";
import type { FormState } from "./content-form";

type Props = {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  page: { path: string; locale: "en" | "hi"; address: string; defaultTitle: string; defaultDescription: string };
  initial: Record<"title" | "description" | "canonical" | "og_media_id" | "noindex", string>;
  images: { id: string; alt: string; url: string }[];
};

// The database's limits (migration 0006).
const TITLE_MAX = 70;
const DESCRIPTION_MAX = 170;

/** One page's search title, description, main version, share image and noindex, with a preview that follows the typing. */
export function SeoForm({ action, page, initial, images }: Props) {
  const [state, run, pending] = useActionState(action, { status: "idle" });
  const ref = useAnswerFocus(state);
  const wrong = (name: string, hint: string) => {
    const invalid = state.status === "error" && state.field === name;
    return { "aria-invalid": invalid || undefined, "aria-describedby": invalid ? `${hint} form-error` : hint };
  };
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [imageId, setImageId] = useState(images.some((i) => i.id === initial.og_media_id) ? initial.og_media_id : "");
  const [noindex, setNoindex] = useState(initial.noindex === "on");
  const image = images.find((i) => i.id === imageId);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => run(data));
  }

  return (
    <form ref={ref} action={run} onSubmit={submit} className="adm-form">
      <input type="hidden" name="path" value={page.path} />
      <input type="hidden" name="locale" value={page.locale} />
      <div className="field">
        <label htmlFor="title">Title</label>
        <input id="title" name="title" lang={page.locale} value={title} maxLength={TITLE_MAX} placeholder={page.defaultTitle} {...wrong("title", "title-hint")} onChange={(e) => setTitle(e.target.value)} />
        <div className="hint" id="title-hint">
          {title.length} of {TITLE_MAX} characters. Search engines usually cut a title at about 60. Leave empty for the default.
        </div>
      </div>
      <div className="field">
        <label htmlFor="description">Description</label>
        <textarea id="description" name="description" lang={page.locale} rows={3} value={description} maxLength={DESCRIPTION_MAX} placeholder={page.defaultDescription} {...wrong("description", "description-hint")} onChange={(e) => setDescription(e.target.value)} />
        <div className="hint" id="description-hint">
          {description.length} of {DESCRIPTION_MAX} characters. Leave empty for the default.
        </div>
      </div>
      <div className="field">
        <label htmlFor="og_media_id">Share image</label>
        <select id="og_media_id" name="og_media_id" value={imageId} {...wrong("og_media_id", "image-hint")} onChange={(e) => setImageId(e.target.value)}>
          <option value="">Default</option>
          {images.map((i) => (
            <option key={i.id} value={i.id}>{i.alt}</option>
          ))}
        </select>
        <div className="hint" id="image-hint">
          Shown when the link is shared. Only images published in this language, with consent on file, are listed.
          {initial.og_media_id && !images.some((i) => i.id === initial.og_media_id) && " The image chosen before is no longer published, so the default is used."}
        </div>
        {image && (
          // eslint-disable-next-line @next/next/no-img-element -- a published, pre-sized file
          <img src={image.url} alt={image.alt} style={{ width: "240px", maxWidth: "100%", aspectRatio: "1200 / 630", objectFit: "cover", marginTop: "8px" }} />
        )}
      </div>
      <div className="field">
        <label htmlFor="canonical">Main version of this page (canonical)</label>
        <input id="canonical" name="canonical" defaultValue={initial.canonical} {...wrong("canonical", "canonical-hint")} />
        <div className="hint" id="canonical-hint">
          Only when this page repeats another page of this site: that page&apos;s address, such as /{page.locale}/schemes. This page then leaves the sitemap. Leave empty otherwise.
        </div>
      </div>
      <div className="field">
        <label style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <input type="checkbox" name="noindex" checked={noindex} onChange={(e) => setNoindex(e.target.checked)} style={{ width: "auto" }} />
          Hide this page from search engines
        </label>
      </div>

      <section aria-labelledby="preview" style={{ border: "1px solid var(--rule)", padding: "16px 20px", margin: "8px 0 24px", maxWidth: "640px" }}>
        <h2 id="preview" className="h-sm">Search result preview</h2>
        {noindex ? (
          <p className="small" style={{ marginTop: "8px" }}>This page will not appear in search results.</p>
        ) : (
          <div style={{ marginTop: "8px" }} lang={page.locale}>
            <p className="small" style={{ overflowWrap: "anywhere" }}>{page.address}</p>
            <p style={{ fontSize: "20px", color: "var(--focus)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title.trim() || page.defaultTitle}</p>
            <p className="small" style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden" }}>{description.trim() || page.defaultDescription}</p>
          </div>
        )}
        <p className="small" style={{ marginTop: "12px" }}>A search engine may show different words.</p>
      </section>

      {state.status === "error" && (
        <p className="small" role="alert" id="form-error" style={{ marginBottom: "16px", color: "var(--coral-ink)" }}>
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending}>Save</Button>
    </form>
  );
}
