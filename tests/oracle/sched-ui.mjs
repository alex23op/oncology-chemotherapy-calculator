// Drives the scheduler's own form (inside its iframe) to create an appointment, as a user would.
export async function addAppt(page, f, o) {
  await f.click("#add");
  await f.fill("#cod", o.cod);
  await f.selectOption("#tip", { label: o.tip });
  await f.fill("#dur", String(o.dur ?? 120));
  await f.fill("#da", o.da);
  await f.fill("#ti", o.ti ?? "08:00");
  if (o.tip === "Cură") {
    if (o.tr) await f.selectOption("#tr", { label: o.tr });
    if (o.loc) await f.selectOption("#lc", String(o.loc));
    if (o.iv) await f.fill("#iv", String(o.iv));
    if (o.prot) await f.fill("#pr", o.prot);
    if (o.cn) await f.fill("#cn", String(o.cn));
    if (o.fin) await f.check("#fin");
  }
  if (o.tip === "Imagistică" && o.rv !== undefined) await f.selectOption("#rv", String(o.rv));
  if (o.st) await f.selectOption("#st", o.st);
  if (o.mo) await f.fill("#mo", o.mo);
  if (o.nt) await f.fill("#nt", o.nt);
  for (const [k, g] of Object.entries(o.tox || {})) await f.selectOption(`#toxg select[data-tox="${k}"]`, String(g));
  if (o.cln) await f.fill("#cln", o.cln);
  await f.click("#sv");
  await page.waitForTimeout(500);
}

// Appointments created through the UI in every fixture version (in addition to the injected set).
export const UI_APPTS = [
  { cod: "Marinescu Dana", tip: "Cură", dur: 180, da: "2026-11-13", ti: "08:30", tr: "Chimioterapie", loc: 1, iv: 21, prot: "FOLFOX6", cn: 1, st: "efectuat", tox: { nausea: 1, neuropathy: 2 }, cln: "toleranță bună" },
  { cod: "Marinescu Dana", tip: "Cură", dur: 180, da: "2026-12-04", ti: "08:30", tr: "Chimioterapie", loc: 2, iv: 21, prot: "FOLFOX6", cn: 2, nt: "verifică neuropatia" },
  { cod: "Marinescu Dana", tip: "Imagistică", dur: 30, da: "2026-10-20", ti: "11:00", rv: 8, st: "efectuat" },
  { cod: "Radu Cristian", tip: "Consultație", dur: 30, da: "2026-12-07", ti: "10:00" },
  { cod: "Radu Cristian", tip: "Cură", dur: 240, da: "2026-12-02", ti: "09:00", tr: "Imunoterapie", loc: 1, iv: 21, prot: "Pembrolizumab", cn: 4, st: "amanat", mo: "febră" },
];
