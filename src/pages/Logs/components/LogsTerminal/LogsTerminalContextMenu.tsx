import { Copy, FileJson, Link2, Link2Off } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { TerminalId } from "../../types/terminal";
import {
  bestFitUnit,
  formatOffsetSide,
  MAX_OFFSET_MS,
  OFFSET_PRESETS,
  toMs,
  type LogsContextOffset,
  type LogsOffsetUnit,
} from "../../utils/contextOffset";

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
  /** Cantidad de líneas seleccionadas — se muestra en el header. Si es 0,
   *  el menú no se abre: sin selección no hay nada para copiar ni rango
   *  distinto del filtro actual. */
  selectionCount: number;
  /** Preview del rango cubierto por la selección (SIN offset). Va en el
   *  header de la sección "SELECCIÓN". */
  selectionRangeLabel: string;
  /** Copiar la selección como texto (con las columnas visibles). */
  onCopyText: () => void;
  /** Copiar la selección como JSON crudo. */
  onCopyJson: () => void;
  /** Bindings actuales de las copias (para mostrarlos como hint a la derecha
   *  del ítem). Vacío/undefined = no se muestra chip. */
  copyTextBinding?: string;
  copyJsonBinding?: string;
  /** Terminales sobre los que el rango se puede aplicar (excluye al propio).
   *  Vacío ⇒ la sección "aplicar rango a…" no se rendea. */
  targets: readonly LogsTerminalContextMenuTarget[];
  /** Preview del rango final que se aplicará al target (selección + offset).
   *  Va en el header de "APLICAR RANGO TEMPORAL A". */
  resolvedRangeLabel: string;
  /** Offset actual (persistido en localStorage global). El menú es la única
   *  UI que lo edita; los inputs escriben directo a través de `onOffsetChange`. */
  offset: LogsContextOffset;
  onOffsetChange: (patch: Partial<LogsContextOffset>) => void;
  /** Aplicar a un target puntual (o al comodín `"all"`). */
  onApply: (target: TerminalId | "all") => void;
}

/** Alto estimado del menú (header + ítems). Sólo se usa en el primer paint
 *  del menú, antes de poder medir el DOM — un segundo `useLayoutEffect`
 *  re-clampa con el `getBoundingClientRect` real. */
const ESTIMATED_H = 360;
const PANEL_W = 320;
/** Margen contra el borde del viewport cuando el menú tiene que correrse.
 *  Suficiente para que la sombra no quede pegada al canto. */
const VIEWPORT_MARGIN = 8;

/** Menú contextual del terminal, portalizado al `body`. Vive fuera del
 *  árbol del terminal a propósito: la barra de menús ya sufrió el mismo
 *  problema (trampa K del CLAUDE.md §12) — un panel `absolute` queda
 *  recortado por el `overflow-hidden` del `CardBody`. */
export function LogsTerminalContextMenu({
  at,
  onClose,
  selectionCount,
  selectionRangeLabel,
  onCopyText,
  onCopyJson,
  copyTextBinding,
  copyJsonBinding,
  targets,
  resolvedRangeLabel,
  offset,
  onOffsetChange,
  onApply,
}: LogsTerminalContextMenuProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  // Primer paint: anclamos la esquina superior-izquierda al click y sólo la
  // corremos si el panel se saldría del viewport (shift, no flip — un flip
  // deja el menú del otro lado del cursor y se pierde el hilo visual con la
  // acción que lo disparó). El alto real se conoce recién después del render,
  // así que la altura del clamp usa `ESTIMATED_H` como cota inicial.
  useLayoutEffect(() => {
    if (!at) {
      setPos(null);
      return;
    }
    const maxLeft = window.innerWidth - PANEL_W - VIEWPORT_MARGIN;
    const maxTop = window.innerHeight - ESTIMATED_H - VIEWPORT_MARGIN;
    setPos({
      top: Math.max(VIEWPORT_MARGIN, Math.min(at.y, maxTop)),
      left: Math.max(VIEWPORT_MARGIN, Math.min(at.x, maxLeft)),
    });
  }, [at]);

  // Segundo pase: con el menú ya montado, medimos el alto real (varía con la
  // cantidad de targets y la sección de offsets) y re-clampeamos. El guard de
  // igualdad corta el loop cuando el alto medido coincide con el estimado.
  useLayoutEffect(() => {
    if (!at || !pos || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const maxLeft = window.innerWidth - rect.width - VIEWPORT_MARGIN;
    const maxTop = window.innerHeight - rect.height - VIEWPORT_MARGIN;
    const nextLeft = Math.max(VIEWPORT_MARGIN, Math.min(at.x, maxLeft));
    const nextTop = Math.max(VIEWPORT_MARGIN, Math.min(at.y, maxTop));
    if (nextLeft !== pos.left || nextTop !== pos.top) {
      setPos({ top: nextTop, left: nextLeft });
    }
  }, [at, pos]);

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

  if (!at || !pos || selectionCount === 0) return null;

  const hasRangeSection = targets.length > 0;
  const showBulk = targets.length > 1;

  // Aplicar un preset a AMBOS lados por igual — la intención del chip es
  // "±X alrededor". Si el usuario quiere asimétrico, edita los inputs.
  const applyPreset = (ms: number) => {
    onOffsetChange({ beforeMs: ms, afterMs: ms });
  };

  // Cambiar UN lado: si `linked` está activo, replicamos al otro. La
  // conversión a ms se hace en `toMs` y ya clampa a `MAX_OFFSET_MS`.
  const changeSide = (side: "before" | "after", ms: number) => {
    if (offset.linked) {
      onOffsetChange({ beforeMs: ms, afterMs: ms });
    } else if (side === "before") {
      onOffsetChange({ beforeMs: ms });
    } else {
      onOffsetChange({ afterMs: ms });
    }
  };

  return createPortal(
    <div
      ref={ref}
      {...{ [MENU_ATTR]: "" }}
      role="menu"
      aria-label="Acciones sobre la selección"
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
          Selección
        </p>
        <p className="mt-0.5 text-[11px] text-default-700">
          {selectionCount} línea{selectionCount === 1 ? "" : "s"}
          <span className="text-default-400"> · {selectionRangeLabel}</span>
        </p>
      </div>

      <ul className="py-1">
        <li>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCopyText();
              onClose();
            }}
            className="w-full flex items-center gap-2 px-2 min-h-11 md:min-h-7 text-xs text-left hover:bg-default-100 outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Copy size={13} className="shrink-0 text-default-500" />
            <span className="flex-1 min-w-0 truncate text-default-700">
              Copiar selección (texto)
            </span>
            {copyTextBinding && (
              <span className="ml-auto shrink-0 font-mono text-[10px] text-default-400">
                {copyTextBinding}
              </span>
            )}
          </button>
        </li>
        <li>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCopyJson();
              onClose();
            }}
            className="w-full flex items-center gap-2 px-2 min-h-11 md:min-h-7 text-xs text-left hover:bg-default-100 outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <FileJson size={13} className="shrink-0 text-default-500" />
            <span className="flex-1 min-w-0 truncate text-default-700">
              Copiar como JSON crudo
            </span>
            {copyJsonBinding && (
              <span className="ml-auto shrink-0 font-mono text-[10px] text-default-400">
                {copyJsonBinding}
              </span>
            )}
          </button>
        </li>
      </ul>

      {hasRangeSection && (
        <>
          <div className="px-2 py-1.5 border-t border-divider">
            <p className="text-[10px] uppercase tracking-wide text-default-500">
              Aplicar rango temporal a
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-default-700 truncate">
              {resolvedRangeLabel}
            </p>
            {(offset.beforeMs > 0 || offset.afterMs > 0) && (
              <p className="mt-0.5 text-[10px] text-default-400">
                selección + {formatOffsetSide(offset.beforeMs)} antes /{" "}
                {formatOffsetSide(offset.afterMs)} después
              </p>
            )}
          </div>

          <OffsetEditor
            offset={offset}
            onOffsetChange={onOffsetChange}
            applyPreset={applyPreset}
            changeSide={changeSide}
          />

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
        </>
      )}
    </div>,
    document.body,
  );
}

interface OffsetEditorProps {
  offset: LogsContextOffset;
  onOffsetChange: (patch: Partial<LogsContextOffset>) => void;
  applyPreset: (ms: number) => void;
  changeSide: (side: "before" | "after", ms: number) => void;
}

/** Bloque compacto para editar el offset. Vive dentro del menú y sus
 *  eventos NO cierran el menú porque el listener `pointerdown` sólo cierra
 *  si el click cae fuera del panel (ref del padre). */
function OffsetEditor({
  offset,
  onOffsetChange,
  applyPreset,
  changeSide,
}: OffsetEditorProps) {
  return (
    <div className="px-2 py-1.5 border-t border-divider space-y-1.5">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[10px] uppercase tracking-wide text-default-500 mr-1">
          Offset
        </span>
        {OFFSET_PRESETS.map((p) => {
          const active = offset.beforeMs === p.ms && offset.afterMs === p.ms;
          return (
            <button
              key={p.ms}
              type="button"
              onClick={() => applyPreset(p.ms)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                active
                  ? "border-primary bg-primary-50 text-primary"
                  : "border-default-200 bg-default-50 text-default-600 hover:bg-default-100"
              }`}
            >
              ±{p.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onOffsetChange({ linked: !offset.linked })}
          aria-label={
            offset.linked
              ? "Desligar antes/después"
              : "Sincronizar antes/después"
          }
          className={`ml-auto p-1 rounded border ${
            offset.linked
              ? "border-primary bg-primary-50 text-primary"
              : "border-default-200 bg-default-50 text-default-500 hover:bg-default-100"
          }`}
        >
          {offset.linked ? <Link2 size={12} /> : <Link2Off size={12} />}
        </button>
      </div>

      <div className="flex flex-col w-full">
        <OffsetSideInput
          label="Antes"
          ms={offset.beforeMs}
          onChange={(ms) => changeSide("before", ms)}
        />
        <OffsetSideInput
          label="Después"
          ms={offset.afterMs}
          onChange={(ms) => changeSide("after", ms)}
        />
      </div>
    </div>
  );
}

interface OffsetSideInputProps {
  label: string;
  ms: number;
  onChange: (ms: number) => void;
}

/** Input numérico + select de unidad para UN lado. La unidad se deriva de
 *  `bestFitUnit(ms)` — si el valor persistido es 60000 arranca en `m`, si
 *  es 500 arranca en `ms`. El usuario puede cambiar la unidad y el valor
 *  se re-derivan en el próximo abrir del menú desde el ms persistido. */
function OffsetSideInput({ label, ms, onChange }: OffsetSideInputProps) {
  const derived = bestFitUnit(ms);
  // Unidad en state local — un cambio de unidad sin cambiar el número no
  // debería reescribir localStorage (no hay ms nuevo hasta que se tipee).
  const [unit, setUnit] = useState<LogsOffsetUnit>(derived.unit);
  // Si el ms cambia por afuera (preset, link), re-derivamos la unidad
  // para no mostrar "5000" con unidad "ms" cuando el preset puso 5s.
  useEffect(() => {
    setUnit(bestFitUnit(ms).unit);
  }, [ms]);

  const value = (() => {
    const { value: v, unit: u } = bestFitUnit(ms);
    // Si la unidad seleccionada difiere del best-fit, convertimos.
    if (u === unit) return v;
    if (unit === "ms") return ms;
    if (unit === "s") return ms / 1000;
    return ms / 60000;
  })();

  return (
    <label className="flex items-center gap-1 text-[10px] text-default-500">
      <span className="shrink-0 w-14">{label}</span>
      <input
        type="number"
        min={0}
        step={1}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => {
          const n = Number(e.target.value);
          const next = toMs(Number.isFinite(n) ? n : 0, unit);
          onChange(Math.min(next, MAX_OFFSET_MS));
        }}
        className="w-14 px-1.5 py-0.5 rounded border border-default-200 bg-default-50 text-default-700 text-[11px] font-mono outline-none focus:border-primary"
      />
      <select
        value={unit}
        onChange={(e) => setUnit(e.target.value as LogsOffsetUnit)}
        className="px-1 py-0.5 rounded border border-default-200 bg-default-50 text-default-700 text-[10px] outline-none focus:border-primary"
      >
        <option value="ms">ms</option>
        <option value="s">s</option>
        <option value="m">m</option>
      </select>
    </label>
  );
}
