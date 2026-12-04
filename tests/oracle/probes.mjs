// UI probes: what the app actually SHOWS after loading data (not just what is stored).
// They use the scheduler's DOM ids and the calculator's visible labels; the rewrite keeps both.

export const PROBE_DAYS = ["2026-12-04", "2026-12-07", "2026-12-10", "2026-11-06", "2026-11-13", "2026-12-24"];

export async function schedulerFrame(page) {
  for (let i = 0; i < 80; i++) {
    for (const f of page.frames()) if (f !== page.mainFrame() && (await f.$("#ex").catch(() => null))) return f;
    await page.waitForTimeout(250);
  }
  throw new Error("scheduler frame not found");
}

export async function toScheduler(page) {
  // A saved form older than 5 minutes makes the app offer to restore it (modal over everything).
  await page.waitForTimeout(300);
  if (await page.getByText("Reia datele").isVisible().catch(() => false)) {
    await page.getByText("Reia datele").click();
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => { location.hash = "#/programari"; });
  const f = await schedulerFrame(page);
  await page.waitForTimeout(1200);
  return f;
}

const vis = async (f, sel) => {
  const l = f.locator(sel);
  if (!(await l.count())) return null;
  return (await l.isVisible()) ? (await l.innerText()).trim() : "";
};

export async function schedulerProbe(page, f) {
  await f.evaluate(() => { window.print = () => {}; });
  const r = { alerts: await vis(f, "#al"), alerts2: await vis(f, "#al2"), days: {} };
  await f.click("#vd");
  for (const d of PROBE_DAYS) {
    await f.fill("#gd", d);
    await f.dispatchEvent("#gd", "change");
    await page.waitForTimeout(150);
    const day = { title: (await f.innerText("#dt")).trim(), schedule: (await f.innerText("#sc")).trim(), cards: [] };
    const ids = await f.evaluate(() => [...document.querySelectorAll("#sc .ev")].map((e) => e.dataset.i));
    for (const id of ids) {
      const ev = f.locator(`#sc .ev[data-i="${id}"]`);
      if (!(await ev.count())) { day.cards.push("(missing after re-render: " + id + ")"); continue; }
      await ev.click();
      await page.waitForTimeout(80);
      day.cards.push((await f.innerText("#ls")).trim());
    }
    await f.click("#prf");
    await page.waitForTimeout(100);
    day.pharmacy = (await f.innerText("#prt").catch(() => "")).trim();
    r.days[d] = day;
  }
  r.month = (await f.innerText("#gr")).trim();
  await f.click("#vw");
  await f.fill("#gd", "2026-12-07");
  await f.dispatchEvent("#gd", "change");
  await page.waitForTimeout(200);
  r.week = (await f.innerText("#sc")).trim();
  await f.click("#vd");
  await f.fill("#gd", "2026-12-04");
  await f.dispatchEvent("#gd", "change");
  for (const q of ["popescu", "marinescu", "1960515400012"]) {
    await f.fill("#q", q);
    await f.dispatchEvent("#q", "input");
    await page.waitForTimeout(150);
    r["search:" + q] = (await f.innerText("#qr")).trim();
  }
  await f.fill("#q", "");
  await f.dispatchEvent("#q", "input");
  await f.evaluate(() => { const d = document.getElementById("cumd"); if (d) d.open = true; });
  await page.waitForTimeout(200);
  r.cumulativeSettings = (await f.innerText("#cuml").catch(() => "")).trim();
  await f.evaluate(() => { const d = document.getElementById("bkd"); if (d) d.open = true; });
  await page.waitForTimeout(800);
  r.sheetsCount = (await f.innerText("#shs").catch(() => "")).trim();
  r.backupStatus = (await f.innerText("#bst").catch(() => "")).trim();
  r.history = (await f.innerText("#hl").catch(() => "")).trim().split("\n").slice(0, 40).join("\n");
  r.beds = await f.inputValue("#cap");
  r.calcUrl = await f.inputValue("#cu");
  r.fileStatus = (await f.innerText("#fst").catch(() => "")).trim();
  r.xss = await f.evaluate(() => [window.__xss, window.__xss2, window.__xss3, window.__xss4].filter((x) => x !== undefined).length);
  return r;
}

export async function calculatorProbe(page) {
  await page.evaluate(() => { location.hash = "#/"; });
  await page.waitForTimeout(800);
  const r = { resumePrompt: await page.getByText("Reia datele").isVisible().catch(() => false) };
  const box = page.getByPlaceholder("Caută pacient salvat după nume sau CNP");
  if (await box.count()) {
    for (const q of ["Popescu", "1960515400012", "Marinescu"]) {
      await box.fill(q);
      await page.waitForTimeout(300);
      r["patientSearch:" + q] = await box.evaluate((el) => {
        let n = el;
        while (n.parentElement && !/Date de identificare/.test(n.parentElement.innerText)) n = n.parentElement;
        return n.innerText.trim();
      });
    }
    await box.fill("");
  } else r.patientSearch = null;
  r.xss = await page.evaluate(() => [window.__xss, window.__xss2, window.__xss3, window.__xss4].filter((x) => x !== undefined).length);
  return r;
}

// Restores the saved form ("Reia datele") and reads what the user sees: patient fields and dose screen.
export async function formRestoreProbe(page) {
  const r = { resumePrompt: await page.getByText("Reia datele").isVisible().catch(() => false) };
  if (!r.resumePrompt) {
    r.patientInputs = await patientInputs(page);
    return r;
  }
  await page.getByText("Reia datele").click();
  await page.waitForTimeout(800);
  r.patientInputs = await patientInputs(page);
  await page.getByText("Calcul doze").first().click();
  await page.waitForTimeout(1200);
  r.doseScreen = (await page.innerText("main")).trim();
  r.generateEnabled = await page.getByText("Generează fișa tratament").last().isEnabled().catch(() => null);
  return r;
}
async function patientInputs(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("main input, main select, main textarea")]
      .filter((e) => e.type !== "hidden" && e.getClientRects().length)
      .map((e) => `${e.id || e.name || e.placeholder || e.getAttribute("aria-label") || e.tagName}=${e.type === "checkbox" ? e.checked : e.value}`),
  );
}

export async function exportFile(page, f) {
  const [dl] = await Promise.all([page.waitForEvent("download"), f.click("#ex")]);
  const fs = await import("node:fs");
  return fs.readFileSync(await dl.path(), "utf8");
}

// Decrypts a file envelope with the app's own vault (current password). Plain files pass through.
export async function decryptWithApp(page, text) {
  return page.evaluate(async (t) => {
    const V = window.__ocVault;
    if (!V) return t;
    try { return await V.openFile(t); } catch (e) { return "ERROR: " + (e && e.message); }
  }, text);
}
