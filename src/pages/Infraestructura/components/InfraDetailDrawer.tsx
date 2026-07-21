import { Button } from "@heroui/button";
import { X } from "lucide-react";
import { useEffect } from "react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

/** Drawer derecho compartido de `/infraestructura`. Overlay-a SOLO la col 2
 *  del layout — col 1 sigue interactiva para cambiar de ítem sin cerrar el
 *  drawer. Se posiciona con `absolute inset-y-0 right-0` dentro del wrapper
 *  padre (que debe tener `relative`).
 *
 *  Excepción documentada al patrón modal canónico: sin backdrop. La col 1
 *  debe quedar visible y clickeable para navegar entre ítems mientras el
 *  drawer está abierto (ver `_VIEW.md → Decisiones congeladas`).
 *
 *  Cierre por Esc y por botón X. Sin focus trap (a diferencia de un Modal)
 *  porque el drawer coexiste con col 1 interactiva. */
export function InfraDetailDrawer({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
}: Props) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  return (
    <aside
      aria-hidden={!isOpen}
      aria-label={title}
      className={[
        "absolute inset-y-0 right-0 z-10 flex flex-col",
        "w-full xl:w-[62%]",
        "bg-content1 border-l border-divider shadow-xl",
        "transform transition-transform duration-200 ease-out",
        isOpen ? "translate-x-0" : "translate-x-full pointer-events-none",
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
