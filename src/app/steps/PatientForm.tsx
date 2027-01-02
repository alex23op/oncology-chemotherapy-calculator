// Pasul 1 – „Date pacient”: identificare, date antropometrice și clinice, pragul BSA 2,0 m²,
// BSA (DuBois) și clearance-ul creatininei (Cockcroft-Gault), ca în versiunea actuală.
// Nou (decizia M8): la IMC peste 30 apare un avertisment; dozele rămân pe greutatea reală.
// Nou (O23): câmpurile păstrează exact ce scrie utilizatorul; aplicația nu mai rescrie
// valorile în timp ce se tastează. Formularul se reîncarcă doar la un pacient încărcat sau
// la „Reia datele” (pagina schimbă atunci cheia componentei).
// Nou (O25): greutatea doar în kg, înălțimea doar în cm; datele vechi în lbs/inch se
// convertesc o dată, la încărcare.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Calculator, Calendar, CircleCheckBig, TriangleAlert, User } from "lucide-react";
import { toast } from "sonner";
import { num } from "@/core/format";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DecimalInput } from "@/components/ui/decimal-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { toast as radixToast } from "@/hooks/use-toast";
import {
  ageOn,
  bmiWarning,
  bsaDuBois,
  cnpBirthInfo,
  cnpMessage,
  crclCockcroftGault,
  fullName,
  sanitizeCnp,
  sanitizeName,
  sanitizeText,
  validateCnp,
  validatePatient,
  criticalPatientWarnings,
  VALIDATION_FAILED,
  IN_TO_CM,
  weightKg,
} from "@/core/patient";
import { cnpOwnedByOther, loadPatients, patientName, savedAllergies, type PreviousCreatinine } from "@/core/patients";
import { formatDate } from "@/core/sheetView";
import { localDay } from "@/core/text";
import { usePersistence } from "../state/persistence";
import i18n from "../i18n";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Form = Record<string, any>;
type Validation = { isValid: boolean; errors: string[]; warnings: string[]; critical?: string[] };

/** Greutate în lbs / înălțime în inch (date vechi) -> kg / cm, rotunjite la o zecimală. */
function toMetric(f: Form): Form {
  const out = { ...f };
  const one = (x: number) => String(Math.round(x * 10) / 10);
  if (out.weightUnit === "lbs") {
    const w = parseFloat(out.weight);
    out.weight = isFinite(w) && w > 0 ? one(weightKg(w, "lbs")) : out.weight;
  }
  if (out.heightUnit === "inches") {
    const h = parseFloat(out.height);
    out.height = isFinite(h) && h > 0 ? one(h * IN_TO_CM) : out.height;
  }
  out.weightUnit = "kg";
  out.heightUnit = "cm";
  return out;
}

function formFrom(p: Form | undefined): Form {
  return toMetric(formFromRaw(p));
}
function formFromRaw(p: Form | undefined): Form {
  const today = localDay();
  if (!p)
    return {
      weight: "",
      height: "",
      age: "",
      sex: "",
      creatinine: "",
      weightUnit: "kg",
      heightUnit: "cm",
      creatinineUnit: "mg/dL",
      firstName: "",
      lastName: "",
      cnp: "",
      foNumber: "",
      cycleNumber: 1,
      treatmentDate: today,
      nextCycleDate: undefined,
      bsaCapEnabled: false,
    };
  let firstName = p.firstName || "";
  let lastName = p.lastName || "";
  if (!firstName && !lastName && p.fullName) {
    const parts = p.fullName.trim().split(" ");
    if (parts.length === 1) firstName = parts[0];
    else if (parts.length >= 2) {
      lastName = parts[0];
      firstName = parts.slice(1).join(" ");
    }
  }
  return {
    weight: p.weight || "",
    height: p.height || "",
    age: p.age || "",
    sex: p.sex || "",
    creatinine: p.creatinine || "",
    weightUnit: p.weightUnit || "kg",
    heightUnit: p.heightUnit || "cm",
    creatinineUnit: p.creatinineUnit || "mg/dL",
    firstName,
    lastName,
    cnp: p.cnp || "",
    foNumber: p.foNumber || "",
    ...(p.diagnosis ? { diagnosis: p.diagnosis } : {}),
    // și golit de medic ("") se păstrează: atunci alergiile se șterg și de la pacientul salvat
    ...(typeof p.allergies === "string" ? { allergies: p.allergies } : {}),
    cycleNumber: p.cycleNumber || 1,
    treatmentDate: p.treatmentDate || today,
    nextCycleDate: p.nextCycleDate,
    bsaCapEnabled: p.bsaCapEnabled || false,
  };
}

/** Spațiul de la sfârșit rămâne cât timp se tastează („Ana ” → „Ana Maria”); se scoate la ieșirea din câmp. */
const typing = (clean: (v: string) => string, value: string) => {
  const v = clean(value);
  return v && /\s$/.test(value) ? v + " " : v;
};

const bsaOf = (f: Form) => bsaDuBois(parseFloat(f.weight), parseFloat(f.height), f.weightUnit, f.heightUnit);
const crclOf = (f: Form) =>
  f.age && f.weight && f.creatinine && f.sex
    ? crclCockcroftGault(parseFloat(f.age || "0"), parseFloat(f.weight || "0"), parseFloat(f.creatinine || "0"), f.sex, f.weightUnit, f.creatinineUnit)
    : 0;

/** Validarea de acum, plus avertismentul de IMC (M8). */
function validate(f: Form): Validation {
  // clearance-ul foarte mic se vede și la pasul 1 (o creatinină greșită, de ex. 12 în loc de 1,2; auditul 2)
  const crcl = crclOf(f);
  const r = validatePatient({ ...f, ...(crcl > 0 && crcl < 30 ? { creatinineClearance: crcl } : {}) } as any);
  const warnings = [...(r.warnings || [])];
  const b = bmiWarning(parseFloat(f.weight), parseFloat(f.height), f.weightUnit, f.heightUnit);
  if (b) warnings.push(b);
  return { isValid: r.isValid, errors: r.errors, warnings, critical: r.critical || [] };
}

function showValidation(v: Validation, context: string) {
  if (!v.isValid && v.errors.length > 0)
    radixToast({ variant: "destructive", title: `${i18n.t("validation.titles.error")}${context ? ` - ${context}` : ""}`, description: v.errors.join("; ") });
  if (v.warnings.length > 0)
    radixToast({
      title: `${i18n.t("validation.titles.warning")}${context ? ` - ${context}` : ""}`,
      description: v.warnings.join("; "),
      className: "border-warning bg-warning/10",
    });
}

export default function PatientForm({ onNameLeft }: { /** ieșirea din câmpurile de nume (pagina verifică dacă e alt pacient) */ onNameLeft?: () => void } = {}) {
  const { t } = useTranslation();
  const { state, setPatientData } = usePersistence();
  const [form, setForm] = useState<Form>(() => formFrom(state.patientData));
  const stateRef = useRef(state.patientData);
  stateRef.current = state.patientData;
  const [validation, setValidation] = useState<Validation>({ isValid: true, errors: [], warnings: [] });
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const changeMany = useCallback(
    (patch: Record<string, any>) => {
      const clean: Record<string, any> = {};
      for (const [field, value] of Object.entries(patch)) {
        let v = value;
        if ((field === "firstName" || field === "lastName") && typeof value == "string") v = typing(sanitizeName, value);
        else if (typeof value == "string") v = typing(sanitizeText, value);
        clean[field] = v;
      }
      const next = { ...form, ...clean };
      const withName: Form & { fullName: string } = { ...next, fullName: fullName(next.firstName, next.lastName) };
      setForm(withName);
      const bsa = next.weight && next.height ? bsaOf(next) : 0;
      const crcl = crclOf(next);
      const effectiveBsa = next.bsaCapEnabled ? Math.min(bsa, 2) : bsa;
      // Ciclul și datele tratamentului țin de pasul 5 (și de legătura din programator, O19):
      // formularul le scrie doar dacă lipsesc, ca să nu readucă o valoare veche.
      const { cycleNumber, treatmentDate, nextCycleDate, ...rest } = withName;
      const cur = stateRef.current || {};
      const own = {
        ...(cur.cycleNumber === undefined ? { cycleNumber } : {}),
        ...(cur.treatmentDate === undefined ? { treatmentDate } : {}),
        ...(!("nextCycleDate" in cur) ? { nextCycleDate } : {}),
      };
      setPatientData({ ...rest, ...own, bsa, creatinineClearance: crcl, effectiveBsa });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        try {
          setValidation(validate(withName));
        } catch {
          // H5 (auditul terț): eroarea neașteptată e arătată, nu ascunsă; medicul decide
          setValidation({ isValid: true, errors: [], warnings: [VALIDATION_FAILED], critical: [VALIDATION_FAILED] });
        }
      }, 300);
    },
    [form, setPatientData],
  );
  const change = useCallback((field: string, value: any) => changeMany({ [field]: value }), [changeMany]);
  const trimField = (field: string) => {
    const v = String(form[field] ?? "");
    if (v !== v.trim()) change(field, v.trim());
    if (field !== "foNumber" && field !== "diagnosis" && field !== "allergies") onNameLeft?.();
  };

  useEffect(() => {
    if (validation.errors.length > 0 || validation.warnings.length > 0) showValidation(validation, t("patientForm.title"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validation]);

  // La deschidere: datele încărcate (pacient salvat, „Reia datele”) se scriu o dată în stare,
  // cu BSA și clearance calculate și unitățile metrice (O25).
  useEffect(() => {
    if (!state.patientData) return;
    const bsa = form.weight && form.height ? bsaOf(form) : 0;
    const crcl = crclOf(form);
    setPatientData({ ...form, bsa, creatinineClearance: crcl, effectiveBsa: form.bsaCapEnabled ? Math.min(bsa, 2) : bsa });
    // H1/H3: avertismentele grave se văd și la deschiderea unui pacient salvat
    try {
      const crit = criticalPatientWarnings(form as any);
      if (crit.length) setValidation({ isValid: true, errors: [], warnings: crit, critical: crit });
    } catch {
      setValidation({ isValid: true, errors: [], warnings: [VALIDATION_FAILED], critical: [VALIDATION_FAILED] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeCnp = useCallback(
    (raw: string) => {
      const cnp = sanitizeCnp(raw);
      // vârsta (la data tratamentului) și sexul din CNP, doar în câmpurile goale (10.12.2026);
      // o valoare deja scrisă de medic rămâne, cu avertisment dacă nu se potrivește
      const info = cnpBirthInfo(cnp);
      // data tratamentului din stare (pasul 5 o poate schimba fără să remonteze formularul)
      const age = info ? ageOn(info.birthDate, stateRef.current?.treatmentDate || form.treatmentDate || localDay()) : null;
      changeMany({
        cnp,
        ...(age !== null && !String(form.age ?? "").trim() ? { age: String(age) } : {}),
        ...(info && !form.sex ? { sex: info.sex } : {}),
      });
      if (cnp.length === 13) {
        const r = validateCnp(cnp);
        if (r.isValid === false) toast.error(cnpMessage(r.reason));
      }
    },
    [changeMany, form.age, form.sex, form.treatmentDate],
  );
  // ce spune CNP-ul, pentru avertismentul de nepotrivire
  const fromCnp = cnpBirthInfo(form.cnp);
  const cnpAge = fromCnp ? ageOn(fromCnp.birthDate, state.patientData?.treatmentDate || form.treatmentDate || localDay()) : null;
  const ageMismatch = cnpAge !== null && String(form.age ?? "").trim() !== "" && Number(form.age) !== cnpAge;
  const sexMismatch = !!fromCnp && !!form.sex && form.sex !== fromCnp.sex;

  const cnpCheck = form.cnp ? validateCnp(form.cnp) : null;
  // auditul extern M10 (13.12.2026): CNP-ul e salvat la alt pacient
  const cnpValid = !!cnpCheck?.isValid;
  const cnpOther = useMemo(() => {
    if (!cnpValid) return null;
    try {
      return cnpOwnedByOther(loadPatients(), form.cnp, { lastName: form.lastName, firstName: form.firstName });
    } catch {
      return null;
    }
  }, [cnpValid, form.cnp, form.lastName, form.firstName]);
  // câmpul „Alergii” e gol, dar la pacientul salvat sunt notate alergii: se spune, nu se completează singur
  const noAllergies = !String(form.allergies ?? "").trim();
  const allergiesSaved = useMemo(() => {
    if (!noAllergies) return "";
    try {
      return savedAllergies(loadPatients(), { cnp: form.cnp, lastName: form.lastName, firstName: form.firstName });
    } catch {
      return "";
    }
  }, [noAllergies, form.cnp, form.lastName, form.firstName]);
  const bsa = form.weight && form.height ? bsaOf(form) : 0;
  const ok = validation.isValid;
  /** creatinina de la ciclul dinainte, la un pacient reluat */
  const last: PreviousCreatinine | null = state.patientData?.previousCreatinine || null;
  const tone = ok ? "text-success" : "text-warning";
  const box = `p-4 rounded-lg border ${ok ? "bg-success/10 border-success/20" : "bg-warning/10 border-warning/20"}`;

  return (
    <Card className="w-full">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-primary">
          <User className="h-5 w-5" />
          {t("patientForm.title")}
        </CardTitle>
        {!validation.isValid && validation.errors.length > 0 && (
          <Alert className="mt-2 border-destructive bg-destructive/10">
            <TriangleAlert className="h-4 w-4" />
            <AlertDescription>{validation.errors.join("; ")}</AlertDescription>
          </Alert>
        )}
        {(validation.critical || []).length > 0 && (
          <Alert className="mt-2 border-red-600 bg-red-50 text-red-900" role="alert" data-testid="patient-critical">
            <TriangleAlert className="h-4 w-4" />
            <AlertDescription className="font-semibold">⚠ {(validation.critical || []).join(" ")}</AlertDescription>
          </Alert>
        )}
        {validation.warnings.some((w) => !(validation.critical || []).includes(w)) && (
          <Alert className="mt-2 border-warning bg-warning/10">
            <TriangleAlert className="h-4 w-4" />
            <AlertDescription>{validation.warnings.filter((w) => !(validation.critical || []).includes(w)).join("; ")}</AlertDescription>
          </Alert>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-primary" />
            <h3 className="text-lg font-medium text-primary">Date de identificare pacient</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="lastName">{t("patientForm.lastName")} *</Label>
              <Input id="lastName" value={form.lastName} onChange={(e) => change("lastName", e.target.value)} onBlur={() => trimField("lastName")} placeholder={t("patientForm.lastNamePlaceholder")} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="firstName">{t("patientForm.firstName")} *</Label>
              <Input id="firstName" value={form.firstName} onChange={(e) => change("firstName", e.target.value)} onBlur={() => trimField("firstName")} placeholder={t("patientForm.firstNamePlaceholder")} required />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="cnp">CNP *</Label>
              <Input id="cnp" value={form.cnp} onChange={(e) => changeCnp(e.target.value)} placeholder="Introduceți CNP-ul de 13 cifre" maxLength={13} required />
              {cnpCheck && cnpCheck.isValid === false && (
                <p className="text-sm text-destructive" data-testid="cnp-error">
                  {cnpMessage(cnpCheck.reason)}
                </p>
              )}
              {cnpOther && (
                <p className="text-sm text-amber-700" role="alert" data-testid="cnp-other-patient">
                  ⚠ CNP-ul este salvat la alt pacient: {patientName(cnpOther)}. Verificați CNP-ul (dozele cumulative se adună după CNP).
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="foNumber">Număr F.O.</Label>
              <Input id="foNumber" value={form.foNumber} onChange={(e) => change("foNumber", e.target.value)} onBlur={() => trimField("foNumber")} placeholder="Introduceți numărul foii de observație" />
            </div>
          </div>
          {/* B-19 (decizia medicului, 02.01.2027): opțional; fără el, pe fișă rămâne rândul de completat de mână */}
          <div className="space-y-2">
            <Label htmlFor="diagnosis">Diagnostic (opțional)</Label>
            <Input id="diagnosis" value={form.diagnosis || ""} onChange={(e) => change("diagnosis", e.target.value)} onBlur={() => trimField("diagnosis")} placeholder="Apare pe fișa de tratament" maxLength={120} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="allergies">Alergii (opțional)</Label>
            <Input id="allergies" value={form.allergies || ""} onChange={(e) => change("allergies", e.target.value)} onBlur={() => trimField("allergies")} placeholder="Apar pe fișa de tratament" maxLength={200} />
            {allergiesSaved && (
              <p className="text-sm text-amber-700" role="alert" data-testid="saved-allergies">
                ⚠ La pacientul salvat sunt notate alergii: {allergiesSaved}.
              </p>
            )}
          </div>
        </div>
        <Separator />
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-primary" />
            <h3 className="text-lg font-medium text-primary">Date antropometrice și clinice</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="weight">{t("patientForm.weight")}</Label>
              <div className="flex gap-2">
                <DecimalInput id="weight" placeholder={t("patientForm.placeholders.enterWeight")} value={form.weight} onValueChange={(v) => change("weight", v)} className="flex-1" />
                <span className="flex h-10 w-20 items-center rounded-md border border-input bg-muted/30 px-3 text-sm text-muted-foreground" aria-hidden={true}>
                  kg
                </span>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="height">{t("patientForm.height")}</Label>
              <div className="flex gap-2">
                <DecimalInput id="height" placeholder={t("patientForm.placeholders.enterHeight")} value={form.height} onValueChange={(v) => change("height", v)} className="flex-1" />
                <span className="flex h-10 w-20 items-center rounded-md border border-input bg-muted/30 px-3 text-sm text-muted-foreground" aria-hidden={true}>
                  cm
                </span>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="age">{t("patientForm.age")}</Label>
              <DecimalInput id="age" placeholder={t("patientForm.placeholders.enterAge")} value={form.age} onValueChange={(v) => change("age", v)} />
              {ageMismatch && (
                <p className="text-sm text-amber-700" role="alert" data-testid="age-cnp-mismatch">
                  ⚠ Din CNP, la data tratamentului: {cnpAge} ani.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="sex">{t("patientForm.sex")}</Label>
              <Select value={form.sex} onValueChange={(v) => change("sex", v)}>
                <SelectTrigger>
                  <SelectValue placeholder={t("patientForm.placeholders.selectSex")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">{t("patientForm.male")}</SelectItem>
                  <SelectItem value="female">{t("patientForm.female")}</SelectItem>
                </SelectContent>
              </Select>
              {sexMismatch && (
                <p className="text-sm text-amber-700" role="alert" data-testid="sex-cnp-mismatch">
                  ⚠ Din CNP: {fromCnp!.sex === "male" ? t("patientForm.male") : t("patientForm.female")}.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="creatinine">{t("patientForm.creatinine")}</Label>
              <div className="flex gap-2">
                <DecimalInput
                  id="creatinine"
                  placeholder={t("patientForm.placeholders.enterCreatinine")}
                  value={form.creatinine}
                  onValueChange={(v) => change("creatinine", v)}
                  className="flex-1"
                />
                <Select value={form.creatinineUnit} onValueChange={(v) => change("creatinineUnit", v)}>
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mg/dL">{t("patientForm.units.mgdl")}</SelectItem>
                    <SelectItem value="μmol/L">{t("patientForm.units.umoll")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {last && (
                <p className={`text-sm ${form.creatinine ? "text-muted-foreground" : "text-amber-700"}`} role={form.creatinine ? undefined : "alert"} data-testid="previous-creatinine">
                  {form.creatinine ? "" : "⚠ Completați valoarea de azi. "}Ultima valoare salvată: {last.value} {last.unit}
                  {last.date ? `, din ${formatDate(last.date)}` : ""}.
                </p>
              )}
            </div>
          </div>
        </div>
        <Separator />
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            <h3 className="text-lg font-medium text-primary">Detalii pacient și tratament</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center space-x-2 p-3 bg-muted/30 rounded-lg">
                <Checkbox id="bsaCapEnabled" checked={form.bsaCapEnabled} onCheckedChange={(c) => change("bsaCapEnabled", c === true)} />
                <Label htmlFor="bsaCapEnabled" className="text-sm font-medium">
                  Aplică prag BSA 2 m²
                </Label>
              </div>
              {form.weight && form.height && (
                <div className="text-sm text-muted-foreground pl-3">
                  BSA calculată: {num(bsa, 2)} m² | BSA folosită: {num(form.bsaCapEnabled ? Math.min(bsa, 2) : bsa, 2)} m²
                </div>
              )}
            </div>
          </div>
        </div>
        <Separator />
        {form.weight && form.height && (
          <div className="space-y-4">
            <div className={box}>
              <div className="flex items-center gap-2 mb-2">
                <Calculator className={`h-4 w-4 ${tone}`} />
                <span className={`font-medium ${tone}`}>{t("patientForm.calculatedBSA")}</span>
                {ok && <CircleCheckBig className="h-4 w-4 text-success ml-auto" />}
              </div>
              <p className={`text-2xl font-bold ${tone}`}>{num(bsa, 2)} m²</p>
              <p className="text-sm text-muted-foreground mt-1">{t("patientForm.duBoisNote")}</p>
            </div>
            {form.age && form.creatinine && form.sex && (
              <div className={box}>
                <div className="flex items-center gap-2 mb-2">
                  <Calculator className={`h-4 w-4 ${tone}`} />
                  <span className={`font-medium ${tone}`}>{t("patientForm.creatinineClearance")}</span>
                  {ok && <CircleCheckBig className="h-4 w-4 text-success ml-auto" />}
                </div>
                <p className={`text-2xl font-bold ${tone}`}>{num(crclOf(form), 2)} mL/min</p>
                <p className="text-sm text-muted-foreground mt-1">{t("patientForm.cgNote")}</p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
