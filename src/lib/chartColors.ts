/** Puente entre tokens HeroUI (CSS custom properties) y Recharts.
 *
 *  Recharts espera strings de color directos (hex / rgb / hsl) para `fill`,
 *  `stroke`, etc. — no lee las clases de Tailwind. HeroUI declara sus
 *  tokens como `--heroui-<nombre>` con valor `H S% L%` (sin `hsl()`) para
 *  que el consumidor use `hsl(var(--heroui-<nombre>))`. Se propagan
 *  automáticamente con el toggle dark/light del `ThemeProvider`, así que
 *  no hace falta re-render manual del chart.
 *
 *  Sólo exponemos lo que necesitamos en `/metrics`. Si un componente
 *  necesita otro token, agregarlo acá — no hardcodear el `hsl(var(...))`
 *  en los charts. */
export const chartColors = {
  primary: "hsl(var(--heroui-primary))",
  success: "hsl(var(--heroui-success))",
  warning: "hsl(var(--heroui-warning))",
  danger: "hsl(var(--heroui-danger))",
  foreground: "hsl(var(--heroui-foreground))",
  muted: "hsl(var(--heroui-default-400))",
  subtle: "hsl(var(--heroui-default-200))",
  track: "hsl(var(--heroui-default-100))",
} as const;

export type ChartColorKey = keyof typeof chartColors;

/** Semaforito reutilizado por bar chart LLM + progress bar de spend.
 *  Umbrales del proyecto ya usados por `LlmUsageView` (Chip color por %). */
export function spendPctColor(pct: number | null | undefined): string {
  if (pct == null) return chartColors.muted;
  if (pct >= 90) return chartColors.danger;
  if (pct >= 70) return chartColors.warning;
  return chartColors.success;
}
