import assert from "node:assert/strict";
import { test } from "node:test";
import { toCsv } from "./csv.ts";

test("quotes cells and escapes quotes", () => {
  assert.equal(toCsv(["a", "b"], [['say "hi"', 3], [null, "x,y"]]), '"a","b"\r\n"say ""hi""","3"\r\n"","x,y"\r\n');
});

test("defuses formula injection", () => {
  const out = toCsv(["v"], [["=HYPERLINK(\"http://x\")"], ["+1"], ["-2"], ["@SUM(A1)"], ["\tcmd"], ["plain"]]);
  assert.equal(out.split("\r\n").slice(1, 7).join("|"), `"'=HYPERLINK(""http://x"")"|"'+1"|"'-2"|"'@SUM(A1)"|"'\tcmd"|"plain"`);
});
