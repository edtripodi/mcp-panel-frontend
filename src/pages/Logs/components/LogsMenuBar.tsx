import { Check, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

// Primitivas de una **barra de menú de aplicación de escritorio** (Archivo /
// Editar / Ver…), con los estilos del panel. No hay nada equivalente en
// HeroUI: `Dropdown` no encadena submenús y `Popover` portaliza al body, que
// es justo lo que hace imposible el cascade (el submenú tiene que
// posicionarse contra su fila, no contra el viewport).
//
// Las tres reglas del patrón, que son las que lo hacen sentir nativo:
//   1. Un solo menú abierto a la vez.
//   2. Con un menú abierto, **pasar el mouse por otro título lo abre** — sin
//      click. Es lo que separa una barra de menú de una fila de botones.
//   3. Los submenús se abren al hover de su fila y se cierran cuando el mouse
//      sale de la fila **y** de su submenú.
//
// El estado del "cuál está abierto" lo tiene el consumidor (`LogsFilterBar`):
// sin Context nuevo, que es regla del repo, y sin clonar children.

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
      const target = e.target as Node | null;
      if (target && ref.current && !ref.current.contains(target)) {
        onOpenChange(null);
      }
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
  return (
    <div className="relative">
      <button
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

      {isOpen && (
        <div
          role="menu"
          aria-label={label}
          className={`absolute left-0 top-full mt-0.5 z-50 py-1 rounded-md border border-divider bg-content1 shadow-lg ${panelClass}`}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export interface MenuItemProps {
  label: string;
  /** `undefined` ⇒ el ítem no es checkeable (acción o navegación). */
  checked?: boolean | "mixed";
  /** Contador de hijos o marca, alineado a la derecha. */
  hint?: string;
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

/** Una fila del menú. Con `submenu` se comporta como padre de cascada: el
 *  submenú vive **dentro** de la fila, así que el mouse puede cruzar de una a
 *  otro sin que se cierre (el `onMouseLeave` es del contenedor común). */
export function MenuItem({
  label, checked, hint, isDisabled = false, onSelect, onDoubleSelect,
  submenu, submenuClass = "min-w-[200px]", dividerAfter = false,
  strong = false, className = "",
}: MenuItemProps) {
  const [openSub, setOpenSub] = useState(false);
  /** El doble click dispara dos `click` antes del `dblclick`: sin este
   *  descarte, la cascada se marcaría y desmarcaría de paso. */
  const clickTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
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
    <div
      className="relative"
      onMouseEnter={() => submenu && setOpenSub(true)}
      onMouseLeave={() => submenu && setOpenSub(false)}
    >
      <div
        role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
        aria-checked={checked === undefined ? undefined : checked}
        aria-haspopup={submenu ? "menu" : undefined}
        aria-expanded={submenu ? openSub : undefined}
        aria-disabled={isDisabled || undefined}
        tabIndex={isDisabled ? -1 : 0}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onKeyDown={(e) => {
          if (isDisabled || e.target !== e.currentTarget) return;
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            onSelect?.();
          }
          if (e.key === "ArrowRight" && submenu) setOpenSub(true);
          if (e.key === "ArrowLeft" && submenu) setOpenSub(false);
        }}
        className={`flex items-center gap-1.5 pl-1.5 pr-2 min-h-11 md:min-h-7 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          isDisabled
            ? "cursor-not-allowed opacity-50"
            : "cursor-pointer hover:bg-default-100"
        } ${openSub ? "bg-default-100" : ""}`}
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
        {submenu && (
          <ChevronRight size={12} className="shrink-0 text-default-400" />
        )}
      </div>

      {submenu && openSub && (
        <div
          role="menu"
          aria-label={label}
          className={`absolute left-full top-0 -mt-1 ml-0.5 z-50 py-1 rounded-md border border-divider bg-content1 shadow-lg ${submenuClass}`}
        >
          {submenu}
        </div>
      )}

      {dividerAfter && <div className="my-1 border-t border-divider" />}
    </div>
  );
}
