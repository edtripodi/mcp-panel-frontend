import { Button } from "@heroui/button";
import { Rocket, RotateCcw } from "lucide-react";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";

export interface DeployActionButtonProps {
  action: "deploy" | "revert";
  version: string;
  canPromoteProd: boolean;
  /** Candidato natural (corre en el sandbox y todavía no en prod) → `solid`. */
  emphasize: boolean;
  onRequestDeploy: (version: string) => void;
}

/** Deployar / Deployar nuevamente. Vive en la sub-columna **VPS** de
 *  Producción — es la acción que promueve una version al entorno productivo.
 *
 *  **Icon-only** (post-#2436-follow): a 10% de ancho la col Producción se
 *  parte en dos sub-cols de ~5% cada una; no entra el label. El verbo
 *  (`Deployar` / `Deployar nuevamente`) queda en el `title` del tooltip y en
 *  el `aria-label` — la accesibilidad se conserva, la lectura visual la aporta
 *  el ícono (🚀 / ⟲) + el color (`success` / `warning`).
 *
 *  Las dos etiquetas son un deploy — el BE no tiene endpoint de rollback, es
 *  el mismo `POST /services/{slug}/deploy` con otro tag. Por eso un solo
 *  componente con dos etiquetas y no dos botones distintos. */
export function DeployActionButton({
  action,
  version,
  canPromoteProd,
  emphasize,
  onRequestDeploy,
}: DeployActionButtonProps) {
  const isRevert = action === "revert";
  const Icon = isRevert ? RotateCcw : Rocket;
  const label = isRevert ? "Deployar nuevamente" : "Deployar";
  return (
    <AppTooltip
      variant="dense"
      title={`${label} ${version}`}
      footer={
        !canPromoteProd
          ? "Requiere capability promote_prod sobre este service"
          : isRevert
            ? "Esta version ya estuvo en producción — la vuelve a promover (mismo endpoint que un deploy)"
            : emphasize
              ? "Candidato natural: corre en el sandbox y todavía no en prod"
              : "Promueve esta version al entorno productivo"
      }
      placement="top"
    >
      <span className="inline-flex flex-shrink-0">
        <Button
          isIconOnly
          size="sm"
          variant={emphasize ? "solid" : "flat"}
          color={isRevert ? "warning" : "success"}
          className="h-6 w-6 min-w-6"
          isDisabled={!canPromoteProd}
          aria-label={`${label} ${version}`}
          onPress={() => onRequestDeploy(version)}
        >
          <Icon size={12} />
        </Button>
      </span>
    </AppTooltip>
  );
}
