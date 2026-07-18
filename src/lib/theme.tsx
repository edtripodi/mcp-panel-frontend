import { createContext, useContext, useEffect, useState } from "react";
import {
  applyCustomPaletteVars,
  CUSTOM_BASE_COLORS,
  generateCustomPalette,
  type CustomBaseKey,
} from "./customPalette";

export type ThemeMode = "light" | "dark";
export type ThemePalette =
  | "default"
  | "dracula"
  | "polaroid"
  | "solarized"
  | "monokai"
  | "onedark"
  | "naruto"
  | "custom";

/** Nombres de clase que registra `hero.ts`. `default` reutiliza los legacy
 *  `light`/`dark` que ya existían en el proyecto (no rompemos el snapshot
 *  del brand Komodo). El resto sigue el patrón `<palette>-<mode>`. */
function themeClass(palette: ThemePalette, mode: ThemeMode): string {
  if (palette === "default") return mode;
  return `${palette}-${mode}`;
}

const ALL_THEME_CLASSES = [
  "light",
  "dark",
  "dracula-light",
  "dracula-dark",
  "polaroid-light",
  "polaroid-dark",
  "solarized-light",
  "solarized-dark",
  "monokai-light",
  "monokai-dark",
  "onedark-light",
  "onedark-dark",
  "naruto-light",
  "naruto-dark",
  "custom-light",
  "custom-dark",
];

// Clases auxiliares ortogonales a la paleta. Las usa el `@custom-variant
// dark` de styles.css para activar `dark:*` en cualquier tema oscuro.
const MODE_CLASSES = ["is-light", "is-dark"];

interface ThemeCtx {
  /** Modo claro/oscuro efectivo. Retro-compat con el consumo previo. */
  theme: ThemeMode;
  /** Toggle claro↔oscuro (mantiene la paleta actual). Retro-compat. */
  toggle: () => void;
  palette: ThemePalette;
  mode: ThemeMode;
  customBase: CustomBaseKey;
  setPalette: (p: ThemePalette) => void;
  setMode: (m: ThemeMode) => void;
  setCustomBase: (k: CustomBaseKey) => void;
}

const Ctx = createContext<ThemeCtx>({
  theme: "dark",
  toggle: () => {},
  palette: "default",
  mode: "dark",
  customBase: "orange",
  setPalette: () => {},
  setMode: () => {},
  setCustomBase: () => {},
});

export function useThemeMode() {
  return useContext(Ctx);
}

const LS_MODE = "mcp_admin_theme";
const LS_PALETTE = "mcp_admin_theme_palette";
const LS_CUSTOM_BASE = "mcp_admin_theme_custom_base";

const isMode = (v: unknown): v is ThemeMode => v === "light" || v === "dark";
const isPalette = (v: unknown): v is ThemePalette =>
  v === "default" ||
  v === "dracula" ||
  v === "polaroid" ||
  v === "solarized" ||
  v === "monokai" ||
  v === "onedark" ||
  v === "naruto" ||
  v === "custom";
const isCustomBase = (v: unknown): v is CustomBaseKey =>
  typeof v === "string" && CUSTOM_BASE_COLORS.some((c) => c.key === v);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(LS_MODE);
    if (isMode(saved)) return saved;
    return window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  });
  const [palette, setPalette] = useState<ThemePalette>(() => {
    const saved = localStorage.getItem(LS_PALETTE);
    return isPalette(saved) ? saved : "default";
  });
  const [customBase, setCustomBase] = useState<CustomBaseKey>(() => {
    const saved = localStorage.getItem(LS_CUSTOM_BASE);
    return isCustomBase(saved) ? saved : "orange";
  });

  useEffect(() => {
    const cls = themeClass(palette, mode);
    const modeCls = `is-${mode}`;
    const html = document.documentElement;
    const body = document.body;
    [...ALL_THEME_CLASSES, ...MODE_CLASSES].forEach((c) => {
      html.classList.remove(c);
      body.classList.remove(c);
    });
    html.classList.add(cls);
    body.classList.add(cls);
    html.classList.add(modeCls);
    body.classList.add(modeCls);

    if (palette === "custom") {
      const baseHex =
        CUSTOM_BASE_COLORS.find((c) => c.key === customBase)?.hex ?? "#f97316";
      const { vars } = generateCustomPalette(baseHex, mode);
      applyCustomPaletteVars(vars, mode);
    } else {
      applyCustomPaletteVars(null, null);
    }

    localStorage.setItem(LS_MODE, mode);
    localStorage.setItem(LS_PALETTE, palette);
    localStorage.setItem(LS_CUSTOM_BASE, customBase);
  }, [palette, mode, customBase]);

  const toggle = () => setMode((m) => (m === "dark" ? "light" : "dark"));

  return (
    <Ctx.Provider
      value={{
        theme: mode,
        toggle,
        palette,
        mode,
        customBase,
        setPalette,
        setMode,
        setCustomBase,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
