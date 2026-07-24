import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { TerminalId } from "../../types/terminal";

/** Marca del portal del menú contextual: reutilizamos la convención de los
 *  menús de barra (`data-logs-menu`) para que el listener global que cierra
 *  al hacer click afuera reconozca también este panel — vive en `body` y no
 *  es descendiente del contenedor de la barra. */
const MENU_ATTR = "data-logs-menu";

export interface LogsTerminalContextMenuTarget {
  id: TerminalId;
  /** Nombre efectivo (custom o `Terminal N`). Se muestra al lado del `[id]`. */
  name: string;
}

export interface LogsTerminalContextMenuProps {
  /** Coordenadas del click derecho (viewport). El popup se posiciona con
   *  `fixed` para no depender del scroll. */
  at: { x: number; y: number } | null;
  onClose: () => void;
  /** Terminales sobre los que el rango se puede aplicar (excluye al propio).
   *  Si viene vacío el menú no se abre — el consumidor no debería mostrarlo,
   *  pero como defensa el render aborta. */
  targets: readonly LogsTerminalContextMenuTarget[];
  /** Etiqueta corta del rango a copiar, para el header. `24 horas` o
   *  `15:32 → 16:03`. */
  rangeLabel: string;
  /** Aplicar a un target puntual (o al comodín `"all"`). */
  onApply: (target: TerminalId | "all") => void;
}

/** Alto estimado del menú (header + ítems). Se usa sólo para clampear al
 *  borde inferior del viewport — no importa que sea exacto. */
const ESTIMATED_H = 200;
const PANEL_W = 260;

/** Menú contextual del terminal, portalizado al `body`. Vive fuera del
 *  árbol del terminal a propósito: la barra de menús ya sufrió el mismo
 *  problema (trampa K del CLAUDE.md §12) — un panel `absolute` queda
 *  recortado por el `overflow-hidden` del `CardBody`. */
export function LogsTerminalContextMenu({
  at, onClose, targets, rangeLabel, onApply,
}: LogsTerminalContextMenuProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!at) {
      setPos(null);
      return;
    }
    // Clamp al viewport: el menú aparece a la derecha/abajo del cursor, pero
    // se corre si se saldría. Usamos alto estimado — medir después de
    // rendear introduciría un flash de posición.
    const top =
      at.y + ESTIMATED_H > window.innerHeight
        ? Math.max(8, at.y - ESTIMATED_H)
        : at.y;
    const left =
      at.x + PANEL_W > window.innerWidth
        ? Math.max(8, at.x - PANEL_W)
        : at.x;
    setPos({ top, left });
  }, [at]);

  useEffect(() => {
    if (!at) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (ref.current?.contains(target)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    // `pointerdown` para ganar antes del `click` que abre otros menús.
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [at, onClose]);

  if (!at || !pos || targets.length === 0) return null;

  const showBulk = targets.length > 1;

  return createPortal(
    <div
      ref={ref}
      {...{ [MENU_ATTR]: "" }}
      role="menu"
      aria-label="Acciones del rango seleccionado"
      style={{
        position: "fixed",
        top: pos.top,
        left: pos.left,
        width: PANEL_W,
      }}
      className="z-[80] py-1 rounded-md border border-divider bg-content1 shadow-lg"
    >
      <div className="px-2 py-1.5 border-b border-divider">
        <p className="text-[10px] uppercase tracking-wide text-default-500">
          Aplicar rango temporal a
        </p>
        <p className="mt-0.5 font-mono text-[11px] text-default-700 truncate">
          {rangeLabel}
        </p>
      </div>

      <ul className="py-1">
        {targets.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onApply(t.id);
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2 min-h-11 md:min-h-7 text-xs text-left hover:bg-default-100 outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="shrink-0 font-mono text-[11px] font-semibold text-default-500">
                [{t.id}]
              </span>
              <span className="flex-1 min-w-0 truncate text-default-700">
                {t.name}
              </span>
            </button>
          </li>
        ))}

        {showBulk && (
          <>
            <li className="my-1 border-t border-divider" />
            <li>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onApply("all");
                  onClose();
                }}
                className="w-full flex items-center gap-2 px-2 min-h-11 md:min-h-7 text-xs text-left font-medium hover:bg-default-100 outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="text-primary">
                  Todos los otros terminales
                </span>
                <span className="ml-auto shrink-0 font-mono text-[10px] text-default-400">
                  {targets.map((t) => t.id).join(", ")}
                </span>
              </button>
            </li>
          </>
        )}
      </ul>
    </div>,
    document.body,
  );
}
