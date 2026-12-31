// Pasul 3, cardul „Risc emetogen”, ca în versiunea actuală. Textele clinice (nivelurile,
// descrierile, intervalele, notele) se afișează prin traducerile verificate (tabelul 1c,
// 05.12.2026); un text fără traducere aprobată se afișează în original.
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { CircleCheckBig, Clock, Info, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { clinicalText, drugDisplayName } from "@/core/data";
import { schemeDoseText } from "@/core/sheetView";
import { classifyEmetogenicRisk, RISK_LEVELS, type RiskLevel } from "@/core/emetogenic";
import type { Drug } from "@/core/types";

const icon = (l: RiskLevel) =>
  l === "high" ? (
    <TriangleAlert className="h-4 w-4 text-red-500" />
  ) : l === "moderate" ? (
    <TriangleAlert className="h-4 w-4 text-orange-500" />
  ) : l === "low" ? (
    <Info className="h-4 w-4 text-blue-500" />
  ) : (
    <CircleCheckBig className="h-4 w-4 text-green-500" />
  );
const variant = (l: RiskLevel) => (l === "high" ? "destructive" : l === "moderate" ? "secondary" : l === "low" ? "outline" : "default");
const border = (l: RiskLevel) =>
  l === "high"
    ? "border-l-red-500 bg-red-50"
    : l === "moderate"
      ? "border-l-orange-500 bg-orange-50"
      : l === "low"
        ? "border-l-blue-500 bg-blue-50"
        : "border-l-green-500 bg-green-50";
const levelLabel = (l: RiskLevel) => clinicalText("riskLevels", l.toUpperCase());
const text = (s: string | undefined) => clinicalText("riskTexts", s);
/** Nota medicamentului: nota de bază tradusă, plus sufixul pragului de doză (tradus doar după aprobare). */
const riskNote = (d: { notes?: string; baseNotes?: string; doseThreshold?: { threshold: number; unit: string } }) => {
  if (!d.doseThreshold) return text(d.notes);
  const t = d.doseThreshold;
  const tpl = text("(Dose ≥{{threshold}}{{unit}})");
  const suffix = tpl === "(Dose ≥{{threshold}}{{unit}})" ? `(Dose ≥${t.threshold}${t.unit})` : tpl.replace("{{threshold}}", String(t.threshold)).replace("{{unit}}", t.unit);
  return [d.baseNotes ? text(d.baseNotes) : "", suffix].filter(Boolean).join(" ");
};

export default function RiskCard({ drugs, onRiskLevelChange }: { drugs: Drug[]; onRiskLevelChange?: (l: RiskLevel) => void }) {
  const { t } = useTranslation();
  const r = useMemo(() => classifyEmetogenicRisk(drugs), [drugs]);
  useEffect(() => {
    onRiskLevelChange?.(r.overallRisk);
  }, [r.overallRisk, onRiskLevelChange]);
  const info = RISK_LEVELS[r.overallRisk];
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {icon(r.overallRisk)}
          {t("emetogenicRiskClassifier.title")}
        </CardTitle>
        <CardDescription>{t("emetogenicRiskClassifier.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <Alert className={`border-l-4 ${border(r.overallRisk)}`}>
          <AlertDescription>
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold">{t("emetogenicRiskClassifier.overall")} </span>
              <Badge variant={variant(r.overallRisk)} className="text-sm">
                {levelLabel(r.overallRisk)} ({info.risk})
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground mb-3">{text(info.description)}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="flex items-center gap-2">
                <Clock className="h-3 w-3" />
                <span className="font-medium">{t("emetogenicRiskClassifier.acute")}</span>
                <span>{text(info.timeframe.acute)}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-3 w-3" />
                <span className="font-medium">{t("emetogenicRiskClassifier.delayed")}</span>
                <span>{text(info.timeframe.delayed)}</span>
              </div>
            </div>
          </AlertDescription>
        </Alert>
        <Separator />
        <div>
          <h4 className="font-semibold mb-3">{t("emetogenicRiskClassifier.individual")}</h4>
          <div className="space-y-2">
            {r.drugRisks.map((d, i) => (
              <div key={i} className="flex items-center justify-between p-3 border rounded-lg">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium">{drugDisplayName(d.drug.name)}</span>
                    <span className="text-sm text-muted-foreground">
                      {schemeDoseText(d.drug.dosage, d.drug.unit)}
                    </span>
                  </div>
                  {d.notes && <p className="text-xs text-muted-foreground">{riskNote(d)}</p>}
                </div>
                <Badge variant={variant(d.riskLevel)} className="text-xs">
                  {levelLabel(d.riskLevel)}
                </Badge>
              </div>
            ))}
          </div>
        </div>
        <Alert>
          <Info className="h-4 w-4" />
          <AlertDescription className="text-sm">
            <strong>{t("emetogenicRiskClassifier.guidelinesTitle")}</strong> {t("emetogenicRiskClassifier.guidelinesBody")}
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
}
