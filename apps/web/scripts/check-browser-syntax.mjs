// Runs after every build. A phone browser refuses a whole script file over one piece of syntax it does not know, and
// Next.js converts only our own code, not libraries (transpilePackages in next.config.ts). ES2019 is the newest every
// browser on the list in COMPATIBILITY.md reads, except lookbehind in regular expressions (Safari 16.4).
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import acorn from "next/dist/compiled/acorn/acorn.js";

const dir = process.argv[2] ?? fileURLToPath(new URL("../.next/static", import.meta.url));
const files = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".js"));
const failed = [];
for (const file of files) {
  try {
    acorn.parse(readFileSync(join(dir, file), "utf8"), {
      ecmaVersion: 2019,
      onToken: (t) => {
        if (t.type.label === "regexp" && /\(\?<[=!]/.test(t.value.pattern)) throw new Error(`lookbehind at ${t.start}`);
      },
    });
  } catch (error) {
    failed.push(`${file}: ${error.message}`);
  }
}
console.log(`Browser syntax: ${files.length - failed.length} of ${files.length} scripts can be read by the oldest supported browsers.`);
if (failed.length || !files.length) {
  console.error(failed.join("\n"));
  process.exitCode = 1;
}
