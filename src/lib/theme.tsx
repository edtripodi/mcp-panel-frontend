import { createContext, useContext, useEffect, useState } from "react";

type Theme = "light" | "dark";

interface ThemeCtx {
  theme: Theme;
  toggle: () => void;
}

const THEME_KEY = "mcp_admin_theme";
const Ctx = createContext<ThemeCtx>({ theme: "dark", toggle: () => {} });

export function useThemeMode() { return useContext(Ctx); }

/** Persiste la preferencia del user en localStorage. Aplica la clase
 *  `dark` o `light` al <html> — HeroUI/Tailwind reaccionan al toque. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
    // Default = preferencia del sistema operativo.
    return window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light" : "dark";
  });

  useEffect(() => {
    document.documentElement.classList.remove("light", "dark");
    document.documentElement.classList.add(theme);
    document.body.classList.remove("light", "dark");
    document.body.classList.add(theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const toggle = () => setTheme((t) => (t === "dark" ? "light" : "dark"));
  return <Ctx.Provider value={{ theme, toggle }}>{children}</Ctx.Provider>;
}
