// Builds the offline single-file app: dist-single/oncologie.html.
// 1. vite build (vite.app.config.ts) -> .build/app/index.html + one JS + one CSS file;
// 2. the vault (src/vault/vault.js) goes first, as a classic script in <head>;
// 3. the JS and CSS are inlined, so the file works from file:// with no other files.
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
execSync("npx vite build --config vite.app.config.ts --logLevel warn", { cwd: root, stdio: "inherit" });
const dir = path.join(root, ".build/app");
let html = fs.readFileSync(path.join(dir, "index.html"), "utf8");

const scriptClose = /<\/script/i;
const vault = fs.readFileSync(path.join(root, "src/vault/vault.js"), "utf8");
if (scriptClose.test(vault)) throw new Error("vault.js contains </script");
html = html.replace("<!--VAULT-->", () => `<script>${vault}</script>`);

// L3 (etapa 6): politica de conținut – fără rețea, fără scripturi sau stiluri din afară, fără eval.
// Aplicația e un singur fișier: scripturile și stilurile sunt în pagină, imaginile ca data:/blob:.
const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "connect-src 'none'",
  "frame-src 'self' about: blob: data:",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");
const CHARSET = /<meta charset="UTF-8" \/>/i;
if (!CHARSET.test(html)) throw new Error("index.html fără <meta charset>");
html = html.replace(CHARSET, (m) => `${m}\n    <meta http-equiv="Content-Security-Policy" content="${CSP}">`);

html = html.replace(/<script type="module" crossorigin src="\.\/([^"]+)"><\/script>/g, (_, f) => {
  const js = fs.readFileSync(path.join(dir, f), "utf8");
  if (scriptClose.test(js)) throw new Error(`${f} contains </script`);
  return `<script type="module">${js}</script>`;
});
html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/([^"]+)">/g, (_, f) => {
  const css = fs.readFileSync(path.join(dir, f), "utf8");
  if (/<\/style/i.test(css)) throw new Error(`${f} contains </style`);
  return `<style>${css}</style>`;
});
if (/(src|href)="\.\/assets\//.test(html)) throw new Error("an asset was not inlined");
fs.mkdirSync(path.join(root, "dist-single"), { recursive: true });
fs.writeFileSync(path.join(root, "dist-single/oncologie.html"), html);
console.log("dist-single/oncologie.html", (html.length / 1024).toFixed(0), "KB");
