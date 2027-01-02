import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { build } from "esbuild";
import type { Plugin } from "vite";

// Programatorul rulează într-un iframe (srcdoc) ca script clasic: modulele lui din src/scheduler
// (și cele comune din src/core) se compilează cu esbuild într-un singur script IIFE, importat de
// aplicație ca text („virtual:scheduler-js”).
function schedulerScript(): Plugin {
  const id = "virtual:scheduler-js";
  return {
    name: "scheduler-script",
    resolveId: (s) => (s === id ? "\0" + id : null),
    async load(s) {
      if (s !== "\0" + id) return null;
      const r = await build({
        entryPoints: [path.resolve(__dirname, "src/scheduler/main.ts")],
        bundle: true,
        format: "iife",
        target: "es2019",
        write: false,
        charset: "utf8",
        alias: { "@": path.resolve(__dirname, "src") },
        metafile: true,
      });
      for (const f of Object.keys(r.metafile.inputs)) this.addWatchFile(path.resolve(__dirname, f));
      return `export default ${JSON.stringify(r.outputFiles[0].text)};`;
    },
  };
}

// Build of the new single-file app (stage 2+). scripts/build-single.mjs runs this and inlines
// the output into one offline HTML file.
export default defineConfig({
  root: path.resolve(__dirname, "src/app"),
  base: "./",
  plugins: [react(), schedulerScript()],
  // datele rămân obiecte JavaScript, ca în Vite 5: testele (ui-golden) găsesc schemele în fișierul construit
  json: { stringify: false },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  build: {
    outDir: path.resolve(__dirname, ".build/app"),
    emptyOutDir: true,
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
