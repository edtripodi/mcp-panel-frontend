import { Button } from "@heroui/button";
import { LayoutGrid, Table as TableIcon } from "lucide-react";
import { AppTooltip } from "./ChartTooltipCard";

export type ViewMode = "table" | "cards";

export const VALID_VIEW_MODES = new Set<ViewMode>(["table", "cards"]);

/** Parser tolerante para leer `?ui=` de la URL. `defaultMode` permite a
 *  cada sección elegir su default (ej. Sandbox → `"cards"`). */
export function parseViewMode(
  raw: string | null,
  defaultMode: ViewMode = "table",
): ViewMode {
  return raw && VALID_VIEW_MODES.has(raw as ViewMode)
    ? (raw as ViewMode)
    : defaultMode;
}

const STORAGE_PREFIX = "mcp-panel:view-mode:";

/** Lee el modo persistido de una sección. `null` si no hay valor guardado o
 *  el contenido en storage es inválido. Mismo patrón que `readPinnedView`
 *  (`mcp-panel:pinned-view:<section>`). */
export function readStoredViewMode(sectionId: string): ViewMode | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + sectionId);
    if (raw && VALID_VIEW_MODES.has(raw as ViewMode)) return raw as ViewMode;
    return null;
  } catch {
    return null;
  }
}

/** Guarda el modo elegido para una sección. Borra la key cuando el modo
 *  coincide con el `defaultMode` de la sección (default global `"table"`)
 *  para dejar coherente el estado con el resto del panel: si volvés a la
 *  vista default, no queda residuo en storage. */
export function writeStoredViewMode(
  sectionId: string,
  mode: ViewMode,
  defaultMode: ViewMode = "table",
): void {
  try {
    if (mode === defaultMode) localStorage.removeItem(STORAGE_PREFIX + sectionId);
    else localStorage.setItem(STORAGE_PREFIX + sectionId, mode);
  } catch {
    // localStorage no disponible / cuota llena → no-op silencioso.
  }
}

export interface ViewModeSwitchProps {
  value: ViewMode;
  onChange: (next: ViewMode) => void;
}

/** Icon-button toggle "Tabla | Cards". Sin dropdown, dos íconos en línea —
 *  la selección resalta el activo. Persiste en URL vía `?ui=cards` (default
 *  `table` sin escribir). */
export function ViewModeSwitch({ value, onChange }: ViewModeSwitchProps) {
  return (
    <div
      role="group"
      aria-label="Modo de vista"
      className="inline-flex items-center border border-divider rounded-md overflow-hidden"
    >
      <AppTooltip variant="action" title="Vista tabla">
        <Button
          size="sm"
          variant={value === "table" ? "flat" : "light"}
          color={value === "table" ? "primary" : "default"}
          isIconOnly
          aria-label="Vista tabla"
          onPress={() => onChange("table")}
        >
          <TableIcon size={16} />
        </Button>
      </AppTooltip>
      <AppTooltip variant="action" title="Vista cards">
        <Button
          size="sm"
          variant={value === "cards" ? "flat" : "light"}
          color={value === "cards" ? "primary" : "default"}
          isIconOnly
          aria-label="Vista cards"
          onPress={() => onChange("cards")}
        >
          <LayoutGrid size={16} />
        </Button>
      </AppTooltip>
    </div>
  );
}
