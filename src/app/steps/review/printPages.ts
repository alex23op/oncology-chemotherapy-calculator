// Fișa tipărită, împărțită pe pagini A4 (B-04, auditul din 30.12.2026): paginile următoare încep cu datele pacientului,
// iar fiecare pagină se termină cu pacientul și „pagina 2 din 3”, numărate separat pentru fiecare fișă (ziua 1, 8, 15).
// Browserul nu știe să numere paginile pe fișă, așa că împărțirea se face aici, pe o copie a fișei, chiar înainte de
// tipărire. Dacă totuși o pagină nu încape (alte margini în fereastra de tipărire), datele se repetă și pe pagina în plus.
import { pageIdentity, type SheetView } from "@/core/sheetView";

/** A4 minus marginile de 12 mm (@page), minus 2 mm rezervă pentru rotunjirile imprimantei */
const PAGE_PX = ((297 - 24 - 2) * 96) / 25.4;

const el = (tag: string, className = "", text = "") => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};

/** Rândurile care stau împreună: un PEV întreg, sau un medicament cu observația lui. */
function rowGroups(table: HTMLTableElement): HTMLElement[][] {
  const bodies = [...table.tBodies];
  if (bodies.some((b) => b.classList.contains("ms-pev"))) return bodies.map((b) => [b]);
  const out: HTMLElement[][] = [];
  for (const tr of bodies.flatMap((b) => [...b.rows])) {
    if (tr.classList.contains("ms-drug-note") && out.length) out[out.length - 1].push(tr);
    else out.push([tr]);
  }
  return out;
}

/** Construiește paginile în `root`, lângă fișele de pe ecran (care nu se mai tipăresc). Întoarce funcția de curățare. */
export function buildPrintPages(root: HTMLElement, views: SheetView[]): () => void {
  const sheets = [...root.children].filter((c): c is HTMLElement => c.classList.contains("ms"));
  const host = el("div", "ms-pages");
  host.setAttribute("aria-hidden", "true");
  root.append(host);
  const cleanup = () => {
    host.remove();
    root.classList.remove("ms-paged");
  };
  try {
    sheets.forEach((sheet, i) => {
      const id = pageIdentity(views[i]);
      const numbers: HTMLElement[] = [];
      let page: HTMLElement;
      let body: HTMLElement;
      const newPage = () => {
        page = el("div", "ms ms-pp");
        const table = el("table", "ms-run");
        if (numbers.length) {
          const head = el("td", "ms-run-head");
          head.append(el("strong", "", id.who), ` · ${id.what}`);
          table.append(el("thead"));
          table.lastElementChild!.append(el("tr"));
          table.lastElementChild!.firstElementChild!.append(head);
        }
        const foot = el("td", "ms-run-foot", `${id.who} · Ziua ${views[i].day} · `);
        const nr = el("strong", "", "pagina 1 din 1");
        foot.append(nr);
        numbers.push(nr);
        const tfoot = el("tfoot");
        tfoot.append(el("tr"));
        tfoot.firstElementChild!.append(foot);
        body = el("td", "ms-run-body");
        const tbody = el("tbody");
        tbody.append(el("tr"));
        tbody.firstElementChild!.append(body);
        table.append(tfoot, tbody);
        page.append(table);
        host.append(page);
      };
      const full = () => page.getBoundingClientRect().height > PAGE_PX;
      newPage();
      for (const part of [...sheet.children] as HTMLElement[]) {
        const table = part.querySelector<HTMLTableElement>(":scope > .ms-table");
        if (!table) {
          const copy = part.cloneNode(true) as HTMLElement;
          body!.append(copy);
          if (full() && body!.children.length > 1) {
            copy.remove();
            newPage();
            body!.append(copy);
          }
          continue;
        }
        let section: HTMLElement | null = null;
        let target: HTMLElement;
        let placed = 0; // câte grupuri sunt deja puse, pe toate paginile
        const open = () => {
          section = part.cloneNode(false) as HTMLElement;
          const title = part.querySelector("h2")!.cloneNode(true) as HTMLElement;
          if (placed) title.append(" (continuare)");
          target = table.cloneNode(false) as HTMLElement;
          target.append(table.tHead!.cloneNode(true));
          section.append(title, target);
          body!.append(section);
        };
        const add = (rows: HTMLElement[]) => {
          const nodes = rows.map((r) => r.cloneNode(true) as HTMLElement);
          if (nodes[0].tagName === "TBODY") target!.append(...nodes);
          else {
            if (!target!.querySelector(":scope > tbody")) target!.append(el("tbody"));
            target!.querySelector(":scope > tbody")!.append(...nodes);
          }
          return nodes;
        };
        let onPage = 0; // câte grupuri are tabelul pe pagina curentă
        for (const rows of rowGroups(table)) {
          if (!section) open();
          const nodes = add(rows);
          if (full() && (onPage || body!.children.length > 1)) {
            nodes.forEach((n) => n.remove());
            // titlul nu rămâne singur la sfârșitul paginii
            if (!onPage) section!.remove();
            newPage();
            open();
            add(rows);
            onPage = 0;
          }
          onPage++;
          placed++;
        }
      }
      numbers.forEach((n, k) => (n.textContent = `pagina ${k + 1} din ${numbers.length}`));
    });
    root.classList.add("ms-paged");
  } catch (e) {
    cleanup();
    throw e;
  }
  return cleanup;
}
