import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePersistence } from "../state/persistence";

/** Butonul „Salvează” al unui pas: salvează formularul imediat și afișează „Salvat ✓ hh:mm”. */
export default function SaveButton({ onSaved, testId, label }: { onSaved?: () => void; testId: string; label?: string }) {
  const { t } = useTranslation();
  const { saveNow } = usePersistence();
  const [at, setAt] = useState<string | null>(null);
  return (
    <div className="flex items-center justify-end gap-2 pt-2">
      {at && (
        <span className="text-xs text-muted-foreground" data-testid={`${testId}-at`}>
          {t("common.savedAt", "Salvat ✓ {{time}}", { time: at })}
        </span>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="flex items-center gap-1"
        data-testid={testId}
        onClick={() => {
          setAt(saveNow());
          try {
            onSaved?.();
          } catch {
            /* salvarea pacientului e opțională; formularul e deja salvat */
          }
          toast.success(t("common.saved", "Salvat"));
        }}
      >
        <Save className="h-4 w-4" />
        {label ?? t("common.save", "Salvează")}
      </Button>
    </div>
  );
}
