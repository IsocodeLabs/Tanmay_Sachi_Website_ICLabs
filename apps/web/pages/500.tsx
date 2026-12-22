/* eslint-disable @next/next/no-html-link-for-pages -- plain links: a full reload is wanted when a page has failed. */
import Head from "next/head";
import english from "@/messages/en.json";
import hindi from "@/messages/hi.json";

// What Next.js sends when a cached public page cannot be made and has no earlier version, e.g. on a new server while the
// database is down: app/[locale]/error.tsx is not used then. Plain and in both languages, like app/not-found.tsx.
export default function ServerErrorPage() {
  return (
    <main lang="en" style={{ fontFamily: "system-ui, sans-serif", padding: "48px 24px", color: "#16181A" }}>
      <Head>
        <title>{english.ServerError.title}</title>
      </Head>
      <h1>{english.ServerError.title}</h1>
      <p>{english.ServerError.lede}</p>
      <p>
        <a href="/en">{english.ServerError.homeLink}</a>
      </p>
      <h2 lang="hi">{hindi.ServerError.title}</h2>
      <p lang="hi">{hindi.ServerError.lede}</p>
      <p lang="hi">
        <a href="/hi">{hindi.ServerError.homeLink}</a>
      </p>
    </main>
  );
}
