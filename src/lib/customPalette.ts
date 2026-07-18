// Generador runtime de paleta monocromática (estilo sepia) a partir de un
// color base. La estrategia: convertir el hex a HSL, y producir todas las
// escalas 50-900 + tokens semánticos con el MISMO hue de base pero con
// distinta saturación y luminosidad. El tema `custom-light`/`custom-dark`
// registrado en `hero.ts` provee el fallback + el `color-scheme`; en
// runtime pisamos los `--heroui-*` con `style.setProperty()` sobre el
// <html>. Las alphas (divider, overlay) las mantiene HeroUI porque las
// tiene bakeadas en `resolved.colors` desde el JSON del tema base.

export type CustomBaseKey =
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "cyan"
  | "blue"
  | "purple"
  | "rose"
  | "coral"
  | "amber"
  | "gold"
  | "lime"
  | "emerald"
  | "teal"
  | "sky"
  | "indigo"
  | "lavender"
  | "fuchsia"
  | "pink"
  | "brown"
  | "slate"
  | "burgundy"
  | "terracotta"
  | "peach"
  | "olive"
  | "jade"
  | "navy"
  | "plum";

export interface CustomBase {
  key: CustomBaseKey;
  label: string;
  hex: string;
}

// Orden por hue HSL ascendente (0°→360°): rojos → naranjas → amarillos →
// verdes → cianes → azules → violetas → magentas → rosas → volvemos a rojos.
export const CUSTOM_BASE_COLORS: readonly CustomBase[] = [
  { key: "red", label: "Rojo", hex: "#ef4444" },
  { key: "terracotta", label: "Terracota", hex: "#c2410c" },
  { key: "brown", label: "Marrón", hex: "#92400e" },
  { key: "orange", label: "Naranja", hex: "#f97316" },
  { key: "peach", label: "Durazno", hex: "#fdba74" },
  { key: "amber", label: "Ámbar", hex: "#f59e0b" },
  { key: "gold", label: "Oro", hex: "#ca8a04" },
  { key: "yellow", label: "Amarillo", hex: "#eab308" },
  { key: "lime", label: "Lima", hex: "#84cc16" },
  { key: "olive", label: "Oliva", hex: "#65a30d" },
  { key: "green", label: "Verde", hex: "#22c55e" },
  { key: "emerald", label: "Esmeralda", hex: "#10b981" },
  { key: "jade", label: "Jade", hex: "#059669" },
  { key: "teal", label: "Turquesa", hex: "#14b8a6" },
  { key: "cyan", label: "Cian", hex: "#06b6d4" },
  { key: "sky", label: "Celeste", hex: "#0ea5e9" },
  { key: "slate", label: "Pizarra", hex: "#64748b" },
  { key: "blue", label: "Azul", hex: "#3b82f6" },
  { key: "navy", label: "Marino", hex: "#1e3a8a" },
  { key: "indigo", label: "Índigo", hex: "#6366f1" },
  { key: "lavender", label: "Lavanda", hex: "#a78bfa" },
  { key: "plum", label: "Ciruela", hex: "#7c3aed" },
  { key: "purple", label: "Violeta", hex: "#a855f7" },
  { key: "fuchsia", label: "Magenta", hex: "#d946ef" },
  { key: "pink", label: "Rosa", hex: "#ec4899" },
  { key: "burgundy", label: "Borgoña", hex: "#881337" },
  { key: "rose", label: "Frambuesa", hex: "#f43f5e" },
  { key: "coral", label: "Coral", hex: "#fb7185" },
] as const;

interface HSL {
  h: number;
  s: number;
  l: number;
}

function hexToHsl(hex: string): HSL {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function hslToHex({ h, s, l }: HSL): string {
  const sN = s / 100;
  const lN = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sN * Math.min(lN, 1 - lN);
  const f = (n: number) => {
    const c = lN - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

const token = ({ h, s, l }: HSL) => `${h} ${s}% ${l}%`;

// Índices de la escala: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]
// Light: 50 es la más clara, 900 la más oscura (HeroUI convention).
// Dark: 50 es la más oscura (fondo profundo), 900 la más clara (highlight).
const LIGHT_L = [97, 92, 84, 72, 58, 46, 36, 26, 16, 8];
const DARK_L = [8, 12, 18, 26, 40, 56, 68, 78, 88, 96];

const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

interface PalettePart {
  vars: Record<string, string>;
  /** Muestras hex para la preview (una por shade). */
  swatches: {
    primary: string[];
    secondary: string[];
    default: string[];
    success: string;
    warning: string;
    danger: string;
    background: string;
    foreground: string;
  };
}

/** Genera las CSS vars + swatches para la preview. */
export function generateCustomPalette(
  baseHex: string,
  mode: "light" | "dark",
): PalettePart {
  const base = hexToHsl(baseHex);
  const scale = mode === "light" ? LIGHT_L : DARK_L;
  const vars: Record<string, string> = {};

  const primaryS = Math.max(base.s, 55);
  const primarySwatches: string[] = [];
  SHADES.forEach((sh, i) => {
    const hsl = { h: base.h, s: primaryS, l: scale[i] };
    vars[`--heroui-primary-${sh}`] = token(hsl);
    primarySwatches.push(hslToHex(hsl));
  });
  const primaryDefaultIdx = mode === "light" ? 5 : 4;
  vars["--heroui-primary"] = token({
    h: base.h,
    s: primaryS,
    l: scale[primaryDefaultIdx],
  });
  vars["--heroui-primary-foreground"] = token({
    h: base.h,
    s: 15,
    l: mode === "light" ? 98 : 8,
  });

  const secH = (base.h + 40) % 360;
  const secS = Math.max(base.s - 10, 45);
  const secondarySwatches: string[] = [];
  SHADES.forEach((sh, i) => {
    const hsl = { h: secH, s: secS, l: scale[i] };
    vars[`--heroui-secondary-${sh}`] = token(hsl);
    secondarySwatches.push(hslToHex(hsl));
  });
  vars["--heroui-secondary"] = token({
    h: secH,
    s: secS,
    l: scale[primaryDefaultIdx],
  });
  vars["--heroui-secondary-foreground"] = token({
    h: secH,
    s: 15,
    l: mode === "light" ? 98 : 8,
  });

  const defaultS = 12;
  const defaultSwatches: string[] = [];
  SHADES.forEach((sh, i) => {
    const hsl = { h: base.h, s: defaultS, l: scale[i] };
    vars[`--heroui-default-${sh}`] = token(hsl);
    defaultSwatches.push(hslToHex(hsl));
  });
  vars["--heroui-default"] = token({ h: base.h, s: defaultS, l: scale[2] });
  vars["--heroui-default-foreground"] = token({
    h: base.h,
    s: defaultS + 8,
    l: mode === "light" ? 12 : 95,
  });

  const bgHsl = {
    h: base.h,
    s: defaultS,
    l: mode === "light" ? 97 : 6,
  };
  const fgHsl = {
    h: base.h,
    s: defaultS + 5,
    l: mode === "light" ? 12 : 95,
  };
  vars["--heroui-background"] = token(bgHsl);
  vars["--heroui-foreground"] = token(fgHsl);

  const contentLs = mode === "light" ? [100, 96, 92, 84] : [9, 12, 16, 22];
  contentLs.forEach((l, idx) => {
    const n = idx + 1;
    vars[`--heroui-content${n}`] = token({ h: base.h, s: defaultS, l });
    vars[`--heroui-content${n}-foreground`] = token({
      h: base.h,
      s: defaultS,
      l: mode === "light" ? 15 : 92,
    });
  });

  vars["--heroui-divider"] = token({
    h: base.h,
    s: defaultS + 20,
    l: mode === "light" ? 40 : 65,
  });
  vars["--heroui-overlay"] = token({ h: base.h, s: 20, l: 5 });
  vars["--heroui-focus"] = vars["--heroui-primary"];

  const blendedHue = (targetH: number) =>
    Math.round((targetH + base.h) / 2) % 360;
  const semantics: Record<
    "success" | "warning" | "danger",
    { h: number; s: number }
  > = {
    success: { h: blendedHue(140), s: 45 },
    warning: { h: blendedHue(45), s: 60 },
    danger: { h: blendedHue(0), s: 55 },
  };
  const swatches = {
    primary: primarySwatches,
    secondary: secondarySwatches,
    default: defaultSwatches,
    success: "",
    warning: "",
    danger: "",
    background: hslToHex(bgHsl),
    foreground: hslToHex(fgHsl),
  } as PalettePart["swatches"];
  (["success", "warning", "danger"] as const).forEach((name) => {
    const conf = semantics[name];
    SHADES.forEach((sh, i) => {
      vars[`--heroui-${name}-${sh}`] = token({
        h: conf.h,
        s: conf.s,
        l: scale[i],
      });
    });
    const defL = scale[primaryDefaultIdx];
    vars[`--heroui-${name}`] = token({ h: conf.h, s: conf.s, l: defL });
    vars[`--heroui-${name}-foreground`] = token({
      h: conf.h,
      s: 15,
      l: mode === "light" ? 98 : 8,
    });
    swatches[name] = hslToHex({ h: conf.h, s: conf.s, l: defL });
  });

  return { vars, swatches };
}

const STYLE_ID = "mcp-custom-theme-vars";

/** Aplica (o limpia) las CSS vars del tema personalizable inyectando un
 *  `<style>` en `<head>`. Necesitamos misma especificidad que el bloque
 *  `.custom-<mode>` que genera HeroUI en build-time (una clase), pero
 *  ordenado DESPUÉS en la cascada — por eso lo appendemos al final del
 *  `<head>`. Overrides con `!important` para blindarnos ante reglas de
 *  utilidades que también tocan `--heroui-*`. */
export function applyCustomPaletteVars(
  vars: Record<string, string> | null,
  mode: "light" | "dark" | null,
): void {
  const existing = document.getElementById(STYLE_ID);
  if (!vars || !mode) {
    if (existing) existing.remove();
    return;
  }
  const decls = Object.entries(vars)
    .map(([k, v]) => `  ${k}: ${v} !important;`)
    .join("\n");
  const css = `.custom-${mode}, [data-theme="custom-${mode}"] {\n${decls}\n}`;
  const el =
    (existing as HTMLStyleElement | null) ??
    document.createElement("style");
  el.id = STYLE_ID;
  el.textContent = css;
  if (!existing) document.head.appendChild(el);
}
