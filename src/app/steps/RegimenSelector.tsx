// Pasul 2 – „Selectare regim”: tipurile de cancer, subcategoriile, căutarea, schemele
// favorite și cardurile schemelor, ca în versiunea actuală. Textele din date se afișează
// prin traducerile verificate (numele medicamentelor, ziua, tipul și subtipul de cancer).
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Search, Star, StarOff, Stethoscope } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CANCER_TYPES, clinicalText, drugDisplayName } from "@/core/data";
import { unitText } from "@/core/sheetView";
import type { Regimen } from "@/core/types";

const FAVORITES_KEY = "chemo-app-favorite-regimens";

/**
 * O22: câteva texte din dicționar folosesc „{term}” în loc de „{{term}}”, iar versiunea
 * actuală le afișează ca atare. Aici se completează și forma cu o singură acoladă.
 */
const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
const WITH_SUBTYPES = new Set(["gyn-all", "lung-all", "gu-all", "gi-all"]);

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyRegimen = Regimen & Record<string, any>;

const RegimenCard = memo(function RegimenCard({
  regimen,
  onSelect,
  isFavorite,
  onToggleFavorite,
  t,
}: {
  regimen: AnyRegimen;
  onSelect: (r: AnyRegimen) => void;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  t: TFunction;
}) {
  const select = useCallback(() => onSelect(regimen), [onSelect, regimen]);
  const toggle = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onToggleFavorite(regimen.id);
    },
    [onToggleFavorite, regimen.id],
  );
  return (
    <div
      className="p-3 border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer"
      onClick={select}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          select();
        }
      }}
      aria-label={`Selectează schema ${regimen.name}`}
    >
      <div className="flex justify-between items-start">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h4 className="font-medium text-sm">{regimen.name}</h4>
            {isFavorite && <Star className="h-3 w-3 text-yellow-500 fill-current" />}
          </div>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{clinicalText("regimenDescriptions", regimen.description)}</p>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs">
                <p>{clinicalText("regimenDescriptions", regimen.description)}</p>
                {regimen.biomarkerRequirements && (
                  <div className="mt-2">
                    <p className="font-semibold text-xs">Biomarkeri necesari:</p>
                    {regimen.biomarkerRequirements.map((b: any, i: number) => (
                      <p key={i} className="text-xs">
                        {clinicalText("biomarkerNames", b.name)}: {clinicalText("biomarkerStatus", b.status)}
                      </p>
                    ))}
                  </div>
                )}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <div className="flex items-center gap-1 mt-2">
            <Badge
              variant={regimen.category === "metastatic" ? "destructive" : regimen.category === "neoadjuvant" ? "default" : "secondary"}
              className="text-xs"
            >
              {t(`cancerSelector.categories.${regimen.category}`, regimen.category)}
            </Badge>
            {regimen.lineOfTherapy && (
              <Badge variant="outline" className="text-xs">
                {clinicalText("linesOfTherapy", regimen.lineOfTherapy)}
              </Badge>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 ml-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={toggle}
            className="p-1 h-auto"
            aria-label={isFavorite ? "Scoate de la favorite" : "Adaugă la favorite"}
          >
            {isFavorite ? <Star className="h-4 w-4 text-yellow-500 fill-current" /> : <StarOff className="h-4 w-4 text-muted-foreground" />}
          </Button>
          <Button size="sm" onClick={select} className="ml-2" aria-label={`Calculează dozele pentru ${regimen.name}`}>
            {t("cancerSelector.meta.calculateDoses")}
          </Button>
        </div>
      </div>
      <div className="mt-2">
        <p className="text-xs font-medium text-muted-foreground mb-1">{t("cancerSelector.meta.drugs")}:</p>
        <div className="flex flex-wrap gap-1">
          {regimen.drugs.slice(0, 3).map((d, i) => (
            <Badge key={i} variant="outline" className="text-xs">
              {drugDisplayName(d.name)} {d.dosage} {unitText(d.unit)}
              {d.day && ` (${clinicalText("days", d.day)})`}
            </Badge>
          ))}
          {regimen.drugs.length > 3 && (
            <Badge variant="outline" className="text-xs">
              +{regimen.drugs.length - 3} altele
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
});

function loadFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

export default function RegimenSelector({ onRegimenSelect }: { onRegimenSelect: (r: AnyRegimen) => void }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [subtype, setSubtype] = useState("all");
  const [favorites, setFavorites] = useState<Set<string>>(loadFavorites);

  // Căutarea găsește atât textul din date (engleză), cât și cel afișat (română).
  const cancers = useMemo(() => {
    const q = query.toLowerCase();
    return CANCER_TYPES.filter(
      (c) => c.name.toLowerCase().includes(q) || String(c.category).toLowerCase().includes(q) || clinicalText("cancerTypes", c.name).toLowerCase().includes(q) || clinicalText("categories", String(c.category)).toLowerCase().includes(q),
    );
  }, [query]);
  // Ca acum: la prima afișare apare „Se încarcă tipurile de cancer...”.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const regimensOf = useCallback((c: (typeof CANCER_TYPES)[number], sub: string, q: string): AnyRegimen[] => {
    // schemele ascunse (dubluri, indicații retrase; release 2) nu apar în listă
    let list = (c.regimens as AnyRegimen[]).filter((r) => !r.hidden);
    if (WITH_SUBTYPES.has(c.id) && sub !== "all") list = list.filter((r) => r.subtype === sub);
    if (q.trim() && sub !== "all") {
      const s = q.toLowerCase();
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(s) ||
          r.description.toLowerCase().includes(s) ||
          clinicalText("regimenDescriptions", r.description).toLowerCase().includes(s) ||
          r.drugs.some((d) => d.name.toLowerCase().includes(s) || drugDisplayName(d.name).toLowerCase().includes(s)),
      );
    }
    return list;
  }, []);
  const subtypesOf = (c: (typeof CANCER_TYPES)[number]) => [...new Set((c.regimens as AnyRegimen[]).filter((r) => !r.hidden).map((r) => r.subtype))].filter(Boolean) as string[];
  const subtypeLabel = (s: string) => (s === "all" ? t("cancerSelector.subcategories.all") : clinicalText("subtypes", s));

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify([...next]));
      } catch {
        /* favoritele nu sunt esențiale */
      }
      return next;
    });
  }, []);
  const toggleCancer = useCallback(
    (id: string) => {
      setOpenId(openId === id ? null : id);
      setSubtype("all");
      setTerm("");
    },
    [openId],
  );
  // Căutarea din subcategorie se aplică la 300 ms după ultima tastă.
  const debounce = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(debounce.current), []);
  const typeTerm = (v: string) => {
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => setTerm(v), 300);
  };
  const changeSubtype = useCallback((v: string) => {
    setSubtype(v);
    setTerm("");
  }, []);

  // Fără rezultate la căutarea într-o subcategorie: un mesaj, o dată pentru fiecare căutare
  // (D6: acum mesajul se repetă la fiecare redesenare a listei goale).
  const open = cancers.find((c) => c.id === openId);
  const openList = open ? regimensOf(open, subtype, term) : [];
  useEffect(() => {
    if (!open || openList.length > 0 || !term.trim() || subtype === "all") return;
    const id = setTimeout(
      () => toast.error(fill(t("cancerSelector.noResults", 'No regimens found for "{term}" in {subcategory}'), { term, subcategory: subtypeLabel(subtype) })),
      100,
    );
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, subtype, term, openList.length]);

  if (!ready)
    return (
      <Card className="w-full">
        <CardContent className="py-8">
          <div className="text-center text-muted-foreground">{t("cancerSelector.loading", "Loading cancer types...")}</div>
        </CardContent>
      </Card>
    );
  return (
    <Card className="w-full">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-primary">
          <Stethoscope className="h-5 w-5" />
          {t("cancerSelector.title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="global-search">{t("cancerSelector.searchLabel")}</Label>
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              id="global-search"
              placeholder={t("cancerSelector.searchPlaceholder")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-10"
              aria-describedby="global-search-help"
            />
            <div id="global-search-help" className="sr-only">
              {t("cancerSelector.globalSearchHelp", "Search for cancer types and categories")}
            </div>
          </div>
        </div>
        <div className="space-y-3">
          {cancers.map((c) => (
            <div key={c.id} className="border rounded-lg p-4">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h3 className="font-semibold text-foreground">{clinicalText("cancerTypes", c.name)}</h3>
                  <Badge variant="secondary" className="mt-1">
                    {clinicalText("categories", String(c.category))}
                  </Badge>
                </div>
                <Button
                  variant={openId === c.id ? "default" : "outline"}
                  size="sm"
                  onClick={() => toggleCancer(c.id)}
                  aria-expanded={openId === c.id}
                  aria-controls={`cancer-${c.id}-content`}
                >
                  {openId === c.id ? t("cancerSelector.selected") : t("cancerSelector.select")}
                </Button>
              </div>
              {openId === c.id && (
                <div id={`cancer-${c.id}-content`} className="mt-4 space-y-3" role="region" aria-label={`Schemele pentru ${clinicalText("cancerTypes", c.name)}`}>
                  {WITH_SUBTYPES.has(c.id) && (
                    <div className="mb-4">
                      <Label htmlFor={`subtype-${c.id}`} className="text-sm font-medium">
                        {t("cancerSelector.subcategory")}:
                      </Label>
                      <Select value={subtype} onValueChange={changeSubtype}>
                        <SelectTrigger id={`subtype-${c.id}`} className="mt-1">
                          <SelectValue placeholder={t("cancerSelector.subcategoryPlaceholder")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">{t("cancerSelector.subcategories.all")}</SelectItem>
                          {subtypesOf(c).map((s) => (
                            <SelectItem key={s} value={s}>
                              {subtypeLabel(s)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  {subtype !== "all" && (
                    <div className="mb-4">
                      <Label htmlFor={`contextual-search-${c.id}`} className="text-sm font-medium">
                        {fill(t("cancerSelector.contextualSearch", "Search in {subcategory}"), { subcategory: subtypeLabel(subtype) })}:
                      </Label>
                      <div className="relative mt-1">
                        <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id={`contextual-search-${c.id}`}
                          placeholder={t("cancerSelector.contextualSearchPlaceholder", "Search by regimen name or drug (e.g., Oxaliplatin, mFOLFOX6)")}
                          onChange={(e) => typeTerm(e.target.value)}
                          className="pl-10"
                          aria-label={fill(t("cancerSelector.contextualSearchAria", "Search regimens by name or drug in {subcategory}"), { subcategory: subtypeLabel(subtype) })}
                          aria-describedby={`contextual-search-help-${c.id}`}
                        />
                        <div id={`contextual-search-help-${c.id}`} className="sr-only">
                          {t("cancerSelector.contextualSearchHelp", "Search for regimens by name or drug within the selected subcategory")}
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {openList.map((r) => (
                      <RegimenCard key={r.id} regimen={r} onSelect={onRegimenSelect} isFavorite={favorites.has(r.id)} onToggleFavorite={toggleFavorite} t={t} />
                    ))}
                    {openList.length === 0 && (
                      <div className="text-center py-4 text-muted-foreground text-sm">
                        {term.trim() && subtype !== "all"
                          ? fill(t("cancerSelector.noSearchResults", 'No regimens found for "{term}" in {subcategory}'), { term, subcategory: subtypeLabel(subtype) })
                          : t("cancerSelector.meta.noRegimens", "No regimens available")}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        {cancers.length === 0 && <div className="text-center py-8 text-muted-foreground">{t("cancerSelector.meta.noResults")}</div>}
      </CardContent>
    </Card>
  );
}
