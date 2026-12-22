import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:1";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test";
const { publicDb } = await import("./public.ts");

test("a silent database fails one read at its limit and the next at once; writes are sent once, without a limit", async () => {
  const sent: RequestInit[] = [];
  let answer: (init: RequestInit) => Promise<Response> = async () => Response.json([]);
  mock.method(globalThis, "fetch", (_url: unknown, init: RequestInit) => (sent.push(init), answer(init)));
  const realTimeout = AbortSignal.timeout;
  const limits: number[] = [];
  mock.method(AbortSignal, "timeout", (ms: number) => (limits.push(ms), realTimeout.call(AbortSignal, 20)));
  const read = () => publicDb()!.from("pages_public").select("*");

  // A connection that was closed meanwhile: tried once more, straight away.
  answer = async () => {
    answer = async () => Response.json([{ key: "a" }]);
    throw new TypeError("fetch failed");
  };
  assert.deepEqual((await read()).data, [{ key: "a" }]);
  assert.equal(sent.length, 2);

  // A write that fails is not repeated.
  answer = async () => { throw new TypeError("fetch failed"); };
  assert.ok((await publicDb()!.from("leads").insert({})).error);
  assert.equal(sent.length, 3);
  assert.equal(sent[2]?.signal, undefined);

  // No answer at all.
  answer = (init) => new Promise((_, reject) => {
    if (init.signal!.aborted) reject(init.signal!.reason);
    init.signal!.addEventListener("abort", () => reject(init.signal!.reason));
  });
  // Node does not stay awake for a time limit alone.
  const awake = setTimeout(() => {}, 5_000);
  assert.ok((await read()).error);
  clearTimeout(awake);
  assert.deepEqual(limits, [5_000, 5_000]);
  const before = sent.length;
  assert.ok((await read()).error);
  assert.equal(sent.length, before);

  // Writes and a caller with its own limit are still sent.
  answer = async () => Response.json([]);
  assert.equal((await publicDb()!.from("leads").insert({})).error, null);
  assert.equal((await read().abortSignal(new AbortController().signal)).error, null);
  mock.restoreAll();
});
