import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Search, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cnpOwnedByOther, droppedPatientsMessage, keepTreatment, loadPatients, patientName, patientRecord, previousCreatinine, removePatient, savePatients, searchPatients, upsertPatient, type SavedPatient } from "@/core/patients";
import { localDay } from "@/core/text";
import { cnpAgeOn, cnpBirthInfo } from "@/core/patient";
import { usePersistence } from "../state/persistence";

/** Căutarea pacienților salvați (după nume sau CNP), salvarea pacientului curent și ștergerea. */
export default function PatientSearch({
  onPicked,
  currentRegimen,
}: {
  onPicked: (p: SavedPatient, data: Record<string, unknown>) => void;
  currentRegimen: { id: string; name: string } | null;
}) {
  const { t } = useTranslation();
  const { state } = usePersistence();
  const [query, setQuery] = useState("");
  const [version, setVersion] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => loadPatients(), [version, query]);
  const found = useMemo(() => searchPatients(all, query), [all, query]);

  const pick = (p: SavedPatient) => {
    // Auditul 2 (23.12.2026): alt pacient = fișă curată. Schema, premedicația, dozele și fișa pacientului
    // dinainte se golesc (pagina); aici doar datele pacientului ales.
    onPicked(p, {
      firstName: p.firstName,
      lastName: p.lastName,
      fullName: patientName(p),
      cnp: p.cnp,
      foNumber: p.foNumber,
      ...(p.diagnosis ? { diagnosis: p.diagnosis } : {}),
      ...(p.allergies ? { allergies: p.allergies } : {}),
      // vârsta la data tratamentului (azi) din CNP, dacă reiese din el; altfel cea salvată (10.12.2026)
      sex: p.sex || cnpBirthInfo(p.cnp)?.sex || "",
      age: String(cnpAgeOn(p.cnp, localDay()) ?? p.age ?? ""),
      weight: p.weight,
      weightUnit: p.weightUnit,
      height: p.height,
      heightUnit: p.heightUnit,
      // creatinina se completează la fiecare ciclu; ultima valoare apare sub câmp (decizia medicului, 31.12.2026)
      creatinine: "",
      previousCreatinine: previousCreatinine(p),
      creatinineUnit: p.creatinineUnit,
      bsaCapEnabled: p.bsaCapEnabled,
      cycleNumber: (p.lastCycle || 0) + 1,
      treatmentDate: localDay(),
      nextCycleDate: undefined,
    });
  };
  const saveCurrent = () => {
    const r = patientRecord(state.patientData ?? {}, currentRegimen ?? undefined);
    if (!r) {
      toast.error(t("patientSearch.nothingToSave", { defaultValue: "Completează mai întâi numele pacientului." }));
      return;
    }
    const list = loadPatients();
    // auditul extern M10: același CNP la alt nume
    const other = cnpOwnedByOther(list, r.cnp, r);
    if (other && !window.confirm(`CNP-ul ${r.cnp} este salvat la pacientul ${patientName(other)}. Dacă salvați, înregistrarea lui ${patientName(other)} va fi înlocuită cu ${patientName(r)}, iar dozele cumulative se vor aduna pe același CNP. Salvați totuși?`)) return;
    const msg = droppedPatientsMessage(savePatients(upsertPatient(list, keepTreatment(list, r))));
    if (msg) toast.warning(msg, { duration: 10000 });
    setVersion((v) => v + 1);
    toast.success(t("patientSearch.saved", { defaultValue: "Pacient salvat: {{name}}", name: patientName(r) }));
  };
  const remove = (p: SavedPatient) => {
    if (
      window.confirm(
        t("patientSearch.confirmRemove", {
          defaultValue: "Ștergi pacientul {{name}} din lista salvată? Fișele deja generate nu se șterg.",
          name: patientName(p),
        }),
      )
    ) {
      savePatients(removePatient(loadPatients(), p.id));
      setVersion((v) => v + 1);
    }
  };
  const placeholder = t("patientSearch.placeholder", { defaultValue: "Caută pacient salvat după nume sau CNP" });

  return (
    <Card data-testid="patient-search">
      <CardContent className="pt-4 space-y-2">
        <div className="flex gap-2 items-center">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden={true} />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            data-testid="patient-search-input"
            autoComplete="off"
          />
          <Button type="button" variant="outline" size="sm" onClick={saveCurrent} data-testid="patient-save-current">
            <UserPlus className="h-4 w-4 mr-1" aria-hidden={true} />
            {t("patientSearch.saveCurrent", { defaultValue: "Salvează pacientul" })}
          </Button>
        </div>
        {query.trim() && found.length === 0 && (
          <p className="text-sm text-muted-foreground" data-testid="patient-search-empty">
            {all.length
              ? t("patientSearch.none", { defaultValue: "Niciun pacient găsit." })
              : t("patientSearch.empty", { defaultValue: "Nu există pacienți salvați încă. Se salvează automat când generezi o fișă." })}
          </p>
        )}
        {found.length > 0 && (
          <ul className="divide-y rounded-md border" data-testid="patient-search-results">
            {found.map((p) => (
              <li key={p.id} className="flex items-center gap-2 p-2">
                <button type="button" className="flex-1 text-left text-sm hover:underline" onClick={() => pick(p)} data-testid="patient-result">
                  <span className="font-medium">{patientName(p)}</span>
                  {p.cnp && <span className="text-muted-foreground"> · CNP {p.cnp}</span>}
                  <span className="block text-xs text-muted-foreground">
                    {p.lastRegimenName
                      ? `${p.lastRegimenName}, ${t("patientSearch.cycle", { defaultValue: "ciclul" })} ${p.lastCycle ?? "?"}`
                      : t("patientSearch.noRegimen", { defaultValue: "fără schemă salvată" })}
                    {p.lastTreatmentDate ? ` · ${p.lastTreatmentDate}` : ""}
                  </span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => remove(p)}
                  aria-label={t("patientSearch.remove", { defaultValue: "Șterge pacientul" })}
                  data-testid="patient-remove"
                >
                  <X className="h-4 w-4" aria-hidden={true} />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
