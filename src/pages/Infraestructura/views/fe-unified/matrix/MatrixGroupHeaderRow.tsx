import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { ChevronDown, ChevronRight, Container, Rocket, Server } from "lucide-react";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import type { FeImageGroup } from "../../../types/feImageMatrix";
import { summarizeGroup } from "./feMatrixCandidates";

export interface MatrixGroupHeaderRowProps {
  group: FeImageGroup;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
}

/** Encabezado del grupo (un `<section>` por repo) — full width, sin `<td>`
 *  porque vive fuera de la `<table>`. Se renderiza SIEMPRE, aún con un solo
 *  repo, por consistencia con el BE (decisión del user: mismo layout, así el
 *  ojo entrenado en el panel BE reconoce la estructura acá).
 *
 *  Sin `RowStatusBadge` (mismo criterio que el header BE): ocupa el ancho
 *  completo, no hay un borde del cual colgar el overhang de 8px. Los estados
 *  van como chips inline. */
export function MatrixGroupHeaderRow({
  group,
  isCollapsed,
  onToggleCollapsed,
}: MatrixGroupHeaderRowProps) {
  const { runsInSbx, runsInProd, imageCount } = summarizeGroup(group.rows);
  // Riel izquierdo responde una pregunta — ¿corre en sandbox? (igual que el
  // BE). Prod y sbx pintan tono distinto sólo cuando corren solos; el default
  // es neutro.
  const tone = runsInSbx
    ? "border-l-secondary bg-secondary-50/50"
    : runsInProd
      ? "border-l-success bg-success-50/40"
      : "border-l-default-200 bg-default-50/40";

  return (
    <div
      className={`px-2 py-1.5 border-t border-divider border-l-4 ${tone} ${
        isCollapsed ? "" : "shadow-sm"
      }`}
    >
      <div className="flex items-start gap-1.5 min-w-0">
        <CollapseToggle
          isCollapsed={isCollapsed}
          count={imageCount}
          repo={group.repo}
          onToggle={onToggleCollapsed}
        />
        <div className="flex-1 min-w-0 flex items-center gap-2 flex-wrap">
          <Container
            size={13}
            className={
              runsInSbx || runsInProd
                ? "text-secondary flex-shrink-0"
                : "text-default-400 flex-shrink-0"
            }
            aria-hidden="true"
          />
          <code
            className={`text-sm font-mono truncate ${
              runsInSbx || runsInProd
                ? "font-semibold text-secondary-700"
                : "font-medium text-foreground"
            }`}
          >
            {group.repo}
          </code>
          <span className="text-[11px] text-default-500">
            {imageCount === 0
              ? "sin imágenes"
              : `${imageCount} imagen${imageCount === 1 ? "" : "es"}`}
          </span>
          {isCollapsed && runsInSbx && (
            <Chip
              size="sm"
              color="secondary"
              variant="flat"
              startContent={<Server size={11} />}
            >
              corre en sbx
            </Chip>
          )}
          {isCollapsed && runsInProd && (
            <Chip
              size="sm"
              color="success"
              variant="flat"
              startContent={<Rocket size={11} />}
            >
              corre en prod
            </Chip>
          )}
        </div>
      </div>
    </div>
  );
}

function CollapseToggle({
  isCollapsed,
  count,
  repo,
  onToggle,
}: {
  isCollapsed: boolean;
  count: number;
  repo: string;
  onToggle: () => void;
}) {
  return (
    <AppTooltip
      variant="action"
      title={
        isCollapsed
          ? `Mostrar las ${count} imágenes de ${repo}`
          : `Ocultar las ${count} imágenes de ${repo}`
      }
      placement="top"
    >
      <span className="inline-flex flex-shrink-0">
        <Button
          size="sm"
          isIconOnly
          variant="light"
          className="min-w-6 w-6 h-6"
          aria-label={isCollapsed ? `Expandir ${repo}` : `Colapsar ${repo}`}
          aria-expanded={!isCollapsed}
          onPress={onToggle}
        >
          {isCollapsed ? (
            <ChevronRight size={13} />
          ) : (
            <ChevronDown size={13} />
          )}
        </Button>
      </span>
    </AppTooltip>
  );
}
