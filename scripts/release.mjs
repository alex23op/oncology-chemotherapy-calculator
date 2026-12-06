// Pachetul pentru utilizator (etapa 6): release/Onco-Cal/ cu oncologie.html, lansatorul și
// CITESTE-MA.txt, plus release/Onco-Cal.zip. Rulează după `npm run build`.
//   node scripts/release.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = path.join(root, "dist-single/oncologie.html");
if (!fs.existsSync(app)) throw new Error("Lipsește dist-single/oncologie.html: rulează întâi npm run build.");
const out = path.join(root, "release/Onco-Cal");
fs.rmSync(path.join(root, "release"), { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(app, path.join(out, "oncologie.html"));
// lansatorul: exact cel folosit până acum (același profil de browser, deci aceleași date)
fs.copyFileSync(path.join(root, "distrib/Porneste Onco-Cal.bat"), path.join(out, "Porneste Onco-Cal.bat"));
// CITESTE-MA: UTF-8 cu BOM și rânduri Windows, ca să se citească bine în Notepad
const txt = fs.readFileSync(path.join(root, "distrib/CITESTE-MA.txt"), "utf8").replace(/\r?\n/g, "\r\n");
fs.writeFileSync(path.join(out, "CITESTE-MA.txt"), "﻿" + txt);
const zip = new JSZip();
for (const f of fs.readdirSync(out)) zip.file(`Onco-Cal/${f}`, fs.readFileSync(path.join(out, f)));
fs.writeFileSync(path.join(root, "release/Onco-Cal.zip"), await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
const sha = crypto.createHash("sha256").update(fs.readFileSync(app)).digest("hex");
console.log(`release/Onco-Cal.zip gata; oncologie.html sha256 ${sha}`);
