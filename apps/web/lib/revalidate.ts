import { createHash, timingSafeEqual } from "node:crypto";

/* Checks for POST /api/revalidate, which lets the background worker refresh public pages. */

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Constant-time comparison; always false while no secret is configured. */
export const secretMatches = (given: string | null, expected: string | undefined) =>
  Boolean(given && expected) && timingSafeEqual(digest(given ?? ""), digest(expected ?? ""));

/** Only a public page: /en or /hi, then plain path segments. */
export const isPublicPath = (path: unknown): path is string =>
  typeof path === "string" && path.length <= 300 && /^\/(en|hi)(\/[A-Za-z0-9_-]+)*$/.test(path);
