import { Chip } from "@heroui/chip";
import {
  AlertTriangle, Bot, GitBranch, Server,
  Timer, Users, Workflow,
} from "lucide-react";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import type { AuditMetrics } from "../../utils/auditMetrics";

export interface SandboxAuditKpiStripProps {
  metrics: AuditMetrics;
  isFetching: boolean;
}

/** Barra superior del dashboard con los agregados de la vista actual. Los
 *  chips son informativos, no clickeables (los toggles equivalentes viven en
 *  `SandboxAuditFilters`, en la fila de abajo). Se re-renderiza en cada
 *  patch del bulk / SSE — `isFetching` sirve como indicador vivo sin
 *  atraparlo dentro de un skeleton (los números viejos son útiles mientras
 *  se refresca). */
export function SandboxAuditKpiStrip({
  metrics, isFetching,
}: SandboxAuditKpiStripProps) {
  return (
    <div
      className="flex items-center gap-2 overflow-x-auto"
      // Sin flex-wrap: los chips se mantienen en una sola línea y se comprimen
      // hacia la izquierda cuando el aside del detalle achica el ancho.
      // Horizontal scroll cuando no caben todos.
    >
      <AppTooltip
        variant="kpi"
        title="Total sandboxes"
        subtitle="Sandboxes visibles post-ACL + filtros"
        rows={[{ label: "valor", value: String(metrics.total) }]}
      >
        <Chip
          size="sm"
          variant="flat"
          color="default"
          startContent={<Server size={12} />}
        >
          {metrics.total} sandboxes
        </Chip>
      </AppTooltip>

      <AppTooltip
        variant="dense"
        title="Con lease activo"
        subtitle="Sandboxes con un holder vivo"
        rows={[
          { label: "con lease", value: String(metrics.withLease) },
          { label: "devs", value: String(metrics.heldByDev) },
          { label: "auto-fixer", value: String(metrics.heldByAutofix) },
        ]}
      >
        <Chip
          size="sm"
          variant="flat"
          color={metrics.withLease > 0 ? "primary" : "default"}
          startContent={<Users size={12} />}
        >
          {metrics.withLease} con lease
        </Chip>
      </AppTooltip>

      {metrics.heldByAutofix > 0 && (
        <AppTooltip
          variant="kpi"
          title="Autofix"
          subtitle="Leases tomados por el auto-fixer (feature/design workers)"
          rows={[{ label: "valor", value: String(metrics.heldByAutofix) }]}
        >
          <Chip
            size="sm"
            variant="flat"
            color="secondary"
            startContent={<Bot size={12} />}
          >
            {metrics.heldByAutofix} autofix
          </Chip>
        </AppTooltip>
      )}

      {metrics.withQueue > 0 && (
        <AppTooltip
          variant="kpi"
          title="En cola"
          subtitle="Sandboxes con al menos un dev/worker esperando el mount"
          rows={[{ label: "valor", value: String(metrics.withQueue) }]}
        >
          <Chip
            size="sm"
            variant="flat"
            color="warning"
            startContent={<Timer size={12} />}
          >
            {metrics.withQueue} en cola
          </Chip>
        </AppTooltip>
      )}

      {metrics.withDirty > 0 && (
        <AppTooltip
          variant="kpi"
          title="Dirty"
          subtitle="Sandboxes cuyo worktree corriendo tiene cambios sin commitear"
          rows={[{ label: "valor", value: String(metrics.withDirty) }]}
        >
          <Chip
            size="sm"
            variant="flat"
            color="warning"
            startContent={<GitBranch size={12} />}
          >
            {metrics.withDirty} dirty
          </Chip>
        </AppTooltip>
      )}

      {metrics.withPipeline > 0 && (
        <AppTooltip
          variant="kpi"
          title="Con pipeline"
          subtitle="Sandboxes con un feature_job vivo apuntando al service (cross-link con /bugs y /feature-requests)"
          rows={[{ label: "valor", value: String(metrics.withPipeline) }]}
        >
          <Chip
            size="sm"
            variant="flat"
            color="primary"
            startContent={<Workflow size={12} />}
          >
            {metrics.withPipeline} con pipeline
          </Chip>
        </AppTooltip>
      )}

      {metrics.expiringSoon > 0 && (
        <AppTooltip
          variant="kpi"
          title="Vence pronto"
          subtitle="Leases con TTL ≤ 60s. Si el holder no renueva, se libera."
          rows={[{ label: "valor", value: String(metrics.expiringSoon) }]}
        >
          <Chip
            size="sm"
            variant="flat"
            color="danger"
            startContent={<AlertTriangle size={12} />}
          >
            {metrics.expiringSoon} vence pronto
          </Chip>
        </AppTooltip>
      )}

      {metrics.needsAttention > 0 && (
        <AppTooltip
          variant="kpi"
          title="Necesita atención"
          subtitle="Sandbox tomado por el auto-fixer + pipeline esperando decisión humana (contestar / aprobar / reintentar)"
          rows={[{ label: "valor", value: String(metrics.needsAttention) }]}
        >
          <Chip
            size="sm"
            variant="flat"
            color="danger"
            startContent={<AlertTriangle size={12} />}
          >
            {metrics.needsAttention} necesita atención
          </Chip>
        </AppTooltip>
      )}

      {isFetching && (
        <span className="text-xs text-default-400 italic">Actualizando…</span>
      )}
    </div>
  );
}
