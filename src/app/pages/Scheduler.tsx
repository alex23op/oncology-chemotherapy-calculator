import { useMemo } from "react";
import Header from "../components/Header";
import { buildCatalog } from "@/core/catalog";
import { CANCER_TYPES } from "@/core/data";
import css from "@/legacy/scheduler/scheduler.css?raw";
import html from "@/legacy/scheduler/scheduler.html?raw";
import js from "@/legacy/scheduler/scheduler.js?raw";

const escScript = (t: string) => t.replace(/<\/script/gi, "<\\/script");
const jsonForScript = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

// The scheduler page, unchanged from the current app (stage 3 rewrites it). It runs in an
// iframe and reads the decrypted data through the parent's vault.
export function schedulerDocument(): string {
  return `<!DOCTYPE html><html lang="ro"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Programator oncologie</title><script>(function(){try{var V=parent.__ocVault;window.__ocVault=V;Object.defineProperty(window,"localStorage",{configurable:true,get:function(){return V.storage}});["mousemove","keydown","click","scroll","touchstart","wheel"].forEach(function(e){window.addEventListener(e,function(){V.touch()},{passive:true,capture:true})})}catch(e){}})()</script><style>${css}</style></head>
<body class="emb">
${html}
<script>window.__CAT__=${jsonForScript(buildCatalog(CANCER_TYPES))};</script>
<script>${escScript(js)}</script>
</body></html>`;
}

export default function Scheduler() {
  const doc = useMemo(schedulerDocument, []);
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <iframe title="Programări" srcDoc={doc} className="flex-1 w-full border-0" style={{ minHeight: "calc(100vh - 88px)" }} />
    </div>
  );
}
