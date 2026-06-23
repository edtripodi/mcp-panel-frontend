// Cálculos de escala temporal para el Gantt de sprints. Trabajamos con
// días enteros como unidad mínima — las marcas horarias del backend se
// truncan al día en zona ARG para alinear barras con la grilla visual.

export type GanttGranularity = "day" | "week" | "month";

export interface GanttRange {
  /** Comienzo del rango visible (inclusive, ARG midnight). */
  startMs: number;
  /** Fin del rango visible (exclusive, ARG midnight). */
  endMs: number;
  /** Total de días en el rango. */
  totalDays: number;
  /** Ancho de un día en pixels para la granularidad activa. */
  pxPerDay: number;
  /** Ancho total del timeline en pixels (`totalDays * pxPerDay`). */
  totalWidthPx: number;
  granularity: GanttGranularity;
}

export interface GanttTick {
  /** Posición izquierda (px) dentro del timeline. */
  leftPx: number;
  /** Ancho (px) del tick. */
  widthPx: number;
  /** Texto principal del tick (día / nro de semana / mes). */
  label: string;
  /** Clave única para React keys. */
  key: string;
  /** True si el tick contiene el día de hoy. */
  isToday: boolean;
}

export interface GanttMonthBand {
  leftPx: number;
  widthPx: number;
  label: string;
  key: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
// Argentina = UTC-3, sin DST. Para convertir "ARG-midnight del día N" a UTC
// hay que SUMAR 3 h: 00:00 ARG = 03:00 UTC.
const ARG_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Trunca un timestamp a las 00:00 ARG de ese día, expresado en millis UTC. */
function floorToArgDayMs(ms: number): number {
  // Llevamos el UTC ms al "ARG local ms" restando 3h. Floor a día. Volvemos
  // a UTC sumando 3h.
  const argLocalMs = ms - ARG_OFFSET_MS;
  const argDayStart = Math.floor(argLocalMs / DAY_MS) * DAY_MS;
  return argDayStart + ARG_OFFSET_MS;
}

/** Devuelve UTC-ms de "00:00 ARG del 1° del mes dado". */
function argMonthStartUtcMs(year: number, monthIdx: number): number {
  // Date.UTC(...) = 00:00 UTC del 1°. 00:00 ARG = 03:00 UTC → sumar 3h.
  return Date.UTC(year, monthIdx, 1) + ARG_OFFSET_MS;
}

/** year/month en hora ARG para un ms UTC dado. */
function argYearMonth(ms: number): { year: number; month: number } {
  const argLocal = new Date(ms - ARG_OFFSET_MS);
  return {
    year: argLocal.getUTCFullYear(),
    month: argLocal.getUTCMonth(),
  };
}

/** Día de la semana en hora ARG (0=domingo … 6=sábado) para un ms UTC. */
function argDayOfWeek(ms: number): number {
  return new Date(ms - ARG_OFFSET_MS).getUTCDay();
}

function parseIsoToMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : t;
}

/** Cantidad de días entre dos timestamps (ambos truncados a midnight ARG). */
function diffDays(aMs: number, bMs: number): number {
  return Math.round((bMs - aMs) / DAY_MS);
}

const PX_PER_DAY: Record<GanttGranularity, number> = {
  day: 36,
  week: 9,
  month: 3,
};

/** Decide la granularidad óptima en función del span total de los sprints. */
export function autoGranularity(spanDays: number): GanttGranularity {
  if (spanDays <= 75) return "day";
  if (spanDays <= 365) return "week";
  return "month";
}

export interface SprintRangeInput {
  starts_at: string;
  ends_at: string;
}

// Cap defensivo: si la data viene corrupta (ej. ends_at en año 9999) no
// queremos renderizar millones de divs. El cap se aplica recortando el
// rango total a ~5 años centrados en hoy.
const MAX_TOTAL_DAYS = 365 * 5;

/** Construye el rango visible alineado a límites legibles (día/semana/mes)
 *  con un poco de padding a cada lado. */
export function buildGanttRange(
  sprints: SprintRangeInput[],
  granularity: GanttGranularity,
  nowMs: number = Date.now(),
): GanttRange {
  const starts: number[] = [];
  const ends: number[] = [];
  for (const s of sprints) {
    const a = parseIsoToMs(s.starts_at);
    const b = parseIsoToMs(s.ends_at);
    if (a !== null) starts.push(a);
    if (b !== null) ends.push(b);
  }
  // Fallback si no hay datos: ventana de ±15 días alrededor de hoy.
  const minMs = starts.length ? Math.min(...starts) : nowMs - 15 * DAY_MS;
  const maxMs = ends.length ? Math.max(...ends) : nowMs + 15 * DAY_MS;

  // Asegurar que "hoy" entre dentro del rango.
  const minWithToday = Math.min(minMs, nowMs);
  const maxWithToday = Math.max(maxMs, nowMs);

  // Garantizar suficiente "futuro" después de hoy como para poder ubicar
  // hoy al borde izquierdo del viewport (estimación generosa por escala).
  const minFutureDays =
    granularity === "day" ? 60 : granularity === "week" ? 180 : 365;
  const maxWithFuture = Math.max(maxWithToday, nowMs + minFutureDays * DAY_MS);

  const padDaysEachSide =
    granularity === "day" ? 3 : granularity === "week" ? 7 : 30;
  const paddedStart = minWithToday - padDaysEachSide * DAY_MS;
  const paddedEnd = maxWithFuture + padDaysEachSide * DAY_MS;

  // Cap: si el span excede MAX_TOTAL_DAYS recortamos manteniendo "hoy"
  // dentro del rango visible.
  const spanDays = (paddedEnd - paddedStart) / DAY_MS;
  let clampedStart = paddedStart;
  let clampedEnd = paddedEnd;
  if (spanDays > MAX_TOTAL_DAYS) {
    const half = (MAX_TOTAL_DAYS / 2) * DAY_MS;
    clampedStart = Math.max(paddedStart, nowMs - half);
    clampedEnd = Math.min(paddedEnd, nowMs + half);
  }

  const startMs = alignStart(clampedStart, granularity);
  const endMs = alignEnd(clampedEnd, granularity);

  const totalDays = Math.max(diffDays(startMs, endMs), 1);
  const pxPerDay = PX_PER_DAY[granularity];

  return {
    startMs,
    endMs,
    totalDays,
    pxPerDay,
    totalWidthPx: totalDays * pxPerDay,
    granularity,
  };
}

function alignStart(ms: number, g: GanttGranularity): number {
  const dayStart = floorToArgDayMs(ms);
  if (g === "day") return dayStart;
  if (g === "week") {
    // Alinear a lunes (ISO) en hora ARG.
    const dow = (argDayOfWeek(dayStart) + 6) % 7; // 0=lunes
    return dayStart - dow * DAY_MS;
  }
  const { year, month } = argYearMonth(dayStart);
  return argMonthStartUtcMs(year, month);
}

function alignEnd(ms: number, g: GanttGranularity): number {
  const dayStart = floorToArgDayMs(ms);
  if (g === "day") return dayStart + DAY_MS;
  if (g === "week") {
    const dow = (argDayOfWeek(dayStart) + 6) % 7;
    const mondayStart = dayStart - dow * DAY_MS;
    return mondayStart + 7 * DAY_MS;
  }
  const { year, month } = argYearMonth(dayStart);
  return argMonthStartUtcMs(year, month + 1);
}

/** Convierte un timestamp ISO a posición horizontal dentro del timeline. */
export function isoToLeftPx(
  iso: string | null | undefined,
  range: GanttRange,
): number {
  const ms = parseIsoToMs(iso);
  if (ms === null) return 0;
  const days = (ms - range.startMs) / DAY_MS;
  return days * range.pxPerDay;
}

export function nowLeftPx(range: GanttRange, nowMs: number = Date.now()): number {
  const days = (nowMs - range.startMs) / DAY_MS;
  return days * range.pxPerDay;
}

/** Ancho en pixels de un intervalo `[starts_at, ends_at]` con un mínimo
 *  visible para sprints muy cortos. */
export function rangeWidthPx(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
  range: GanttRange,
  minPx: number = 12,
): number {
  const a = parseIsoToMs(startIso);
  const b = parseIsoToMs(endIso);
  if (a === null || b === null) return minPx;
  const days = Math.max((b - a) / DAY_MS, 0);
  return Math.max(days * range.pxPerDay, minPx);
}

const MONTH_LABEL = new Intl.DateTimeFormat("es-AR", {
  month: "short", year: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});
const MONTH_LABEL_LONG = new Intl.DateTimeFormat("es-AR", {
  month: "long", year: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});

// Guard duro contra loops infinitos por bugs de offset: 240 meses = 20 años.
const MAX_MONTH_ITERATIONS = 240;

/** Banda superior con los meses cubiertos por el rango. */
export function buildMonthBand(range: GanttRange): GanttMonthBand[] {
  const bands: GanttMonthBand[] = [];
  let cursor = range.startMs;
  let iter = 0;
  while (cursor < range.endMs && iter < MAX_MONTH_ITERATIONS) {
    const { year, month } = argYearMonth(cursor);
    const nextMonth = argMonthStartUtcMs(year, month + 1);
    if (nextMonth <= cursor) break;
    const cappedEnd = Math.min(nextMonth, range.endMs);
    const leftPx = ((cursor - range.startMs) / DAY_MS) * range.pxPerDay;
    const widthPx = ((cappedEnd - cursor) / DAY_MS) * range.pxPerDay;
    bands.push({
      leftPx,
      widthPx,
      label: range.granularity === "month"
        ? MONTH_LABEL_LONG.format(new Date(cursor))
        : MONTH_LABEL.format(new Date(cursor)),
      key: `m-${year}-${month}`,
    });
    cursor = cappedEnd;
    iter++;
  }
  return bands;
}

const DAY_LABEL = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});
const WEEKDAY_LABEL = new Intl.DateTimeFormat("es-AR", {
  weekday: "narrow",
  timeZone: "America/Argentina/Buenos_Aires",
});

function isSameArgDay(aMs: number, bMs: number): boolean {
  return floorToArgDayMs(aMs) === floorToArgDayMs(bMs);
}

/** Ticks inferiores (día / semana / mes) — ya posicionados en px. */
export function buildTicks(
  range: GanttRange,
  nowMs: number = Date.now(),
): GanttTick[] {
  const ticks: GanttTick[] = [];
  if (range.granularity === "day") {
    const maxIter = 1000;
    let iter = 0;
    for (
      let cursor = range.startMs;
      cursor < range.endMs && iter < maxIter;
      cursor += DAY_MS, iter++
    ) {
      const leftPx = ((cursor - range.startMs) / DAY_MS) * range.pxPerDay;
      // Mostramos el día/anchor en hora ARG (sin esto el formatter ARG ya
      // hace el shift, pero queremos que cursor coincida con la celda).
      const d = new Date(cursor);
      ticks.push({
        leftPx,
        widthPx: range.pxPerDay,
        label: `${WEEKDAY_LABEL.format(d).toUpperCase()} ${DAY_LABEL.format(d)}`,
        key: `d-${cursor}`,
        isToday: isSameArgDay(cursor, nowMs),
      });
    }
    return ticks;
  }
  if (range.granularity === "week") {
    const maxIter = 600;
    let iter = 0;
    for (
      let cursor = range.startMs;
      cursor < range.endMs && iter < maxIter;
      cursor += 7 * DAY_MS, iter++
    ) {
      const leftPx = ((cursor - range.startMs) / DAY_MS) * range.pxPerDay;
      const d = new Date(cursor);
      ticks.push({
        leftPx,
        widthPx: range.pxPerDay * 7,
        label: DAY_LABEL.format(d),
        key: `w-${cursor}`,
        isToday: nowMs >= cursor && nowMs < cursor + 7 * DAY_MS,
      });
    }
    return ticks;
  }
  // month
  let cursor = range.startMs;
  let iter = 0;
  while (cursor < range.endMs && iter < MAX_MONTH_ITERATIONS) {
    const { year, month } = argYearMonth(cursor);
    const nextMonth = argMonthStartUtcMs(year, month + 1);
    if (nextMonth <= cursor) break;
    const cappedEnd = Math.min(nextMonth, range.endMs);
    const leftPx = ((cursor - range.startMs) / DAY_MS) * range.pxPerDay;
    const widthPx = ((cappedEnd - cursor) / DAY_MS) * range.pxPerDay;
    ticks.push({
      leftPx,
      widthPx,
      label: MONTH_LABEL.format(new Date(cursor)),
      key: `mo-${cursor}`,
      isToday: nowMs >= cursor && nowMs < cappedEnd,
    });
    cursor = cappedEnd;
    iter++;
  }
  return ticks;
}
