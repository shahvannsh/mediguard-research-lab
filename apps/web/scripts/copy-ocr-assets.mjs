// Copies the small in-browser reader (engine, worker, English model) next to the app, so nothing loads from a third party.
import { cpSync, mkdirSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const pkg = (name) => dirname(require.resolve(`${name}/package.json`));
const out = fileURLToPath(new URL("../public/tesseract/", import.meta.url));
mkdirSync(join(out, "lang"), { recursive: true });
const js = join(pkg("tesseract.js"), "dist"), core = pkg("tesseract.js-core"), data = join(pkg("@tesseract.js-data/eng"), "4.0.0_best_int");
cpSync(join(js, "worker.min.js"), join(out, "worker.min.js"));
for (const f of ["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"]) cpSync(join(core, f), join(out, f));
cpSync(join(data, "eng.traineddata.gz"), join(out, "lang", "eng.traineddata.gz"));
console.log("reader files copied to", out, existsSync(join(out, "worker.min.js")) ? "(ok)" : "(missing!)");
