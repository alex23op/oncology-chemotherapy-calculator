import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

// Navigation preferences (header settings dialog), kept in localStorage as before.
const KEY = "smartNavSettings";
interface SmartNav {
  autoCollapseEnabled: boolean;
  autoJumpEnabled: boolean;
  calendarFirst: boolean;
  setAutoCollapseEnabled: (v: boolean) => void;
  setAutoJumpEnabled: (v: boolean) => void;
  setCalendarFirst: (v: boolean) => void;
}
const Ctx = createContext<SmartNav>({
  autoCollapseEnabled: true,
  autoJumpEnabled: true,
  calendarFirst: false,
  setAutoCollapseEnabled: () => {},
  setAutoJumpEnabled: () => {},
  setCalendarFirst: () => {},
});

export function SmartNavProvider({ children }: { children: ReactNode }) {
  const [autoCollapseEnabled, setAutoCollapseEnabled] = useState(true);
  const [autoJumpEnabled, setAutoJumpEnabled] = useState(true);
  const [calendarFirst, setCalendarFirst] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const c = JSON.parse(raw);
        if (typeof c.autoCollapseEnabled == "boolean") setAutoCollapseEnabled(c.autoCollapseEnabled);
        if (typeof c.autoJumpEnabled == "boolean") setAutoJumpEnabled(c.autoJumpEnabled);
        if (typeof c.calendarFirst == "boolean") setCalendarFirst(c.calendarFirst);
      }
    } catch {
      /* keep defaults */
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ autoCollapseEnabled, autoJumpEnabled, calendarFirst }));
    } catch {
      /* storage unavailable */
    }
  }, [autoCollapseEnabled, autoJumpEnabled, calendarFirst]);
  const value = useMemo(
    () => ({ autoCollapseEnabled, autoJumpEnabled, calendarFirst, setAutoCollapseEnabled, setAutoJumpEnabled, setCalendarFirst }),
    [autoCollapseEnabled, autoJumpEnabled, calendarFirst],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useSmartNav = () => useContext(Ctx);
