import { Layers, Rocket, Server, type LucideIcon } from "lucide-react";
import type { LogEnvFilter } from "../../../api/types";

interface EnvTabDef {
  env: LogEnvFilter;
  label: string;
  icon: LucideIcon;
  /** Clases del estado activo. Mismo lenguaje de color de entorno que
   *  Infraestructura: Sandbox = secondary, Producción = success. */
  activeClass: string;
}

const ENV_TABS: EnvTabDef[] = [
  {
    env: "sandbox",
    label: "Sandbox",
    icon: Server,
    activeClass: "border-secondary text-secondary",
  },
  {
    env: "prod",
    label: "Producción",
    icon: Rocket,
    activeClass: "border-success text-success",
  },
  {
    env: "all",
    label: "Ambos",
    icon: Layers,
    activeClass: "border-primary text-primary",
  },
];

interface Props {
  value: LogEnvFilter;
  onChange: (env: LogEnvFilter) => void;
}

/** Tabs de entorno del filtro de logs. Mismo lenguaje visual que
 *  `InfraStackSubTabs` (`role="tablist"`, `min-h-11`, underline `border-b-2`).
 *
 *  El entorno es el eje excluyente del contrato — las fuentes, los topics del
 *  bus y las particiones del histórico están separadas por env — así que gana
 *  un control siempre visible en vez de esconderse en un desplegable. */
export function LogsEnvTabs({ value, onChange }: Props) {
  return (
    <nav
      role="tablist"
      aria-label="Entorno"
      className="flex gap-1 border-b border-divider"
    >
      {ENV_TABS.map((t) => {
        const Icon = t.icon;
        const isActive = value === t.env;
        return (
          <button
            key={t.env}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(t.env)}
            className={[
              // 44px de target táctil en mobile; en desktop se compacta.
              "min-h-11 md:min-h-9 flex-1 min-w-0 px-2",
              "flex items-center justify-center gap-1.5",
              "border-b-2 text-sm transition-colors outline-none",
              "focus-visible:ring-2 focus-visible:ring-primary rounded-t",
              isActive
                ? t.activeClass
                : "border-transparent text-default-500 hover:text-foreground hover:border-default-300",
            ].join(" ")}
          >
            <Icon size={14} className="shrink-0" />
            <span className="truncate">{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
