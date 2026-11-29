// Generates the app icons from one SVG design. Run with: npm run icons
// Outputs PNGs to public/icons/ plus app/icon.png and app/apple-icon.png
// (Next.js turns those two into the favicon and the iPhone Home Screen icon).
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";

const TAU = Math.PI * 2;

/** Two concentric progress rings on a soft black background. */
function iconSvg() {
  const outerR = 152;
  const innerR = 92;
  const outerC = TAU * outerR;
  const innerC = TAU * innerR;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1f1f22"/>
      <stop offset="1" stop-color="#050506"/>
    </linearGradient>
    <linearGradient id="green" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6cf59a"/>
      <stop offset="1" stop-color="#1fbf55"/>
    </linearGradient>
    <linearGradient id="pink" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff7a95"/>
      <stop offset="1" stop-color="#ff2d55"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <circle cx="256" cy="256" r="${outerR}" fill="none" stroke="#30d158" stroke-opacity="0.16" stroke-width="54"/>
  <circle cx="256" cy="256" r="${outerR}" fill="none" stroke="url(#green)" stroke-width="54" stroke-linecap="round"
    stroke-dasharray="${(outerC * 0.76).toFixed(1)} ${outerC.toFixed(1)}" transform="rotate(-90 256 256)"/>
  <circle cx="256" cy="256" r="${innerR}" fill="none" stroke="#ff375f" stroke-opacity="0.16" stroke-width="46"/>
  <circle cx="256" cy="256" r="${innerR}" fill="none" stroke="url(#pink)" stroke-width="46" stroke-linecap="round"
    stroke-dasharray="${(innerC * 0.58).toFixed(1)} ${innerC.toFixed(1)}" transform="rotate(-90 256 256)"/>
</svg>`;
}

const svg = Buffer.from(iconSvg());

async function png(size, out) {
  await sharp(svg, { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toFile(out);
  console.log(`✓ ${out}`);
}

await mkdir("public/icons", { recursive: true });
await writeFile("public/icons/icon.svg", svg);
await png(192, "public/icons/icon-192.png");
await png(512, "public/icons/icon-512.png");
// The rings sit inside the maskable "safe zone" (inner 80%), so the same art works.
await png(512, "public/icons/icon-maskable-512.png");
await png(180, "app/apple-icon.png");
await png(64, "app/icon.png");
