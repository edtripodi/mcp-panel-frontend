import { ScanSearch, Server } from "lucide-react";
import type { SandboxViewMode } from "../types/viewMode";

export interface SandboxViewToggleProps {
  value: SandboxViewMode;
  onChange: (next: SandboxViewMode) => void;
}

/** Segmented control del header de /sandbox: alterna "Services" (grid gráfico
 *  de mounts con gestión) con "Auditoría" (dashboard read-only de infra viva:
 *  KPI + tabla + timeline). El valor URL sigue siendo `?view=pipeline` por
 *  compat con bookmarks previos — internamente el componente montado es
 *  `SandboxAuditView`. */
export function SandboxViewToggle({ value, onChange }: SandboxViewToggleProps) {
  return (
    <nav
      role="tablist"
      aria-label="Modo de vista del sandbox"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      <ToggleBtn
        active={value === "services"}
        onClick={() => onChange("services")}
        icon={<Server size={14} />}
      >
        Services
      </ToggleBtn>
      <ToggleBtn
        active={value === "pipeline"}
        onClick={() => onChange("pipeline")}
        icon={<ScanSearch size={14} />}
      >
        Auditoría
      </ToggleBtn>
    </nav>
  );
}

interface ToggleBtnProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}

function ToggleBtn({ active, onClick, icon, children }: ToggleBtnProps) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={
        "min-h-11 px-4 text-sm transition border-b-2 inline-flex items-center gap-1.5 "
        + (active
          ? "border-primary text-primary font-medium"
          : "border-transparent text-default-500 hover:text-foreground")
      }
    >
      {icon}
      {children}
    </button>
  );
}
