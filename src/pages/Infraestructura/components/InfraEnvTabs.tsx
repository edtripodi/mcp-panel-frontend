import { Rocket, Server, type LucideIcon } from "lucide-react";
import type { InfraEnv } from "../types/filters";

interface EnvTabDef {
  env: InfraEnv;
  label: string;
  icon: LucideIcon;
  activeClass: string;
}

const TABS: EnvTabDef[] = [
  {
    env: "sandbox",
    label: "Sandbox",
    icon: Server,
    activeClass: "border-primary text-primary",
  },
  {
    env: "prod",
    label: "Producción",
    icon: Rocket,
    activeClass: "border-warning-600 text-warning-700",
  },
];

interface Props {
  value: InfraEnv;
  onChange: (env: InfraEnv) => void;
}

/** Tabs primarios de entorno. Segmented control custom (peculiaridad #8):
 *  NO `<Tabs>` de HeroUI — el `border-b-2` coloreado por env necesita
 *  control total del wrapper. Acento `warning` en Producción para dar
 *  peso visual al entorno productivo (misma familia que el chip "admin"
 *  del sidebar). */
export function InfraEnvTabs({ value, onChange }: Props) {
  return (
    <nav
      role="tablist"
      aria-label="Entorno"
      className="flex gap-1 flex-shrink-0"
    >
      {TABS.map((t) => {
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
              "min-h-11 px-4 flex items-center gap-2 border-b-2 text-sm transition-colors",
              isActive
                ? t.activeClass
                : "border-transparent text-default-500 hover:text-foreground hover:border-default-300",
            ].join(" ")}
          >
            <Icon size={16} />
            {t.label}
          </button>
        );
      })}
    </nav>
  );
}
