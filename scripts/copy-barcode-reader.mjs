// Copies the barcode reader (a WebAssembly file from zxing-wasm) into public/barcode/<version>/
// so phones load it from this site instead of the library's default outside CDN.
// Runs automatically before `npm run dev` and `npm run build` (see package.json), including in Docker.
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Resolve zxing-wasm from barcode-detector's own location, so we always copy the version it uses.
const fromDetector = createRequire(fileURLToPath(import.meta.resolve("barcode-detector/ponyfill")));
const wasm = fromDetector.resolve("zxing-wasm/reader/zxing_reader.wasm");
const pkgDir = path.resolve(path.dirname(wasm), "../..");
const { version } = JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8"));

const outDir = path.join(root, "public", "barcode");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(path.join(outDir, version), { recursive: true });
copyFileSync(wasm, path.join(outDir, version, "zxing_reader.wasm"));
console.log(`Barcode reader ${version} copied to public/barcode/${version}/`);
