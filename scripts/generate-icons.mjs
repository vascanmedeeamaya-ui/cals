// Generates the app icons. Run with: npm run icons
// Outputs PNGs to public/icons/ plus app/icon.png and app/apple-icon.png
// (Next.js turns those two into the favicon and the iPhone Home Screen icon).
//
// Design: a rose ensō (Zen brush circle) on cool gray, signed with a small
// vermilion カロリ seal. The brush stroke comes from lib/enso.ts, the same code
// the app uses, so the icon and the in-app logo match exactly.
import { build } from "esbuild";
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";

async function loadEnso() {
  const out = await build({ entryPoints: ["lib/enso.ts"], bundle: true, write: false, format: "esm", platform: "node" });
  const code = Buffer.from(out.outputFiles[0].text).toString("base64");
  return import(`data:text/javascript;base64,${code}`);
}

const { ensoPath } = await loadEnso();

const BG_TOP = "#3a373e";
const BG_BOTTOM = "#211f24";
const ROSE_LIGHT = "#ecc3bc";
const ROSE_DARK = "#c98f88";
const SHU = "#c26b58";

/**
 * @param {{ seal: boolean, scale: number }} opts
 *   seal:  include the vermilion seal (left off for the maskable icon, which gets cropped)
 *   scale: size of the ensō relative to the canvas
 */
function iconSvg({ seal, scale }) {
  const S = 512;
  const ensoSize = Math.round(S * scale);
  const offset = (S - ensoSize) / 2;
  const enso = ensoPath({ size: ensoSize, width: ensoSize * 0.13, seed: 3 });
  const streaks = enso.streaks
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${BG_BOTTOM}" stroke-opacity="0.6" stroke-width="${(ensoSize * 0.006).toFixed(2)}" stroke-linecap="round"/>`,
    )
    .join("");

  // Seal: a vermilion rectangle with カロリ stacked vertically, in the lower right.
  const sw = 62;
  const sh = 150;
  const sx = 352;
  const sy = 318;
  const sealSvg = seal
    ? `<g transform="rotate(3 ${sx + sw / 2} ${sy + sh / 2})">
        <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="6" fill="${SHU}"/>
        <rect x="${sx + 5}" y="${sy + 5}" width="${sw - 10}" height="${sh - 10}" rx="3" fill="none" stroke="${BG_BOTTOM}" stroke-opacity="0.35" stroke-width="2.5"/>
        <g fill="${BG_BOTTOM}" font-family="IPAGothic, 'Hiragino Mincho ProN', sans-serif" font-size="36" font-weight="700" text-anchor="middle">
          <text x="${sx + sw / 2}" y="${sy + 46}">カ</text>
          <text x="${sx + sw / 2}" y="${sy + 88}">ロ</text>
          <text x="${sx + sw / 2}" y="${sy + 130}">リ</text>
        </g>
      </g>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${BG_TOP}"/>
      <stop offset="1" stop-color="${BG_BOTTOM}"/>
    </linearGradient>
    <linearGradient id="ink" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${ROSE_LIGHT}"/>
      <stop offset="1" stop-color="${ROSE_DARK}"/>
    </linearGradient>
  </defs>
  <rect width="${S}" height="${S}" fill="url(#bg)"/>
  <g transform="translate(${offset} ${offset})">
    <path d="${enso.d}" fill="url(#ink)"/>
    ${streaks}
  </g>
  ${sealSvg}
</svg>`;
}

async function png(svg, size, out) {
  await sharp(Buffer.from(svg), { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toFile(out);
  console.log(`✓ ${out}`);
}

const main = iconSvg({ seal: true, scale: 0.74 });
// Maskable icons get cropped to a circle/squircle: keep everything in the inner 80%, no seal.
const maskable = iconSvg({ seal: false, scale: 0.66 });

await mkdir("public/icons", { recursive: true });
await writeFile("public/icons/icon.svg", main);
await png(main, 192, "public/icons/icon-192.png");
await png(main, 512, "public/icons/icon-512.png");
await png(maskable, 512, "public/icons/icon-maskable-512.png");
await png(main, 180, "app/apple-icon.png");
await png(main, 64, "app/icon.png");
