// Prepares generated files in public/ before `npm run dev` and `npm run build`:
//   • bundles sw/sw.ts into public/sw.js (the offline service worker)
//   • copies the barcode scanner's WebAssembly engine to public/zxing/, so scanning
//     works offline and never depends on an outside CDN
import { build } from "esbuild";
import { execSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";

function buildId() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 12);
  try {
    return execSync("git rev-parse --short=12 HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return String(Date.now());
  }
}

const id = buildId();

await build({
  entryPoints: ["sw/sw.ts"],
  outfile: "public/sw.js",
  bundle: true,
  format: "iife",
  target: ["safari16"],
  minify: true,
  sourcemap: false,
  legalComments: "none",
  define: {
    // Serwist's default rules only cache in production mode. The worker is only
    // registered in production builds (see ServiceWorkerRegister), so this is safe.
    "process.env.NODE_ENV": '"production"',
    __KARORI_BUILD_ID__: JSON.stringify(id),
  },
  logLevel: "warning",
});

console.log(`✓ Service worker built (public/sw.js, build ${id})`);

mkdirSync("public/zxing", { recursive: true });
copyFileSync("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm", "public/zxing/zxing_reader.wasm");
console.log("✓ Barcode engine copied (public/zxing/zxing_reader.wasm)");
