import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Info, Settings2, Stethoscope } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useState } from "react";
import { useSmartNav } from "../smartNav";

function NavSettings() {
  const { t } = useTranslation();
  const s = useSmartNav();
  const [open, setOpen] = useState(false);
  const rows: [string, boolean, (v: boolean) => void][] = [
    ["autoCollapse", s.autoCollapseEnabled, s.setAutoCollapseEnabled],
    ["autoJump", s.autoJumpEnabled, s.setAutoJumpEnabled],
    ["calendarFirst", s.calendarFirst, s.setCalendarFirst],
  ];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label="Smart navigation settings">
          <Settings2 className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("smartNav.title")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {rows.map(([k, v, set]) => (
            <div key={k} className="flex items-center justify-between">
              <div>
                <p className="font-medium text-foreground">{t(`smartNav.${k}`)}</p>
                <p className="text-xs text-muted-foreground">{t(`smartNav.${k}Desc`)}</p>
              </div>
              <Switch checked={v} onCheckedChange={(c) => set(!!c)} />
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function Header() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const link = (active: boolean) =>
    `text-sm font-medium px-3 py-1.5 rounded-md ${active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"}`;
  return (
    <header className="border-b bg-card" role="banner">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary rounded-lg" aria-hidden="true">
              <Stethoscope className="h-6 w-6 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground" id="app-title">
                {t("header.title", "Onco-Cal")}
              </h1>
              <p className="text-sm text-muted-foreground" aria-describedby="app-title">
                {t("header.subtitle", "Oncology Dose Calculator")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3" role="group" aria-label="Application settings and status">
            <Badge
              variant="outline"
              className="flex items-center gap-1 border-amber-500 text-amber-700"
              role="status"
              aria-label={t("header.alpha", "Versiune alpha")}
              title={t("header.alphaHint", "Versiune alpha, în testare. Verificați independent toate dozele.")}
            >
              <Info className="h-3 w-3" aria-hidden="true" />
              {t("header.alpha", "Versiune alpha")}
            </Badge>
            <nav className="flex items-center gap-1" aria-label="Navigare">
              <Link to="/" className={link(pathname !== "/programari")}>
                Calculator
              </Link>
              <Link to="/programari" className={link(pathname === "/programari")}>
                Programări
              </Link>
            </nav>
            <NavSettings />
          </div>
        </div>
      </div>
    </header>
  );
}
