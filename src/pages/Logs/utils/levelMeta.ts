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

/** Los niveles marcados por default viven en `types/filters.ts`
 *  (`DEFAULT_LOG_LEVELS`): desde el #2250 no hay "implícito" que calcular —
 *  la lista de niveles del terminal es literal, y vacía significa "no mostrar
 *  nada", no "todos". */
