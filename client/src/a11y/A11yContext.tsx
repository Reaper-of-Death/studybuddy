import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type A11yMode = "default" | "high-contrast" | "colorblind";

type A11yContextValue = {
  mode: A11yMode;
  setMode: (m: A11yMode) => void;
};

const A11yContext = createContext<A11yContextValue | null>(null);

const STORAGE_KEY = "studybuddy_a11y";

export function A11yProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<A11yMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "high-contrast" || saved === "colorblind") return saved;
    return "default";
  });

  useEffect(() => {
    const root = document.documentElement;
    if (mode === "default") {
      root.removeAttribute("data-a11y");
    } else {
      root.setAttribute("data-a11y", mode);
    }
    localStorage.setItem(STORAGE_KEY, mode);
  }, [mode]);

  const setMode = (m: A11yMode) => setModeState(m);

  return <A11yContext.Provider value={{ mode, setMode }}>{children}</A11yContext.Provider>;
}

export function useA11y() {
  const ctx = useContext(A11yContext);
  if (!ctx) throw new Error("useA11y must be used inside A11yProvider");
  return ctx;
}