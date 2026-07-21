import { Wrench } from "lucide-react";
import type { InfraEnv, InfraStack } from "../types/filters";

interface Props {
  env: InfraEnv;
  stack: InfraStack;
}

/** Placeholder para las combinaciones (env, stack) que aún no tienen vista
 *  implementada. En Fase 0 se usa para Sbx/FE (Fase 4) y Prod/BE (Fase 2). */
export function InfraEmptySelection({ env, stack }: Props) {
  const envLabel = env === "sandbox" ? "Sandbox" : "Producción";
  const label = `${envLabel} / ${stack.toUpperCase()}`;
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-3 text-default-500 border border-dashed border-divider rounded-lg p-8">
      <Wrench className="w-8 h-8 opacity-60" />
      <p className="text-sm">
        Vista <strong>{label}</strong> en construcción.
      </p>
      <p className="text-xs text-default-400">
        Disponible en una próxima fase del rediseño.
      </p>
    </div>
  );
}
