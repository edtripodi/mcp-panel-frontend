import { Button } from "@heroui/button";
import { X } from "lucide-react";
import { useEffect } from "react";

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

/** Drawer overlay de `/infraestructura`. Overlay-a SOLO la col del panel de
 *  detalle del layout — el resto (sidebar, lista de backends, otras cols)
 *  sigue interactivo. Se posiciona con `absolute inset-y-0 <side>-0` dentro
 *  del wrapper padre (que debe tener `relative`).
 *
 *  Cierre por Esc, botón X y click en el backdrop invisible. El backdrop
 *  se posiciona en `absolute inset-0` dentro del wrapper padre `relative` —
 *  cubre SOLO la col del panel de detalle, no afecta clicks en el resto del
 *  layout. El aside va encima del backdrop.
 *
 *  **Z-index: backdrop `z-30`, aside `z-40`.** Eran `z-[5]` y `z-10`, y con
 *  eso el drawer quedaba **por debajo** de la barra de banners de la matriz BE
 *  (`MatrixBannerBar`, `sticky z-20`): el banner se dibujaba encima del drawer
 *  abierto y además seguía siendo clickeable a través del backdrop. Un drawer
 *  overlaya al panel entero por definición, así que tiene que estar por encima
 *  de todo el chrome sticky de ese panel. Los modales de HeroUI no compiten:
 *  portalizan a `document.body` con su propio z.
 *
 *  **Por qué backdrop y no window listener**: HeroUI Button (via react-aria
 *  `usePress`) dispara `onPress` en `pointerup`, no en `click` — capturar
 *  `click` en window no llega a tiempo y el nuevo drawer se abría en el
 *  mismo gesto. Un backdrop DOM real absorbe el pointer event antes de que
 *  llegue al target de abajo. Compensa el trade-off: el 38% visible del
 *  panel detrás del drawer deja de ser clickeable, pero desaparece el bug
 *  de "clickeo por error y salto de fila".
 *
 *  Sin focus trap. */
export function InfraDetailDrawer({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  side = "right",
  widthClass = "xl:w-[62%]",
}: Props) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen, onClose]);

  const sidePos = side === "left" ? "left-0" : "right-0";
  const borderSide = side === "left" ? "border-r" : "border-l";
  const closedTransform =
    side === "left" ? "-translate-x-full" : "translate-x-full";

  return (
    <>
      {isOpen && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-30"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onClose();
          }}
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
        />
      )}
      <aside
        aria-hidden={!isOpen}
        aria-label={title}
        className={[
          "absolute inset-y-0 z-40 flex flex-col",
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
    </>
  );
}
