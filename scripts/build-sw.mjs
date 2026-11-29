// Bundles sw/sw.ts into public/sw.js with esbuild.
// Runs automatically before `npm run dev` and `npm run build`.
import { build } from "esbuild";
import { execSync } from "node:child_process";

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
