// Pasul 3, alegerea tratamentului suportiv pe grupe PEV, ca în versiunea actuală:
// - fiecare grupă PEV are un solvent, medicamentele alese din catalog și note;
// - medicamentele dintr-o grupă pot primi numărul de unități, tipul unității și note;
// - lista „individuală” (ce nu e în nicio grupă) se păstrează în stare pentru fișă.
// Diferențe față de acum:
// - O18: id-ul unei grupe e unic chiar dacă două grupe se creează în aceeași milisecundă;
// - lista aleasă se transmite paginii o singură dată la schimbare (acum se retransmite la
//   fiecare redesenare, ceea ce ține pagina într-o buclă de redesenări).
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Beaker, ChevronsUpDown, Droplets, Plus, Search, Trash2, TriangleAlert, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DecimalInput } from "@/components/ui/decimal-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { PEV_SOLVENTS, SUPPORTIVE_CATALOG, SUPPORTIVE_NAME_MAP } from "@/core/data";
import { editPremed, isPerPatient, newPremed, oneForm, premedDose, premedDoseLine, premedMissing, premedUnit, type PremedPatient } from "@/core/premedDose";
import { num } from "@/core/format";
import { unitText } from "@/core/sheetView";
import { tSafe as r } from "../../i18n";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Med = Record<string, any> & { name: string };
export interface PevGroup {
  id: string;
  solvent: string;
  medications: Med[];
  notes: string;
}
export interface Grouping {
  groups: PevGroup[];
  individual: Med[];
}

export const SOLVENT_OPTIONS = PEV_SOLVENTS;

/** O18: id unic, cu același format („group-<timp>”) ca acum. */
export function newGroupId(existing: { id: string }[], now = Date.now()): string {
  const base = `group-${now}`;
  if (!existing.some((g) => g.id === base)) return base;
  let i = 2;
  while (existing.some((g) => g.id === `${base}-${i}`)) i++;
  return `${base}-${i}`;
}

/** „8 mg • IV”; fără doză în catalog, numai calea. */
const catalogText = (m: Med) => [m.dosage ? `${m.dosage} ${unitText(m.unit)}`.trim() : "", m.route].filter(Boolean).join(" • ");

function useCatalog() {
  return useMemo(() => {
    const categories = (SUPPORTIVE_CATALOG as any[]).map((c) => ({ ...c, medications: c.agents as Med[] }));
    const search = (q: string) =>
      q.trim()
        ? categories
            .map((c) => ({
              ...c,
              medications: c.medications.filter(
                (m: Med) =>
                  m.name.toLowerCase().includes(q.toLowerCase()) ||
                  ((SUPPORTIVE_NAME_MAP as Record<string, string>)[m.name] ?? "").toLowerCase().includes(q.toLowerCase()) ||
                  String(m.category).toLowerCase().includes(q.toLowerCase()),
              ),
            }))
            .filter((c) => c.medications.length > 0)
        : categories;
    return { categories, search };
  }, []);
}

/** Alegerea medicamentelor din catalog pentru o grupă PEV. */
function MedicationPicker({ selected, onChange, placeholder }: { selected: Med[]; onChange: (m: Med[]) => void; placeholder?: string }) {
  const ph = placeholder ?? r("solventGroups.selectMedsPlaceholder", "Select medications for this PEV...");
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const { search } = useCatalog();
  const found = useMemo(() => search(q), [search, q]);
  const isSel = (m: Med) => selected.some((s) => s.name === m.name);
  const toggle = (m: Med) => onChange(isSel(m) ? selected.filter((s) => s.name !== m.name) : [...selected, m]);
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label className="text-sm font-medium">{r("solventGroups.selectMedsFor", "Select medications for this PEV")}</Label>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between h-auto min-h-[40px] p-3">
              {selected.length === 0 ? (
                <span className="text-muted-foreground">{ph}</span>
              ) : (
                <div className="flex flex-wrap gap-1 flex-1">
                  {selected.slice(0, 3).map((m) => (
                    <Badge key={m.name} variant="secondary" className="text-xs">
                      {m.name}
                    </Badge>
                  ))}
                  {selected.length > 3 && (
                    <Badge variant="secondary" className="text-xs">
                      {r("solventGroups.moreCount", "+{{count}} more", { count: selected.length - 3 })}
                    </Badge>
                  )}
                </div>
              )}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[400px] p-0" align="start">
            <div className="p-3 border-b">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input placeholder={r("solventGroups.searchMed", "Search medication...")} value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" />
              </div>
            </div>
            <ScrollArea className="h-[300px]">
              <div className="p-2 space-y-1">
                {found.length === 0 ? (
                  <div className="text-center text-muted-foreground text-sm py-4">{r("solventGroups.noMedsFound", "No medications found")}</div>
                ) : (
                  found.map((c: any) => (
                    <div key={c.id} className="space-y-1">
                      <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground border-b">
                        {c.name} ({c.medications.length})
                      </div>
                      {c.medications.map((m: Med) => (
                        <div
                          key={m.name}
                          className={cn("flex items-center space-x-2 rounded-sm px-2 py-1.5 cursor-pointer hover:bg-muted", isSel(m) && "bg-muted")}
                          onClick={() => toggle(m)}
                        >
                          <Checkbox checked={isSel(m)} />
                          <div className="flex-1 space-y-1">
                            <div className="text-sm font-medium">
                              {m.name}
                              {m.needsVerification && (
                                <Badge variant="outline" className="ml-2 text-[10px] border-amber-500 text-amber-700">
                                  {r("solventGroups.toVerify", "de verificat")}
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {catalogText(m)} • {m.category}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </ScrollArea>
            {selected.length > 0 && (
              <div className="p-2 border-t bg-muted/30">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">{r("solventGroups.selectedCount", "{{count}} selected", { count: selected.length })}</span>
                  <Button variant="ghost" size="sm" onClick={() => onChange([])}>
                    {r("solventGroups.clearAll", "Clear all")}
                  </Button>
                </div>
              </div>
            )}
          </PopoverContent>
        </Popover>
      </div>
      {selected.length > 0 && (
        <div className="space-y-2">
          <Label className="text-xs font-medium text-muted-foreground">
            {r("solventGroups.selectedMeds", "Selected medications")} ({selected.length})
          </Label>
          <div className="flex flex-wrap gap-1">
            {selected.map((m) => (
              <Badge key={m.name} variant="secondary" className="text-xs flex items-center gap-1">
                {m.name}
                <button onClick={() => onChange(selected.filter((s) => s.name !== m.name))} className="ml-1 hover:bg-secondary-foreground/20 rounded-full p-0.5">
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Doza unui medicament (B-09, 01.01.2027): doza totală și numărul de fiole sunt legate, medicul scrie oricare dintre ele.
 * Cât conține o fiolă vine din listă și se poate schimba. Dedesubt se vede exact ce apare pe fișă.
 */
function DoseFields({ m, patient, onChange }: { m: Med; patient?: PremedPatient; onChange: (m: Med) => void }) {
  const d = premedDose(m, patient);
  const set = (field: "dose" | "unitCount" | "unitType" | "strength") => (v: string) => onChange(editPremed(m, field, v, patient));
  const missing = premedMissing(m, patient);
  const listed = premedUnit(m.name)?.strength;
  const auto = isPerPatient(m) && !d.auto ? premedDose({ ...m, dose: null, unitCount: undefined }, patient) : null;
  const input = "h-8 mt-1";
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm" data-testid="premed-dose">
        {d.unit && (
          <div>
            <Label className="text-xs text-muted-foreground">Doză totală ({unitText(d.unit)})</Label>
            <DecimalInput aria-label={`Doză totală ${m.name}`} value={d.dose ?? ""} onValueChange={set("dose")} className={cn(input, missing && "border-amber-500")} />
          </div>
        )}
        <div>
          <Label className="text-xs text-muted-foreground">Număr de {d.form || "unități"}</Label>
          <DecimalInput aria-label={`Număr de unități ${m.name}`} value={d.count ?? ""} onValueChange={set("unitCount")} className={input} />
        </div>
        <div>
          <Label className="text-xs text-muted-foreground">{r("units.unitType", "Tip unitate")}</Label>
          <select
            aria-label={`Tip unitate ${m.name}`}
            value={d.form}
            onChange={(e) => set("unitType")(e.target.value)}
            className="w-full h-8 mt-1 px-2 rounded-md border border-input bg-background text-sm"
          >
            <option value="">{r("units.selectType", "Selectați tipul")}</option>
            <option value="fiole">{r("units.fiole", "fiole")}</option>
            <option value="comprimate">{r("units.comprimate", "comprimate")}</option>
            <option value="flacoane">{r("units.flacoane", "flacoane")}</option>
            {(!d.unit || d.form === "mg") && <option value="mg">{r("units.mg", "mg")}</option>}
            <option value="ml">{r("units.ml", "ml")}</option>
          </select>
        </div>
        {d.unit && d.form && d.form !== "mg" && (
          <div>
            <Label className="text-xs text-muted-foreground">
              1 {oneForm(d.form)} conține ({unitText(d.unit)})
            </Label>
            <DecimalInput aria-label={`Conținut ${m.name}`} value={d.strength ?? ""} onValueChange={set("strength")} className={input} placeholder="nu se știe" />
          </div>
        )}
      </div>
      {missing ? (
        <p className="text-xs text-amber-700" data-testid="premed-missing">
          Scrieți doza sau numărul de {d.form || "unități"}.{m.dosage ? ` Doza din catalog: ${m.dosage} ${unitText(m.unit)}` : ""}
          {listed && d.form !== "ml" ? `${m.dosage ? ";" : ""} 1 ${oneForm(d.form)} are ${num(listed)} ${unitText(d.unit)}.` : m.dosage ? "." : ""}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground" data-testid="premed-line">
          Pe fișă: <span className="font-medium text-foreground">{premedDoseLine(m, patient)}</span>
        </p>
      )}
      {auto?.dose != null && auto.dose !== d.dose && (
        <button type="button" className="text-xs underline" onClick={() => onChange({ ...m, dose: null, unitCount: undefined })}>
          Folosește doza calculată: {num(auto.dose)} {unitText(auto.unit)} ({m.dosage} {unitText(m.unit)})
        </button>
      )}
    </div>
  );
}

function PevGroups({ selectedAgents, grouping, onGroupingChange, patient }: { selectedAgents: Med[]; grouping: Grouping; onGroupingChange: (g: Grouping) => void; patient?: PremedPatient }) {
  const [g, setG] = useState(grouping);
  useEffect(() => setG(grouping), [grouping]);
  const set = (next: Grouping) => {
    setG(next);
    onGroupingChange(next);
  };
  const errors = g.groups.flatMap((x, i) =>
    x.medications.length === 0 ? [r("solventGroups.validation.emptyPev", `PEV ${i + 1}: No medications assigned`, { pev: i + 1 })] : [],
  );
  const add = () => set({ ...g, groups: [...g.groups, { id: newGroupId(g.groups), solvent: "no-solvent", medications: [], notes: "" }] });
  const remove = (id: string) => set({ ...g, groups: g.groups.filter((x) => x.id !== id) });
  const patch = (id: string, f: (x: PevGroup) => PevGroup) => set({ ...g, groups: g.groups.map((x) => (x.id === id ? f(x) : x)) });
  const addMeds = (id: string, meds: Med[]) => {
    const grp = g.groups.find((x) => x.id === id);
    if (!grp) return;
    const fresh = meds.filter((m) => !grp.medications.some((e) => e.name === m.name)).map((m) => newPremed(m));
    patch(id, (x) => ({ ...x, medications: [...x.medications, ...fresh] }));
  };
  const removeMed = (id: string, name: string) => patch(id, (x) => ({ ...x, medications: x.medications.filter((m) => m.name !== name) }));
  const setMed = (id: string, next: Med) => patch(id, (x) => ({ ...x, medications: x.medications.map((m) => (m.name === next.name ? next : m)) }));

  const medRow = (m: Med, groupId?: string) => (
    <div className="border rounded-md p-3 bg-background transition-all border-border hover:bg-muted/50">
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1">
          <div className="font-medium text-sm">{m.name}</div>
          <div className="text-xs text-muted-foreground">
            {catalogText(m)}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Badge variant="outline" className="text-xs">
            {m.category}
          </Badge>
          {groupId && (
            <Button onClick={() => removeMed(groupId, m.name)} variant="ghost" size="sm" className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive">
              <Trash2 className="h-3 w-3" />
            </Button>
          )}
        </div>
      </div>
      {groupId && <DoseFields m={m} patient={patient} onChange={(next) => setMed(groupId, next)} />}
    </div>
  );
  const unassigned = selectedAgents.filter((a) => !g.groups.some((x) => x.medications.some((m) => m.name === a.name)));

  return (
    <div className="space-y-6">
      <Alert>
        <Beaker className="h-4 w-4" />
        <AlertDescription>{r("solventGroups.description", "Organizați medicamentele în grupuri PEV pentru optimizarea administrării.")}</AlertDescription>
      </Alert>
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="text-lg font-semibold">{r("solventGroups.pevTitle", "Grupuri PEV")}</h3>
          <Button onClick={add} variant="outline" size="sm">
            <Plus className="h-4 w-4 mr-1" />
            {r("solventGroups.addNewPev", "Adaugă PEV nou")}
          </Button>
        </div>
        {g.groups.map((grp, i) => (
          <Card key={grp.id} className="border-2 border-primary/20">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Droplets className="h-4 w-4 text-primary" />
                  {r("solventGroups.pevNumber", "PEV {{number}}", { number: i + 1 })}
                </CardTitle>
                <Button onClick={() => remove(grp.id)} variant="ghost" size="sm" className="h-8 w-8 p-0 text-destructive hover:text-destructive">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">
                  {r("unifiedSelector.solvent", "Solvent")} ({r("solventGroups.optional", "opțional")})
                </Label>
                <Select value={grp.solvent} onValueChange={(v) => patch(grp.id, (x) => ({ ...x, solvent: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder={r("doseCalculator.selectSolvent", "Selectează solventul (opțional)")} />
                  </SelectTrigger>
                  <SelectContent>
                    {SOLVENT_OPTIONS.map((o) => (
                      <SelectItem key={o.key} value={o.value}>
                        {o.key === "noSolvent" ? r("solventGroups.noSolvent", "No solvent") : r(`doseCalculator.solvents.${o.key}`, o.key)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                {grp.medications.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">{r("solventGroups.medications", "Medicamente în grup")}</Label>
                    {grp.medications.map((m) => (
                      <Fragment key={m.name}>{medRow(m, grp.id)}</Fragment>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">{r("solventGroups.addMedications", "Adaugă medicamente")}</Label>
                <MedicationPicker
                  selected={[]}
                  onChange={(m) => addMeds(grp.id, m)}
                  placeholder={r("solventGroups.selectMedsPlaceholder", "Select medications for this PEV...")}
                />
              </div>
              <div className="space-y-2">
                {/* o singură căsuță de observații pe PEV; pe fișă rămâne goală dacă nu se scrie nimic (09.12.2026) */}
                <Label className="text-sm font-medium">Observații (apar pe fișă la acest PEV)</Label>
                <Textarea
                  value={grp.notes || ""}
                  onChange={(e) => patch(grp.id, (x) => ({ ...x, notes: e.target.value }))}
                  placeholder="Opțional. Dacă nu completați, căsuța rămâne goală pe fișă."
                  className="min-h-[60px] text-sm"
                />
              </div>
            </CardContent>
          </Card>
        ))}
        <div className="flex justify-center pt-4">
          <Button onClick={add} variant="outline" size="sm">
            <Plus className="h-4 w-4 mr-1" />
            {r("solventGroups.addNewPev", "Adaugă PEV nou")}
          </Button>
        </div>
      </div>
      {unassigned.length > 0 && (
        <Card className="border-2 border-warning/20">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-warning">
              <TriangleAlert className="h-4 w-4" />
              {r("solventGroups.unassigned", "Medicamente neasignate")} ({unassigned.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {unassigned.map((m) => (
                <div key={m.name} className="flex items-center gap-2 p-2 bg-warning/5 border border-warning/20 rounded-md">
                  <div className="flex-1">
                    <div className="font-medium text-sm">{m.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {m.dosage} {m.route}
                    </div>
                  </div>
                  <Badge variant="outline" className="text-xs border-warning/50">
                    {m.category}
                  </Badge>
                </div>
              ))}
            </div>
            <p className="text-xs text-warning mt-2">{r("solventGroups.unassignedHelp", "Aceste medicamente trebuie să fie asignate la un grup.")}</p>
          </CardContent>
        </Card>
      )}
      {errors.length > 0 && (
        <Alert variant="destructive">
          <TriangleAlert className="h-4 w-4" />
          <AlertDescription>
            <div className="space-y-1">
              <div className="font-medium">{r("solventGroups.validation.title", "Vă rugăm să corectați următoarele probleme:")}</div>
              {errors.map((e, i) => (
                <div key={i} className="text-sm">
                  • {e}
                </div>
              ))}
            </div>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

/**
 * Ce păstrează pagina: lista aleasă (neschimbată aici, ca acum) și gruparea; lista
 * „individual” = medicamentele alese care nu sunt în nicio grupă.
 */
export default function SupportiveSelection({
  selectedAgents = [],
  onSelectionChange,
  groupedPremedications,
  onGroupingChange,
  patient,
}: {
  selectedAgents?: Med[];
  onSelectionChange?: (m: Med[]) => void;
  groupedPremedications?: Grouping;
  onGroupingChange?: (g: Grouping) => void;
  /** suprafața și greutatea fișei, pentru dozele pe m² și pe kg */
  patient?: PremedPatient;
}) {
  const [agents] = useState(selectedAgents);
  const [grouping, setGrouping] = useState<Grouping>(groupedPremedications ?? { groups: [], individual: [] });
  const reported = useRef<Med[] | null>(null);
  useEffect(() => {
    if (reported.current === agents) return;
    reported.current = agents;
    onSelectionChange?.(agents);
  }, [agents, onSelectionChange]);
  useEffect(() => {
    if (groupedPremedications && JSON.stringify(groupedPremedications) !== JSON.stringify(grouping)) setGrouping(groupedPremedications);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupedPremedications]);
  useEffect(() => {
    const individual = agents.filter((a) => !grouping.groups.some((g) => g.medications.some((m) => m.name === a.name)));
    if (JSON.stringify(individual) === JSON.stringify(grouping.individual)) return;
    const next = { ...grouping, individual };
    setGrouping(next);
    onGroupingChange?.(next);
  }, [agents, grouping, onGroupingChange]);
  return (
    <div className="space-y-6">
      <PevGroups
        selectedAgents={agents}
        grouping={grouping}
        patient={patient}
        onGroupingChange={(g) => {
          setGrouping(g);
          onGroupingChange?.(g);
        }}
      />
    </div>
  );
}
