import assert from "node:assert/strict";
import { test } from "node:test";
import { serializeCookieHeader } from "@supabase/ssr";
import { endWithBrowser } from "./session-cookie.ts";

test("the staff sign-in ends with the browser, and signing out still removes it", () => {
  const cookie = (maxAge: number) => serializeCookieHeader("__session", "x", endWithBrowser({ path: "/", secure: true, maxAge }));
  assert.equal(cookie(400 * 24 * 60 * 60), "__session=x; Path=/; Secure");
  assert.match(cookie(0), /Max-Age=0/);
});
