import { Rocket, Server, type LucideIcon } from "lucide-react";
import type { InfraEnv } from "../types/filters";

interface EnvBannerDef {
  label: string;
  hint: string;
  icon: LucideIcon;
  containerClass: string;
  iconWrapClass: string;
  labelClass: string;
  hintClass: string;
}

const BANNERS: Record<InfraEnv, EnvBannerDef> = {
  sandbox: {
    label: "SANDBOX",
    hint: "Entorno de pruebas — los cambios no impactan producción.",
    icon: Server,
    containerClass: "border-success-200 bg-success-50",
    iconWrapClass: "bg-success-100 text-success-700",
    labelClass: "text-success-700",
    hintClass: "text-success-800/80",
  },
  prod: {
    label: "PRODUCCIÓN",
    hint: "Entorno productivo — los cambios impactan a usuarios reales.",
    icon: Rocket,
    containerClass: "border-warning-300 bg-warning-50",
    iconWrapClass: "bg-warning-200 text-warning-800",
    labelClass: "text-warning-800",
    hintClass: "text-warning-800/80",
  },
};

interface Props {
  env: InfraEnv;
}

/** Indicador visual pasivo del entorno actual. Vive en el top-right del header,
 *  misma fila que el h1. Distinto del `InfraEnvTabs` (control interactivo) —
 *  este solo comunica en qué contexto estás operando para reducir el riesgo
 *  de accionar sobre prod creyendo estar en sandbox. */
export function InfraEnvBanner({ env }: Props) {
  const def = BANNERS[env];
  const Icon = def.icon;

  return (
    <div
      role="status"
      aria-label={`Entorno actual: ${def.label}`}
      className={[
        "flex items-center gap-3 rounded-lg border px-3 py-2 flex-shrink-0",
        "max-w-xs",
        def.containerClass,
      ].join(" ")}
    >
      <div
        className={[
          "flex items-center justify-center rounded-md w-9 h-9 flex-shrink-0",
          def.iconWrapClass,
        ].join(" ")}
      >
        <Icon size={18} />
      </div>
      <div className="flex flex-col min-w-0">
        <span
          className={["text-xs font-bold tracking-wider", def.labelClass].join(
            " ",
          )}
        >
          {def.label}
        </span>
        <span className={["text-[11px] leading-tight", def.hintClass].join(" ")}>
          {def.hint}
        </span>
      </div>
    </div>
  );
}
