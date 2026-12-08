import assert from "node:assert/strict";
import { test } from "node:test";
import { fromCsv, toCsv } from "./csv.ts";

test("quotes cells and escapes quotes", () => {
  assert.equal(toCsv(["a", "b"], [['say "hi"', 3], [null, "x,y"]]), '"a","b"\r\n"say ""hi""","3"\r\n"","x,y"\r\n');
});

test("defuses formula injection", () => {
  const out = toCsv(["v"], [["=HYPERLINK(\"http://x\")"], ["+1"], ["-2"], ["@SUM(A1)"], ["\tcmd"], ["plain"]]);
  assert.equal(out.split("\r\n").slice(1, 7).join("|"), `"'=HYPERLINK(""http://x"")"|"'+1"|"'-2"|"'@SUM(A1)"|"'\tcmd"|"plain"`);
});

test("fromCsv reads quoted CSV and pasted spreadsheet cells", () => {
  assert.deepEqual(fromCsv('slug,title,summary\r\na-b,"Say ""hi"", ok","two\nlines"\r\n\r\nc,,x\r\n'), [
    { slug: "a-b", title: 'Say "hi", ok', summary: "two\nlines" },
    { slug: "c", summary: "x" },
  ]);
  assert.deepEqual(fromCsv("Slug\tTitle\nx\tY, z\n"), [{ slug: "x", title: "Y, z" }]);
});
