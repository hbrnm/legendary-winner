// Copies the checked-in Cămara identity package into the public paths consumed by the app.
// This keeps the original package intact while making runtime URLs explicit and stable.
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const packageRoot = join(root, "camara-icoane-si-logo");
const publicRoot = join(root, "public");

function copy(from, to) {
  const source = join(packageRoot, from);
  if (!existsSync(source)) throw new Error(`Lipsește assetul Cămara: ${source}`);
  const destination = join(publicRoot, to);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(source, destination);
}

copy("camara-monogram.svg", "brand/camara-monogram.svg");
copy("camara-monogram.svg", "icons/camara.svg");
copy("horizontal-logos/logo-orizontal-light-1200w.png", "brand/logo-orizontal-light-1200w.png");
copy("horizontal-logos/logo-orizontal-dark-1200w.png", "brand/logo-orizontal-dark-1200w.png");
copy("pwa-icons/icon-light-192x192.png", "icons/icon-192.png");
copy("pwa-icons/icon-light-512x512.png", "icons/icon-512.png");
copy("pwa-icons/icon-dark-192x192.png", "icons/icon-dark-192.png");
copy("pwa-icons/icon-dark-512x512.png", "icons/icon-dark-512.png");
copy("pwa-icons/icon-light-maskable-192x192.png", "icons/icon-maskable-192.png");
copy("pwa-icons/icon-light-maskable-512x512.png", "icons/icon-maskable-512.png");
copy("pwa-icons/icon-dark-maskable-192x192.png", "icons/icon-dark-maskable-192.png");
copy("pwa-icons/icon-dark-maskable-512x512.png", "icons/icon-dark-maskable-512.png");
copy("pwa-icons/apple-touch-icon-light.png", "icons/apple-touch-icon-light.png");
copy("pwa-icons/apple-touch-icon-dark.png", "icons/apple-touch-icon-dark.png");
// Fallback for clients that request the conventional name directly.
copy("pwa-icons/apple-touch-icon-light.png", "icons/apple-touch-icon.png");
copy("pwa-icons/favicon.ico", "icons/favicon.ico");

// Fixed-color vector variants let app theme overrides work for the header image too.
const monogram = (stroke, fill, accent) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M88 34A38 38 0 1 0 88 94" stroke="${stroke}" stroke-width="8"/><rect x="50" y="44" width="32" height="40" rx="8" fill="${fill}" fill-opacity="0.22" stroke="${stroke}" stroke-width="6.5"/><path d="M55 44V39H77V44" stroke="${stroke}" stroke-width="6.5"/><rect x="51" y="30" width="30" height="8" rx="3.5" fill="${accent}" stroke="${stroke}" stroke-width="5.5"/></g></svg>`;
for (const [name, svg] of [
  ["camara-monogram-light.svg", monogram("#6750A4", "#D0BCFF", "#E9C46A")],
  ["camara-monogram-dark.svg", monogram("#D0BCFF", "#6750A4", "#E9C46A")],
]) {
  const destination = join(publicRoot, "brand", name);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, svg);
}

// The current uploaded package does not include illustrations. Copy them when the
// design assets are added later, without making the existing package a build blocker.
const illustrationsRoot = join(packageRoot, "illustrations");
if (existsSync(illustrationsRoot)) {
  function copyTree(directory) {
    for (const name of readdirSync(directory)) {
      const source = join(directory, name);
      if (statSync(source).isDirectory()) copyTree(source);
      else {
        const destination = join(publicRoot, "illustrations", relative(illustrationsRoot, source));
        mkdirSync(dirname(destination), { recursive: true });
        copyFileSync(source, destination);
      }
    }
  }
  copyTree(illustrationsRoot);
}

console.log("Identitatea Cămara a fost copiată în public/.");
