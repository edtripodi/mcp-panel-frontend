// Atajos de teclado configurables para la consola de logs.
//
// El binding es un string legible ("Ctrl+Shift+C" o "Escape Escape" para
// chord de dos teclas). El **matcher** convierte cada `KeyboardEvent` en una
// forma canónica ("Ctrl+Shift+C") y compara literal — así el string guardado
// es el que se muestra en el menú y el que se compara internamente, sin dos
// representaciones que puedan divergir.
//
// **Los chords se soportan sólo con dos teclas** (`A B`, separadas por
// espacio): la ventana de 700ms es la misma que ya usa `Esc Esc` en el
// panel. Tres pasos no valen la complejidad — un chord de dos ya cubre `Esc
// Esc`, `Ctrl+K Ctrl+S` y todo lo razonable para un multiplexor de
// terminales.

/** Acciones que aceptan atajo. Los IDs son estables — entran en localStorage
 *  y en la UI del modal — así que agregar una acción es opt-in, no rompe la
 *  config guardada. */
export type LogsShortcutId =
  | "copySelection"
  | "copyJson"
  | "selectAll"
  | "closeTerminal"
  | "togglePause"
  | "toggleLive"
  | "jumpToBottom"
  | "clearTerminal"
  | "reloadHistory"
  | "addTerminal"
  | "focusNextTerminal"
  | "focusPrevTerminal";

export interface LogsShortcutDef {
  id: LogsShortcutId;
  /** Texto que muestra el modal de configuración. */
  label: string;
  /** Ámbito: `pane` = del terminal con foco; `workspace` = del workspace
   *  entero (útil para "agregar terminal" o "cambiar de terminal"). */
  scope: "pane" | "workspace";
  /** Binding por defecto (vacío = sin atajo). */
  defaultBinding: string;
}

export const LOGS_SHORTCUTS: readonly LogsShortcutDef[] = [
  { id: "copySelection", label: "Copiar selección (texto)", scope: "pane", defaultBinding: "Ctrl+C" },
  { id: "copyJson", label: "Copiar selección como JSON crudo", scope: "pane", defaultBinding: "Ctrl+Shift+C" },
  { id: "selectAll", label: "Seleccionar todas las líneas", scope: "pane", defaultBinding: "Ctrl+A" },
  { id: "closeTerminal", label: "Cerrar el terminal con foco", scope: "pane", defaultBinding: "Escape Escape" },
  { id: "togglePause", label: "Pausar / reanudar", scope: "pane", defaultBinding: "" },
  { id: "toggleLive", label: "Conectar / desconectar del vivo", scope: "workspace", defaultBinding: "" },
  { id: "jumpToBottom", label: "Ir al final del feed", scope: "pane", defaultBinding: "" },
  { id: "clearTerminal", label: "Vaciar el terminal (corte por timestamp)", scope: "pane", defaultBinding: "" },
  { id: "reloadHistory", label: "Recargar el histórico", scope: "pane", defaultBinding: "" },
  { id: "addTerminal", label: "Abrir un terminal nuevo", scope: "workspace", defaultBinding: "" },
  { id: "focusNextTerminal", label: "Foco al terminal siguiente", scope: "workspace", defaultBinding: "" },
  { id: "focusPrevTerminal", label: "Foco al terminal anterior", scope: "workspace", defaultBinding: "" },
];

export type LogsShortcutMap = Record<LogsShortcutId, string>;

const STORAGE_KEY = "mcp-panel:logs:shortcuts";

export function defaultShortcuts(): LogsShortcutMap {
  const out = {} as LogsShortcutMap;
  for (const s of LOGS_SHORTCUTS) out[s.id] = s.defaultBinding;
  return out;
}

export function readShortcuts(): LogsShortcutMap {
  const base = defaultShortcuts();
  if (typeof window === "undefined") return base;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<LogsShortcutMap>;
    // Merge sobre defaults: agregar una acción no debe romper la config
    // guardada, y un binding vacío es una acción sin atajo — no un error.
    return { ...base, ...parsed };
  } catch {
    return base;
  }
}

export function writeShortcuts(map: LogsShortcutMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // localStorage lleno / bloqueado. La UI del modal ya trabajó — perder la
    // persistencia acá no rompe la sesión actual.
  }
}

// -------- Formateo canónico de teclas --------

const MOD_ORDER = ["Ctrl", "Alt", "Shift", "Meta"] as const;

/** Nombre estable de la tecla — sin considerar layout ni case. Convierte
 *  `keydown` en algo que se pueda comparar contra el string guardado. */
function keyName(e: KeyboardEvent): string | null {
  const k = e.key;
  if (!k) return null;
  // Descartamos las teclas modificadoras solas: acordar `Ctrl+Ctrl` no tiene
  // sentido y `keydown` sobre un modifier igual dispararía por su cuenta.
  if (k === "Control" || k === "Shift" || k === "Alt" || k === "Meta") {
    return null;
  }
  if (k === " ") return "Space";
  if (k.length === 1) return k.toUpperCase();
  return k; // Escape, Enter, Tab, ArrowLeft, F1, PageDown, etc.
}

/** Forma canónica del `keydown`: `<Mods>+<Key>`, con los mods en orden
 *  fijo. Devuelve `null` si la tecla es un modificador solo. */
export function eventToBinding(e: KeyboardEvent): string | null {
  const key = keyName(e);
  if (!key) return null;
  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  if (e.metaKey) mods.push("Meta");
  // El orden de MOD_ORDER es el que se muestra: si viniera desordenado por
  // el orden en el que se pisaron las teclas, `Shift+Ctrl+C` no matchearía
  // contra `Ctrl+Shift+C`.
  mods.sort((a, b) => MOD_ORDER.indexOf(a as any) - MOD_ORDER.indexOf(b as any));
  return mods.length > 0 ? `${mods.join("+")}+${key}` : key;
}

/** Un binding puede ser una tecla ("Escape") o un chord de dos ("Escape
 *  Escape"). Devuelve las piezas — vacío = sin binding. */
export function parseBinding(binding: string): string[] {
  return binding
    .trim()
    .split(/\s+/)
    .filter((s) => s.length > 0);
}

/** Match single-key. Para chords, ver `useShortcutMatcher`. */
export function matchesBinding(binding: string, e: KeyboardEvent): boolean {
  const parts = parseBinding(binding);
  if (parts.length !== 1) return false;
  return parts[0] === eventToBinding(e);
}
