// Presets del selector de ventanas cortas. Hermano de
// `SelectorRangoFechas/utils/calendar.ts`, pero con la unidad que necesita
// una consola de runtime: minutos y horas en vez de días, semanas y meses.

export type RangoHorasKey = "15m" | "1h" | "6h" | "24h" | "7d" | "custom";

export interface OpcionRangoHoras {
  id: RangoHorasKey;
  label: string;
}

export const OPCIONES_RANGO_HORAS: OpcionRangoHoras[] = [
  { id: "15m", label: "Últimos 15 minutos" },
  { id: "1h", label: "Última hora" },
  { id: "6h", label: "Últimas 6 horas" },
  { id: "24h", label: "Últimas 24 horas" },
  { id: "7d", label: "Últimos 7 días" },
  { id: "custom", label: "Personalizado" },
];

/** Ventana en ms de cada preset relativo. `custom` no tiene ventana fija. */
export const RANGO_HORAS_WINDOW_MS: Record<
  Exclude<RangoHorasKey, "custom">,
  number
> = {
  "15m": 15 * 60_000,
  "1h": 60 * 60_000,
  "6h": 6 * 60 * 60_000,
  "24h": 24 * 60 * 60_000,
  "7d": 7 * 24 * 60 * 60_000,
};

export const RANGO_HORAS_LABELS: Record<RangoHorasKey, string> = {
  "15m": "15 minutos",
  "1h": "1 hora",
  "6h": "6 horas",
  "24h": "24 horas",
  "7d": "7 días",
  custom: "Personalizado",
};

/** Rango absoluto de un preset relativo, contra el ancla que pase el caller
 *  (normalmente el momento en que la vista se montó o se recargó).
 *
 *  `hasta` va vacío a propósito: la ventana es abierta hacia el presente, que
 *  es lo que una consola quiere. `custom` devuelve `null` — ese rango lo fija
 *  el usuario. */
export function calcularRangoHoras(
  key: RangoHorasKey,
  anchorMs: number,
): { desde: string; hasta: string } | null {
  if (key === "custom") return null;
  return {
    desde: new Date(anchorMs - RANGO_HORAS_WINDOW_MS[key]).toISOString(),
    hasta: "",
  };
}

/** `dd/mm HH:mm` en horario de Argentina — el trigger del selector cuando el
 *  rango es personalizado. */
const TRIGGER_FORMATTER = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "America/Argentina/Buenos_Aires",
});

export function formatearRangoVisual(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return TRIGGER_FORMATTER.format(d);
}
