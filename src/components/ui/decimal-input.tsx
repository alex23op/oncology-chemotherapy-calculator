// Câmp pentru numere zecimale (auditul 2, 23.12.2026). Câmpul „number” al browserului pierdea virgula
// când Chrome nu e în română („1,2” devenea 12). Aici se acceptă și virgula, și punctul; în stare
// ajunge mereu numărul cu punct („1.2”). Ce nu e cifră nu se poate tasta.
import * as React from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { normalizeDecimal } from "@/core/text";

type Props = Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: string | number | undefined;
  onValueChange: (value: string) => void;
  /** acceptă minus (reducerea negativă = majorare) */
  allowNegative?: boolean;
};

export const DecimalInput = React.forwardRef<HTMLInputElement, Props>(({ value, onValueChange, allowNegative, onBlur, ...props }, ref) => {
  const [text, setText] = React.useState(value === undefined || value === null ? "" : String(value));
  const outside = value === undefined || value === null ? "" : String(value);
  // textul tastat („72,” sau „1,20”) rămâne cât timp înseamnă același număr cu valoarea din stare
  const mine = normalizeDecimal(text, allowNegative);
  const same = Number(mine === "-" ? 0 : mine || 0) === Number(outside || 0);
  const shown = same ? text : outside;
  return (
    <Input
      ref={ref}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      {...props}
      value={shown}
      onChange={(e) => {
        const clean = e.target.value.replace(allowNegative ? /[^\d.,-]/g : /[^\d.,]/g, "").replace(/(?!^)-/g, "");
        // lipire („1.234,5”): ultimul dintre cele două separatoare e cel zecimal; altă formă neclară
        // („1.234.567”) nu se preia
        const pasted = (e.nativeEvent as InputEvent).inputType === "insertFromPaste" || Math.abs(clean.length - shown.length) > 1;
        // „1.234,” tastat: punctul era separatorul de mii, ca la lipire (01.01.2027; altfel 1234,5 devenea 1.2345)
        const g = /^(-?\d{1,3}(?:([.,])\d{3})+)([.,])(\d*)$/.exec(clean);
        const thousands = !!g && g[2] !== g[3];
        if ((pasted || thousands) && (clean.match(/[.,]/g) || []).length > 1) {
          if (!thousands) {
            toast.error(`Numărul lipit („${e.target.value.trim()}”) nu este clar și nu a fost preluat. Scrieți valoarea.`);
            return;
          }
          const v = g[1].replace(/[.,]/g, "") + "." + g[4];
          setText(v);
          onValueChange(normalizeDecimal(v, allowNegative));
          return;
        }
        // un singur separator zecimal
        const m = /^([^.,]*[.,]?)(.*)$/.exec(clean)!;
        const t = m[1] + m[2].replace(/[.,]/g, "");
        setText(t);
        onValueChange(normalizeDecimal(t, allowNegative));
      }}
      onBlur={(e) => {
        setText(outside);
        onBlur?.(e);
      }}
    />
  );
});
DecimalInput.displayName = "DecimalInput";
