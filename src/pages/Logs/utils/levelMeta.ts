import { LOG_LEVEL_VALUES, type LogLevel } from "../../../api/types";

// Una sola paleta por dominio: chips del filtro, líneas del feed y detalle
// leen de acá. Todos los colores son tokens HeroUI — nada hardcodeado, nada
// de `dark:` cromático (el theme ya resuelve ambos modos).

export interface LevelMeta {
  label: string;
  /** Una letra para la columna de nivel del feed. `INFO` repetido 200 veces
   *  gasta 68px de ancho para decir "nada raro"; la letra dice lo mismo en
   *  14px y el color sigue haciendo el trabajo pesado. El nombre completo
   *  sigue estando en el selector, en el tooltip y en la copia. */
  letter: string;
  /** Color del texto de la línea en el feed. */
  text: string;
  /** Superficie del badge de nivel. */
  bg: string;
  /** Color del `<Chip>` de HeroUI equivalente. */
  chip: "default" | "primary" | "success" | "warning" | "danger";
  /** Severidad creciente — sirve para ordenar el selector. */
  order: number;
}

const META: Record<LogLevel, LevelMeta> = {
  DEBUG: {
    label: "DEBUG",
    letter: "D",
    text: "text-default-400",
    bg: "bg-default-100 text-default-500",
    chip: "default",
    order: 0,
  },
  INFO: {
    label: "INFO",
    letter: "I",
    text: "text-default-600",
    bg: "bg-default-100 text-default-600",
    chip: "default",
    order: 1,
  },
  WARNING: {
    label: "WARNING",
    letter: "W",
    text: "text-warning",
    bg: "bg-warning-50 text-warning",
    chip: "warning",
    order: 2,
  },
  ERROR: {
    label: "ERROR",
    letter: "E",
    text: "text-danger",
    bg: "bg-danger-50 text-danger",
    chip: "danger",
    order: 3,
  },
  CRITICAL: {
    label: "CRITICAL",
    letter: "C",
    text: "text-danger font-semibold",
    bg: "bg-danger-100 text-danger font-semibold",
    chip: "danger",
    order: 4,
  },
};

const UNKNOWN: LevelMeta = {
  label: "OTRO",
  // Vector reenvía lo que la app haya logueado: un nivel fuera de la
  // enumeración es esperable, no un bug.
  letter: "?",
  text: "text-default-500",
  bg: "bg-default-100 text-default-500",
  chip: "default",
  order: 1,
};

/** Alias que emiten algunas libs (`logging.WARN`, gunicorn, celery). Se
 *  normalizan al nivel canónico en vez de caer al fallback. */
const ALIASES: Record<string, LogLevel> = {
  WARN: "WARNING",
  ERR: "ERROR",
  FATAL: "CRITICAL",
  TRACE: "DEBUG",
  NOTSET: "DEBUG",
};

export function normalizeLogLevel(raw: string | null | undefined): LogLevel | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if ((LOG_LEVEL_VALUES as readonly string[]).includes(upper)) {
    return upper as LogLevel;
  }
  return ALIASES[upper] ?? null;
}

/** Meta de un nivel arbitrario. Vector reenvía lo que la app haya logueado,
 *  así que un nivel fuera de la enumeración es esperable, no un bug: se
 *  muestra con su texto original y estilo neutro. */
export function levelMeta(raw: string | null | undefined): LevelMeta {
  const known = normalizeLogLevel(raw);
  if (known) return META[known];
  return { ...UNKNOWN, label: (raw ?? "SIN NIVEL").toUpperCase() };
}

export const LEVEL_META = META;

/** Opciones del selector de nivel, de menor a mayor severidad. */
export const LOG_LEVEL_OPTIONS: readonly LogLevel[] = [...LOG_LEVEL_VALUES].sort(
  (a, b) => META[a].order - META[b].order,
);

/** El implícito de "no elegí ningún nivel". Referencia estable de módulo:
 *  entra en query keys y en deps de `useMemo`, y un array nuevo por llamada
 *  las invalidaría. */
const WITHOUT_DEBUG: readonly string[] = ["INFO", "WARNING", "ERROR", "CRITICAL"];

/** Vacío = "sin filtro de nivel". */
const ALL_LEVELS: readonly string[] = [];

/** Niveles que se piden de verdad.
 *
 *  **Sin elección explícita, DEBUG no entra.** El bus manda DEBUG (el
 *  histórico no lo persiste: Vector lo filtra antes, ver el `EndpointDoc` de
 *  `GET /api/management/logs`), y en el stack sandbox el 99.7% de eso es
 *  `daphne.http_protocol` emitiendo una línea por chunk HTTP: con DEBUG
 *  prendido el tail en vivo es ilegible.
 *
 *  Si el usuario elige niveles a mano **se respeta tal cual, DEBUG incluido**
 *  — un `?level=DEBUG` viejo sigue funcionando igual que antes. */
export function effectiveLevels(
  levels: readonly string[],
  includeDebug: boolean,
): readonly string[] {
  if (levels.length > 0) return levels;
  return includeDebug ? ALL_LEVELS : WITHOUT_DEBUG;
}
