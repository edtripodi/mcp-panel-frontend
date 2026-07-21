import { Button } from "@heroui/button";
import { ArrowRightLeft, Rocket, Server, type LucideIcon } from "lucide-react";
import type { InfraEnv } from "../types/filters";

interface EnvDef {
  label: string;
  icon: LucideIcon;
  color: "success" | "warning";
  next: InfraEnv;
  nextLabel: string;
}

const ENVS: Record<InfraEnv, EnvDef> = {
  sandbox: {
    label: "Sandbox",
    icon: Server,
    color: "success",
    next: "prod",
    nextLabel: "Producción",
  },
  prod: {
    label: "Producción",
    icon: Rocket,
    color: "warning",
    next: "sandbox",
    nextLabel: "Sandbox",
  },
};

interface Props {
  value: InfraEnv;
  onChange: (env: InfraEnv) => void;
}

/** Toggle de entorno como botón único (sandbox ⇄ prod). El click alterna al
 *  otro modo. Color codificado por env (primary=sandbox, warning=prod) para
 *  reforzar el estado actual; el icono `ArrowRightLeft` señala que es
 *  intercambiable. Se prefiere un único botón — en vez de dos tabs — porque
 *  el env es una decisión binaria de alto peso: dejar visible solo el estado
 *  actual + una acción clara de swap reduce el ruido y la ambigüedad frente
 *  al segmented control. */
export function InfraEnvTabs({ value, onChange }: Props) {
  const def = ENVS[value];
  const Icon = def.icon;

  return (
    <Button
      type="button"
      color={def.color}
      variant="flat"
      onPress={() => onChange(def.next)}
      startContent={<Icon size={16} />}
      endContent={<ArrowRightLeft size={14} className="opacity-70" />}
      aria-label={`Entorno actual: ${def.label}. Cambiar a ${def.nextLabel}.`}
      className="font-medium flex-shrink-0"
    >
      {def.label}
    </Button>
  );
}
