import { Button } from "@heroui/button";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  /** Lado por el que abre el drawer. `right` (default) es el legacy — overlay-a
   *  la col 2. `left` fue introducido en #2180 Fase 9 para el drawer de
   *  commit detail que se abre desde el registry table de la col Sandbox. */
  side?: "left" | "right";
  /** Ancho del drawer en viewport xl. Default `62%` (legacy right drawer).
   *  Los drawers left del BE panel usan `40%` para no invadir toda la col
   *  Sandbox. */
  widthClass?: string;
}

/** Drawer overlay de `/infraestructura`. Overlay-a SOLO la col 2 (o la col
 *  Sandbox si `side="left"`) del layout — el resto del panel sigue
 *  interactivo para navegar sin cerrar el drawer. Se posiciona con
 *  `absolute inset-y-0 <side>-0` dentro del wrapper padre (que debe tener
 *  `relative`).
 *
 *  Excepción documentada al patrón modal canónico: sin backdrop. La col
 *  restante debe quedar visible y clickeable para navegar mientras el
 *  drawer está abierto (ver `_VIEW.md → Decisiones congeladas`).
 *
 *  Cierre por Esc, botón X y click fuera del `aside`. El pointerdown
 *  listener se registra en el `useEffect` — el click que abre el drawer
 *  termina de burbujear antes de que el listener se enganche, así que no
 *  hay race condition auto-cerrando en el primer render. Sin focus trap. */
export function InfraDetailDrawer({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  side = "right",
  widthClass = "xl:w-[62%]",
}: Props) {
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target || !asideRef.current) return;
      if (!asideRef.current.contains(target)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [isOpen, onClose]);

  const sidePos = side === "left" ? "left-0" : "right-0";
  const borderSide = side === "left" ? "border-r" : "border-l";
  const closedTransform =
    side === "left" ? "-translate-x-full" : "translate-x-full";

  return (
    <aside
      ref={asideRef}
      aria-hidden={!isOpen}
      aria-label={title}
      className={[
        "absolute inset-y-0 z-10 flex flex-col",
        sidePos,
        "w-full",
        widthClass,
        "bg-content1 shadow-xl",
        borderSide,
        "border-divider",
        "transform transition-transform duration-200 ease-out",
        isOpen ? "translate-x-0" : `${closedTransform} pointer-events-none`,
      ].join(" ")}
    >
      <header className="flex items-start justify-between gap-3 p-4 border-b border-divider flex-shrink-0">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-default-500 truncate mt-0.5 font-mono">
              {subtitle}
            </p>
          )}
        </div>
        <Button
          isIconOnly
          size="sm"
          variant="light"
          aria-label="Cerrar drawer"
          onPress={onClose}
        >
          <X size={16} />
        </Button>
      </header>
      <div className="flex-1 overflow-auto">{children}</div>
    </aside>
  );
}
