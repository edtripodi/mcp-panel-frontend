import { Server, Workflow } from "lucide-react";
import type { SandboxViewMode } from "../types/viewMode";

export interface SandboxViewToggleProps {
  value: SandboxViewMode;
  onChange: (next: SandboxViewMode) => void;
}

/** Segmented control del header de /sandbox: alterna "Services" (grid gráfico
 *  de mounts) con "Pipeline" (bandejas triage/design/feature/actividad).
 *  Mismo styling que `PipelineTabsNav` para no romper la consistencia visual
 *  del resto del panel. */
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
        icon={<Workflow size={14} />}
      >
        Pipeline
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
