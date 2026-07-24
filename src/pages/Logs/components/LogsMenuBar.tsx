import { Check, ChevronRight } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Primitivas de una **barra de menú de aplicación de escritorio** (Archivo /
// Editar / Ver…), con los estilos del panel. No hay nada equivalente en
// HeroUI: `Dropdown` no encadena submenús y `Popover` portaliza al body pero
// no sabe posicionar un submenú contra su fila.
//
// Las tres reglas del patrón, que son las que lo hacen sentir nativo:
//   1. Un solo menú abierto a la vez.
//   2. Con un menú abierto, **pasar el mouse por otro título lo abre** — sin
//      click. Es lo que separa una barra de menú de una fila de botones.
//   3. Los submenús se abren al hover de su fila y se cierran cuando el mouse
//      sale de la fila **y** de su submenú.
//
// **Los paneles se portalizan al `body`.** No es preferencia: la barra vive
// dentro de un terminal, que vive dentro de un `CardBody` con
// `overflow-hidden`, y un panel `absolute` queda recortado en el borde de la
// Card — se abre, existe en el DOM y no se ve (trampa K del CLAUDE.md §12).
// Por eso cada panel se posiciona con `position: fixed` contra el rect de su
// trigger, que es coordenada de viewport y no necesita compensar scroll.
//
// El estado del "cuál está abierto" lo tiene el consumidor (`LogsFilterBar`):
// sin Context nuevo, que es regla del repo, y sin clonar children.

/** Marca de los paneles portalizados: el cierre por click afuera tiene que
 *  reconocerlos, y ya no alcanza con preguntar por el contenedor de la barra
 *  porque los paneles dejaron de ser sus descendientes en el DOM. */
const MENU_ATTR = "data-logs-menu";

export interface MenuBarProps {
  /** Título abierto, o `null`. */
  open: string | null;
  onOpenChange: (next: string | null) => void;
  children: React.ReactNode;
}

/** Contenedor de la barra. Cierra con `Escape` y con un click afuera. */
export function MenuBar({ open, onOpenChange, children }: MenuBarProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open === null) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      const insideBar = ref.current?.contains(target);
      const insidePanel = target.closest?.(`[${MENU_ATTR}]`);
      if (!insideBar && !insidePanel) onOpenChange(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(null);
    };
    // `pointerdown` y no `click`: el click que abre el menú termina de
    // burbujear antes de que este listener se enganche, así que no hay race
    // que auto-cierre en el primer render.
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={ref} role="menubar" className="flex items-center gap-0.5 shrink-0">
      {children}
    </div>
  );
}

interface PanelPos {
  top: number;
  left: number;
  maxHeight: number;
}

/** Panel flotante de un menú o submenú, portalizado al `body`. */
function MenuPanel({
  pos, label, className, children,
}: {
  pos: PanelPos;
  label: string;
  className: string;
  children: React.ReactNode;
}) {
  return createPortal(
    <div
      {...{ [MENU_ATTR]: "" }}
      role="menu"
      aria-label={label}
      style={{
        position: "fixed",
        top: pos.top,
        left: pos.left,
        maxHeight: pos.maxHeight,
      }}
      className={`z-[70] overflow-y-auto py-1 rounded-md border border-divider bg-content1 shadow-lg ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}

/** Ancho estimado para decidir si el panel se sale de la ventana. Medir el
 *  panel exigiría rendearlo primero y reposicionarlo después, con el salto
 *  visible que eso implica; con el ancho real de los menús de esta barra
 *  (180-320px) la estimación alcanza. */
const PANEL_W = 300;

export interface MenuBarItemProps {
  /** Identidad del menú dentro de la barra. */
  id: string;
  label: string;
  /** Resumen de lo elegido, a la derecha del título (`gotita`, `sin debug`). */
  value?: string;
  /** Falta elegir algo para que el terminal muestre líneas. */
  needsAttention?: boolean;
  open: string | null;
  onOpenChange: (next: string | null) => void;
  /** Ancho del panel. Los menús con nombres largos piden más. */
  panelClass?: string;
  children: React.ReactNode;
}

/** Un título de la barra + su panel. */
export function MenuBarItem({
  id, label, value, needsAttention = false, open, onOpenChange,
  panelClass = "min-w-[220px]", children,
}: MenuBarItemProps) {
  const isOpen = open === id;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [pos, setPos] = useState<PanelPos | null>(null);

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current) {
      setPos(null);
      return;
    }
    const r = triggerRef.current.getBoundingClientRect();
    const top = r.bottom + 2;
    setPos({
      top,
      // Si el panel se saliera por la derecha, se alinea por el borde
      // derecho del trigger en vez de por el izquierdo.
      left:
        r.left + PANEL_W > window.innerWidth
          ? Math.max(8, r.right - PANEL_W)
          : r.left,
      maxHeight: Math.max(160, window.innerHeight - top - 8),
    });
  }, [isOpen]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => onOpenChange(isOpen ? null : id)}
        // Regla 2 del patrón: con la barra ya abierta, el hover cambia de
        // menú. Sin un menú abierto no hace nada — si no, la barra se
        // dispararía sola al pasar el mouse camino a otro control.
        onMouseEnter={() => {
          if (open !== null && !isOpen) onOpenChange(id);
        }}
        className={`h-7 px-2 flex items-center gap-1.5 rounded text-xs outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          isOpen ? "bg-default-200 text-foreground" : "hover:bg-default-100"
        } ${needsAttention ? "text-warning" : "text-default-700"}`}
      >
        <span className="font-medium">{label}</span>
        {value && (
          <span className="max-w-[120px] truncate text-default-500 font-mono text-[11px]">
            {value}
          </span>
        )}
      </button>

      {isOpen && pos && (
        <MenuPanel pos={pos} label={label} className={panelClass}>
          {children}
        </MenuPanel>
      )}
    </>
  );
}

export interface MenuItemProps {
  label: string;
  /** `undefined` ⇒ el ítem no es checkeable (acción o navegación). */
  checked?: boolean | "mixed";
  /** Contador de hijos o marca, alineado a la derecha. */
  hint?: string;
  /** Atajo de teclado, en la columna derecha del menú — la convención de
   *  cualquier menú de escritorio. */
  shortcut?: string;
  isDisabled?: boolean;
  onSelect?: () => void;
  /** Segunda intención del mismo ítem: en los "Seleccionar todos" del árbol,
   *  el doble click marca **toda la cascada** de descendientes. */
  onDoubleSelect?: () => void;
  /** Submenú en cascada. Se abre al hover de la fila. */
  submenu?: React.ReactNode;
  /** Ancho del submenú. */
  submenuClass?: string;
  /** Separa visualmente el ítem del bloque siguiente. */
  dividerAfter?: boolean;
  strong?: boolean;
  className?: string;
}

/** Una fila del menú. Con `submenu` se comporta como padre de cascada.
 *
 *  El submenú también se portaliza, así que el mouse "sale" de la fila al
 *  entrar en él: el cierre no puede colgar del `onMouseLeave` de la fila
 *  sola. Se usa un timer corto que el submenú cancela al recibir el mouse —
 *  el mismo truco que usan los menús de escritorio para tolerar el
 *  movimiento en diagonal. */
export function MenuItem({
  label, checked, hint, shortcut, isDisabled = false, onSelect, onDoubleSelect,
  submenu, submenuClass = "min-w-[200px]", dividerAfter = false,
  strong = false, className = "",
}: MenuItemProps) {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<PanelPos | null>(null);
  const closeTimer = useRef<number | null>(null);
  /** El doble click dispara dos `click` antes del `dblclick`: sin este
   *  descarte, la cascada se marcaría y desmarcaría de paso. */
  const clickTimer = useRef<number | null>(null);

  const cancelClose = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const openSub = () => {
    cancelClose();
    if (!rowRef.current) return;
    const r = rowRef.current.getBoundingClientRect();
    const top = Math.max(8, r.top - 4);
    setPos({
      top,
      // Si no entra a la derecha, el submenú abre hacia la izquierda de la
      // fila — como cualquier menú de escritorio contra el borde.
      left:
        r.right + PANEL_W > window.innerWidth
          ? Math.max(8, r.left - PANEL_W)
          : r.right + 2,
      maxHeight: Math.max(160, window.innerHeight - top - 8),
    });
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setPos(null), 160);
  };

  useEffect(
    () => () => {
      cancelClose();
      if (clickTimer.current !== null) window.clearTimeout(clickTimer.current);
    },
    [],
  );

  const handleClick = () => {
    if (isDisabled) return;
    if (!onDoubleSelect) {
      onSelect?.();
      return;
    }
    if (clickTimer.current !== null) window.clearTimeout(clickTimer.current);
    clickTimer.current = window.setTimeout(() => {
      clickTimer.current = null;
      onSelect?.();
    }, 220);
  };

  const handleDoubleClick = () => {
    if (isDisabled || !onDoubleSelect) return;
    if (clickTimer.current !== null) {
      window.clearTimeout(clickTimer.current);
      clickTimer.current = null;
    }
    onDoubleSelect();
  };

  return (
    <>
      <div
        ref={rowRef}
        role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
        aria-checked={checked === undefined ? undefined : checked}
        aria-haspopup={submenu ? "menu" : undefined}
        aria-expanded={submenu ? pos !== null : undefined}
        aria-disabled={isDisabled || undefined}
        tabIndex={isDisabled ? -1 : 0}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onMouseEnter={() => submenu && openSub()}
        onMouseLeave={() => submenu && scheduleClose()}
        onKeyDown={(e) => {
          if (isDisabled || e.target !== e.currentTarget) return;
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            onSelect?.();
          }
          if (e.key === "ArrowRight" && submenu) openSub();
          if (e.key === "ArrowLeft" && submenu) setPos(null);
        }}
        className={`flex items-center gap-1.5 pl-1.5 pr-2 min-h-11 md:min-h-7 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          isDisabled
            ? "cursor-not-allowed opacity-50"
            : "cursor-pointer hover:bg-default-100"
        } ${pos !== null ? "bg-default-100" : ""}`}
      >
        {/* La casilla ocupa lugar aunque el ítem no sea checkeable: en un menú
            de escritorio las etiquetas arrancan todas en la misma columna. */}
        <span
          aria-hidden
          className={`shrink-0 h-3.5 w-3.5 flex items-center justify-center rounded-sm ${
            checked === undefined
              ? ""
              : checked
                ? "border border-primary bg-primary text-primary-foreground"
                : "border border-default-300"
          }`}
        >
          {checked === true && <Check size={10} strokeWidth={3} />}
          {checked === "mixed" && (
            <span className="h-0.5 w-2 rounded-full bg-primary-foreground" />
          )}
        </span>

        <span
          className={`flex-1 min-w-0 truncate text-xs ${
            strong ? "font-semibold text-foreground" : className || "text-default-700"
          }`}
        >
          {label}
        </span>

        {hint && (
          <span className="shrink-0 text-[10px] tabular-nums text-default-400">
            {hint}
          </span>
        )}
        {shortcut && (
          <span className="shrink-0 font-mono text-[10px] text-default-400">
            {shortcut}
          </span>
        )}
        {submenu && (
          <ChevronRight size={12} className="shrink-0 text-default-400" />
        )}
      </div>

      {submenu && pos && (
        <div onMouseEnter={cancelClose} onMouseLeave={scheduleClose}>
          <MenuPanel pos={pos} label={label} className={submenuClass}>
            {submenu}
          </MenuPanel>
        </div>
      )}

      {dividerAfter && <div className="my-1 border-t border-divider" />}
    </>
  );
}
