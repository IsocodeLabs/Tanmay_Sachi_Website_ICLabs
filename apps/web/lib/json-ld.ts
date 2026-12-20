/*
 * Structured data (TDD §10.6) built only from published fields. Builders may
 * leave a field null or empty; jsonLdText drops it, so nothing blank and no
 * placeholder reaches a search engine. They take plain objects, so the tests
 * need no database.
 */

import { stateName } from "./forms/client.ts";

export const SITE_NAME = "Tanmaysaachi Mahila Empower Foundation";
const CONTEXT = "https://schema.org";

/** JSON for a <script> block: empty values dropped, and "<" escaped so no text can close the tag. */
export function jsonLdText(data: object): string {
  const blank = (v: unknown) => v === null || v === "" || (Array.isArray(v) && v.length === 0);
  return JSON.stringify(data, (_key, v: unknown) => (blank(v) ? undefined : v)).replace(/</g, "\\u003c");
}

type Organisation = { legal_name: string | null; registered_address: string | null; contacts: { role: string; email: string; phone: string }[] };

/** The Foundation. A contact's role, email and phone are published; the person's name is left out here. */
export function organisationLd(site: string, org: Organisation | null) {
  return {
    "@context": CONTEXT,
    "@type": "Organization",
    "@id": `${site}/#organization`,
    name: org?.legal_name || SITE_NAME,
    url: site,
    logo: `${site}/icon.png`,
    address: org?.registered_address,
    contactPoint: (org?.contacts ?? [])
      .filter((c) => c.role && (c.email || c.phone))
      .map((c) => ({ "@type": "ContactPoint", contactType: c.role, email: c.email, telephone: c.phone })),
  };
}

type Article = { slug: string; locale: string; title: string; summary: string | null; topic: string | null; published_at: string | null; updated_at: string | null };

/** Guides, research and notes are all articles. No author: the content has none recorded. */
export function articleLd(site: string, url: string, a: Article) {
  return {
    "@context": CONTEXT,
    "@type": "Article",
    headline: a.title,
    description: a.summary,
    articleSection: a.topic,
    inLanguage: a.locale,
    datePublished: a.published_at,
    dateModified: a.updated_at,
    mainEntityOfPage: url,
    publisher: { "@type": "Organization", "@id": `${site}/#organization`, name: SITE_NAME, url: site, logo: `${site}/icon.png` },
  };
}

type Scheme = { title: string; summary: string | null; category: string | null; state: string; source_url: string | null };

/** A government scheme. No provider is named: the record holds its source, not who runs it, and it is not the Foundation's service. */
export function schemeLd(url: string, s: Scheme) {
  return {
    "@context": CONTEXT,
    "@type": "GovernmentService",
    name: s.title,
    description: s.summary,
    serviceType: s.category,
    areaServed: s.state === "central" ? { "@type": "Country", name: "India" } : { "@type": "State", name: stateName(s.state) },
    url,
    // The scheme's official page.
    sameAs: s.source_url,
  };
}

/** Questions with an answer shown on the page; null when there is none, since an FAQ may not hold an unanswered question. */
export function faqLd(items: { question: string | null; answer: string }[]) {
  const answered = items.filter((i) => i.question && i.answer);
  if (!answered.length) return null;
  return {
    "@context": CONTEXT,
    "@type": "FAQPage",
    mainEntity: answered.map((i) => ({ "@type": "Question", name: i.question, acceptedAnswer: { "@type": "Answer", text: i.answer } })),
  };
}

/** The page's breadcrumb, home first; `trail` is [name, path] pairs. */
export function breadcrumbLd(site: string, locale: string, trail: [string, string][]) {
  return {
    "@context": CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: [["Home", ""], ...trail].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${site}/${locale}${path}` })),
  };
}
