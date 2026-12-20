import assert from "node:assert/strict";
import { test } from "node:test";
import { articleLd, breadcrumbLd, faqLd, jsonLdText, organisationLd, schemeLd } from "./json-ld.ts";

const out = (data: object) => JSON.parse(jsonLdText(data));

test("text cannot close the script tag", () => {
  const text = jsonLdText({ name: "</script><script>alert(1)</script>" });
  assert.equal(text.includes("<"), false);
  assert.equal(JSON.parse(text).name, "</script><script>alert(1)</script>");
});

test("an unpublished organisation record gives only the name, address and logo of the site", () => {
  assert.deepEqual(out(organisationLd("https://x.org", null)), {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": "https://x.org/#organization",
    name: "Tanmaysaachi Mahila Empower Foundation",
    url: "https://x.org",
    logo: "https://x.org/icon.png",
  });
});

test("a contact shows its role and details, never the person's name, and an empty one is dropped", () => {
  const contacts = [
    { role: "Partnerships", name: "A Person", email: "p@example.invalid", phone: "" },
    { role: "Press", name: "B Person", email: "", phone: "" },
  ];
  const org = organisationLd("https://x.org", { legal_name: null, registered_address: null, contacts });
  assert.deepEqual(out(org).contactPoint, [{ "@type": "ContactPoint", contactType: "Partnerships", email: "p@example.invalid" }]);
});

test("missing article and scheme fields are left out", () => {
  const article = out(articleLd("https://x.org", "https://x.org/en/knowledge/a", { slug: "a", locale: "en", title: "A", summary: null, topic: null, published_at: "2026-08-14", updated_at: null }));
  assert.equal(article.datePublished, "2026-08-14");
  for (const key of ["description", "articleSection", "dateModified", "author"]) assert.equal(key in article, false, key);
  const scheme = out(schemeLd("https://x.org/en/schemes/s", { title: "S", summary: null, category: null, state: "central", source_url: null }));
  assert.equal(schemeLd("u", { title: "S", summary: null, category: null, state: "IN-HR", source_url: null }).areaServed.name, "Haryana");
  assert.deepEqual(scheme, { "@context": "https://schema.org", "@type": "GovernmentService", name: "S", areaServed: { "@type": "Country", name: "India" }, url: "https://x.org/en/schemes/s" });
});

test("an FAQ holds answered questions only, and is nothing without one", () => {
  assert.equal(faqLd([{ question: "Q?", answer: "" }]), null);
  assert.equal(faqLd([{ question: "Q?", answer: "" }, { question: "R?", answer: "1 scheme" }])?.mainEntity.length, 1);
});

test("a breadcrumb starts at the language's home page", () => {
  const items = breadcrumbLd("https://x.org", "en", [["Projects", "/projects"]]).itemListElement;
  assert.deepEqual(items.map((i) => [i.position, i.name, i.item]), [[1, "Home", "https://x.org/en"], [2, "Projects", "https://x.org/en/projects"]]);
});
