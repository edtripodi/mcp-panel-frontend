import { Button } from "@heroui/button";
import { LayoutGrid, Table as TableIcon } from "lucide-react";
import type { ReactNode } from "react";
import { AppTooltip } from "./ChartTooltipCard";

export type ViewMode = "table" | "cards";

export const VALID_VIEW_MODES = new Set<ViewMode>(["table", "cards"]);

/** Parser tolerante para leer `?ui=` de la URL. `defaultMode` permite a cada
 *  sección elegir su default (ej. Sandbox → `"cards"`); `valid` permite a una
 *  sección con otro juego de modos (ej. Logs → apilada | grilla) usar esta
 *  misma convención en vez de escribir su propio parser. */
export function parseViewMode<K extends string = ViewMode>(
  raw: string | null,
  // `NoInfer`: sin esto, `parseViewMode(raw, "cards")` inferiría `K = "cards"`
  // (el tipo literal) y el resultado dejaría de ser comparable con "table" —
  // rompía Sandbox, que tiene default `cards`. El modo se elige por el
  // parámetro de tipo, no por el default.
  defaultMode: NoInfer<K> = "table" as K,
  valid: ReadonlySet<string> = VALID_VIEW_MODES,
): K {
  return raw && valid.has(raw) ? (raw as K) : defaultMode;
}

const STORAGE_PREFIX = "mcp-panel:view-mode:";

/** Lee el modo persistido de una sección. `null` si no hay valor guardado o
 *  el contenido en storage es inválido. Mismo patrón que `readPinnedView`
 *  (`mcp-panel:pinned-view:<section>`). */
export function readStoredViewMode<K extends string = ViewMode>(
  sectionId: string,
  valid: ReadonlySet<string> = VALID_VIEW_MODES,
): K | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + sectionId);
    if (raw && valid.has(raw)) return raw as K;
    return null;
  } catch {
    return null;
  }
}

/** Guarda el modo elegido para una sección. Borra la key cuando el modo
 *  coincide con el `defaultMode` de la sección (default global `"table"`)
 *  para dejar coherente el estado con el resto del panel: si volvés a la
 *  vista default, no queda residuo en storage. */
export function writeStoredViewMode<K extends string = ViewMode>(
  sectionId: string,
  mode: K,
  defaultMode: NoInfer<K> = "table" as K,
): void {
  try {
    if (mode === defaultMode) localStorage.removeItem(STORAGE_PREFIX + sectionId);
    else localStorage.setItem(STORAGE_PREFIX + sectionId, mode);
  } catch {
    // localStorage no disponible / cuota llena → no-op silencioso.
  }
}

export interface ViewModeOption<K extends string> {
  key: K;
  /** Va al tooltip y al `aria-label`: el botón es icon-only. */
  label: string;
  icon: ReactNode;
}

const DEFAULT_OPTIONS: readonly ViewModeOption<ViewMode>[] = [
  { key: "table", label: "Vista tabla", icon: <TableIcon size={16} /> },
  { key: "cards", label: "Vista cards", icon: <LayoutGrid size={16} /> },
];

export interface ViewModeSwitchProps<K extends string = ViewMode> {
  value: K;
  onChange: (next: K) => void;
  /** Default: Tabla | Cards. Logs pasa Apilada | Grilla. */
  options?: readonly ViewModeOption<K>[];
  ariaLabel?: string;
}

/** Toggle icon-only de modo de vista. Sin dropdown: los íconos en línea y el
 *  activo resaltado. Persiste en URL vía `?ui=` (el default no se escribe).
 *
 *  Es **extensión por props, no duplicación** (regla OCP): una sección que
 *  necesita otro par de modos pasa `options` en vez de forkear el
 *  componente. Los consumidores que sólo pasan `value`/`onChange` siguen
 *  viendo Tabla | Cards sin tocar una línea. */
export function ViewModeSwitch<K extends string = ViewMode>({
  value,
  onChange,
  options,
  ariaLabel = "Modo de vista",
}: ViewModeSwitchProps<K>) {
  const items =
    options ?? (DEFAULT_OPTIONS as unknown as readonly ViewModeOption<K>[]);

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex items-center border border-divider rounded-md overflow-hidden"
    >
      {items.map((option) => {
        const isActive = value === option.key;
        return (
          <AppTooltip key={option.key} variant="action" title={option.label}>
            <Button
              size="sm"
              variant={isActive ? "flat" : "light"}
              color={isActive ? "primary" : "default"}
              isIconOnly
              aria-label={option.label}
              aria-pressed={isActive}
              onPress={() => onChange(option.key)}
            >
              {option.icon}
            </Button>
          </AppTooltip>
        );
      })}
    </div>
  );
}
