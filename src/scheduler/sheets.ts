// @ts-nocheck – cod preluat din versiunea actuală (scheduler.js), împărțit în modulele lui originale (etapa 3).
// Fișele salvate de calculator (onco_sheets_v1) și limitele de doză folosite la cumulative.
import { pk, isProposed } from "./logic";

var SHEETS_KEY = "onco_sheets_v1";
function loadSheets(storage = localStorage) {
  try {
    const v = JSON.parse(storage.getItem(SHEETS_KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function matchSheet(sheets, a) {
  const latest = (l) => l.slice().sort((x, y2) => y2.savedAt - x.savedAt)[0] || null;
  const byAppt = latest(sheets.filter((s) => s.apptId === a.id));
  if (byAppt) return pk(byAppt.fullName).split(" ").sort().join(" ") === pk(a.cod).split(" ").sort().join(" ") || String(a.cod || "").replace(/\D/g, "") === String(byAppt.cnp || "") ? byAppt : Object.assign({}, byAppt, { mismatch: true });
  if (!a.cn) return null;
  const s = latest(sheets.filter((s) => pk(s.fullName) === pk(a.cod) && s.cycle === a.cn && (a.pid ? s.regimenId === a.pid : !!a.prot && pk(s.regimenName) === pk(a.prot))));
  return s ? Object.assign({}, s, { weak: true }) : null;
}
function pruneSheets(days, storage = localStorage, now = Date.now()) {
  const keep = days > 0 ? loadSheets(storage).filter((s) => now - s.savedAt < days * 864e5) : [];
  storage.setItem(SHEETS_KEY, JSON.stringify(keep));
  return keep.length;
}
function pharmacyRows(A2, sheets, day) {
  return A2.filter((a) => a.da === day && a.tip === "Cur\u0103" && a.st !== "anulat" && a.st !== "amanat" && !isProposed(a)).sort((a, b) => a.ti.localeCompare(b.ti)).map((appt) => ({ appt, sheet: matchSheet(sheets, appt) }));
}
function saveSheets(list, storage = localStorage, max = 500) {
  storage.setItem(SHEETS_KEY, JSON.stringify(list.slice().sort((a, b) => a.savedAt - b.savedAt).slice(-max)));
}
function mergeSheets(local, incoming) {
  const out = /* @__PURE__ */ new Map();
  local.forEach((s) => out.set(s.id, s));
  (Array.isArray(incoming) ? incoming : []).forEach((s) => {
    if (!s || typeof s !== "object" || !s.id || !Array.isArray(s.drugs) || !(Number(s.cycle) > 0)) return;
    s = Object.assign({}, s, { id: String(s.id), cycle: Math.floor(Number(s.cycle)), premeds: Array.isArray(s.premeds) ? s.premeds.map(String) : [] });
    const cur = out.get(s.id);
    if (!cur || (Number(s.savedAt) || 0) > (Number(cur.savedAt) || 0)) out.set(s.id, s);
  });
  return [...out.values()];
}

// src/data/drugLimits.ts
var drugLimits = {
  // Anthracyclines
  "Doxorubicin": {
    maxPerCycle: 75,
    maxCumulative: 550,
    unit: "mg/m\xB2",
    warnings: "Monitor LVEF, cardiotoxicity risk. Lifetime cumulative dose limit."
  },
  "Epirubicin": {
    maxPerCycle: 120,
    maxCumulative: 900,
    unit: "mg/m\xB2",
    warnings: "Monitor LVEF, cardiotoxicity risk. Consider dose reduction if prior anthracyclines."
  },
  "Daunorubicin": {
    maxPerCycle: 60,
    maxCumulative: 400,
    unit: "mg/m\xB2",
    warnings: "Monitor LVEF, cardiotoxicity risk."
  },
  // Platinum compounds
  "Cisplatin": {
    maxPerCycle: 100,
    unit: "mg/m\xB2",
    warnings: "Monitor renal function, hearing, neuropathy. Pre/post-hydration required.",
    renalAdjustment: {
      crclThreshold: 60,
      adjustment: "Reduce dose by 50% if CrCl 30-60 mL/min, avoid if <30 mL/min"
    }
  },
  "Carboplatin": {
    maxPerCycle: 7,
    unit: "AUC",
    gfrCap: 125,
    warnings: "Use Calvert formula: dose = AUC \xD7 (GFR + 25). Cap GFR at 125 mL/min."
  },
  "Oxaliplatin": {
    maxPerCycle: 130,
    maxCumulative: 850,
    unit: "mg/m\xB2",
    warnings: "Monitor peripheral neuropathy. Use only Glucose 5% (D5W) for dilution."
  },
  // Taxanes
  "Paclitaxel": {
    maxPerCycle: {
      weekly: 80,
      q3w: 175,
      q14d: 80
    },
    unit: "mg/m\xB2",
    maxConcentration: 1.2,
    concentrationUnit: "mg/mL",
    warnings: "Premedication required. Monitor neuropathy, hypersensitivity reactions."
  },
  "Docetaxel": {
    maxPerCycle: 100,
    unit: "mg/m\xB2",
    warnings: "Premedication with dexamethasone required. Monitor fluid retention, neuropathy."
  },
  "nab-Paclitaxel": {
    maxPerCycle: {
      weekly: 125,
      q3w: 260
    },
    unit: "mg/m\xB2",
    warnings: "Monitor neuropathy. No premedication typically required."
  },
  "Cabazitaxel": {
    maxPerCycle: 25,
    unit: "mg/m\xB2",
    warnings: "Premedication required. Monitor neutropenia, neuropathy."
  },
  // Antimetabolites
  "5-Fluorouracil": {
    maxPerCycle: {
      bolus: 600,
      continuous: 2600
    },
    unit: "mg/m\xB2",
    warnings: "DPD testing recommended. Monitor mucositis, hand-foot syndrome."
  },
  "Capecitabine": {
    maxPerCycle: 2500,
    unit: "mg/m\xB2/day",
    warnings: "Monitor hand-foot syndrome, diarrhea. Take with food.",
    renalAdjustment: {
      crclThreshold: 50,
      adjustment: "Reduce dose by 25% if CrCl 30-50 mL/min"
    }
  },
  "Gemcitabine": {
    // Dozele uzuale (1000 și 1250 mg/m²) depind de schemă; limita este valoarea maximă acceptată.
    maxPerCycle: 1250,
    unit: "mg/m\xB2",
    warnings: "Monitor pulmonary toxicity, hemolytic uremic syndrome."
  },
  "Pemetrexed": {
    maxPerCycle: 500,
    unit: "mg/m\xB2",
    warnings: "Folic acid and B12 supplementation required. Monitor renal function.",
    renalAdjustment: {
      crclThreshold: 45,
      adjustment: "Contraindicated if CrCl <45 mL/min"
    }
  },
  "Methotrexate": {
    maxPerCycle: {
      low: 100,
      intermediate: 1e3,
      high: 8e3
    },
    unit: "mg/m\xB2",
    warnings: "Leucovorin rescue required for high doses. Monitor renal function, mucositis."
  },
  // Topoisomerase inhibitors
  "Irinotecan": {
    // 180 mg/m² (q2w) sau 350 mg/m² (q3w), în funcție de schemă; limita este valoarea maximă acceptată.
    maxPerCycle: 350,
    unit: "mg/m\xB2",
    warnings: "UGT1A1*28 testing recommended. Atropine premedication for cholinergic symptoms."
  },
  "Liposomal Irinotecan": {
    maxPerCycle: 70,
    unit: "mg/m\xB2",
    warnings: "Monitor for delayed diarrhea. Premedication with corticosteroids."
  },
  "Topotecan": {
    maxPerCycle: {
      iv: 4,
      po: 2.3
    },
    unit: "mg/m\xB2",
    warnings: "Monitor myelosuppression.",
    renalAdjustment: {
      crclThreshold: 60,
      adjustment: "Reduce dose by 25% if CrCl 40-60 mL/min"
    }
  },
  "Etoposide": {
    maxPerCycle: 500,
    unit: "mg/m\xB2",
    warnings: "Monitor for secondary leukemia with prolonged use."
  },
  // Alkylating agents
  "Cyclophosphamide": {
    maxPerCycle: {
      low: 600,
      high: 4e3
    },
    unit: "mg/m\xB2",
    warnings: "Monitor for hemorrhagic cystitis. Mesna may be required for high doses."
  },
  "Ifosfamide": {
    maxPerCycle: 5e3,
    unit: "mg/m\xB2",
    warnings: "Mesna required. Monitor renal function, CNS toxicity."
  },
  // Immunotherapy (minimal limits, mainly for reference)
  "Pembrolizumab": {
    // 200 mg (q3w) sau 400 mg (q6w), în funcție de schemă; limita este valoarea maximă acceptată.
    maxPerCycle: 400,
    unit: "mg",
    warnings: "Monitor for immune-related adverse events (irAEs)."
  },
  "Nivolumab": {
    maxPerCycle: 480,
    unit: "mg",
    warnings: "Monitor for immune-related adverse events (irAEs)."
  },
  "Atezolizumab": {
    maxPerCycle: 1200,
    unit: "mg",
    warnings: "Monitor for immune-related adverse events (irAEs)."
  },
  "Durvalumab": {
    maxPerCycle: 1500,
    unit: "mg",
    warnings: "Monitor for immune-related adverse events (irAEs)."
  },
  // Targeted therapy
  "Bevacizumab": {
    maxPerCycle: 15,
    unit: "mg/kg",
    warnings: "Monitor for bleeding, thrombosis, hypertension, proteinuria."
  },
  "Cetuximab": {
    maxPerCycle: {
      loading: 400,
      maintenance: 250
    },
    unit: "mg/m\xB2",
    warnings: "Monitor for infusion reactions, skin toxicity. KRAS testing required."
  },
  "Trastuzumab": {
    maxPerCycle: {
      loading: 8,
      maintenance: 6
    },
    unit: "mg/kg",
    warnings: "Monitor LVEF. HER2 testing required."
  },
  // Other agents
  "Bleomycin": {
    maxPerCycle: 30,
    maxCumulative: 400,
    unit: "units",
    warnings: "Monitor for pulmonary fibrosis. Lifetime cumulative dose limit."
  },
  "Mitomycin C": {
    maxPerCycle: 20,
    maxCumulative: 60,
    unit: "mg/m\xB2",
    warnings: "Monitor for hemolytic uremic syndrome, pulmonary toxicity."
  },
  "Vinblastine": {
    maxPerCycle: 6,
    unit: "mg/m\xB2",
    warnings: "Monitor for neuropathy, myelosuppression."
  },
  "Vincristine": {
    maxPerCycle: 2,
    unit: "mg",
    warnings: "Dose cap at 2 mg regardless of BSA. Monitor for neuropathy."
  },
  "Vinorelbine": {
    maxPerCycle: 30,
    unit: "mg/m\xB2",
    warnings: "Monitor for neuropathy, injection site reactions."
  }
};

export { SHEETS_KEY, loadSheets, matchSheet, pruneSheets, pharmacyRows, saveSheets, mergeSheets, drugLimits };
