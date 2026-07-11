import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import {
  AlertTriangle, Bot, GitBranch, Server,
  Timer, Users, Workflow,
} from "lucide-react";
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
      <Tooltip content="Total de sandboxes visibles (post-ACL + filtros).">
        <Chip
          size="sm"
          variant="flat"
          color="default"
          startContent={<Server size={12} />}
        >
          {metrics.total} sandboxes
        </Chip>
      </Tooltip>

      <Tooltip
        content={
          `${metrics.withLease} con lease activo · ${metrics.heldByDev} devs · ${metrics.heldByAutofix} auto-fixer`
        }
      >
        <Chip
          size="sm"
          variant="flat"
          color={metrics.withLease > 0 ? "primary" : "default"}
          startContent={<Users size={12} />}
        >
          {metrics.withLease} con lease
        </Chip>
      </Tooltip>

      {metrics.heldByAutofix > 0 && (
        <Tooltip content="Leases tomados por el auto-fixer (feature/design workers).">
          <Chip
            size="sm"
            variant="flat"
            color="secondary"
            startContent={<Bot size={12} />}
          >
            {metrics.heldByAutofix} autofix
          </Chip>
        </Tooltip>
      )}

      {metrics.withQueue > 0 && (
        <Tooltip content="Sandboxes con al menos un dev/worker esperando el mount.">
          <Chip
            size="sm"
            variant="flat"
            color="warning"
            startContent={<Timer size={12} />}
          >
            {metrics.withQueue} en cola
          </Chip>
        </Tooltip>
      )}

      {metrics.withDirty > 0 && (
        <Tooltip content="Sandboxes cuyo worktree corriendo tiene cambios sin commitear.">
          <Chip
            size="sm"
            variant="flat"
            color="warning"
            startContent={<GitBranch size={12} />}
          >
            {metrics.withDirty} dirty
          </Chip>
        </Tooltip>
      )}

      {metrics.withPipeline > 0 && (
        <Tooltip content="Sandboxes con un feature_job vivo apuntando al service (cross-link con /bugs y /feature-requests).">
          <Chip
            size="sm"
            variant="flat"
            color="primary"
            startContent={<Workflow size={12} />}
          >
            {metrics.withPipeline} con pipeline
          </Chip>
        </Tooltip>
      )}

      {metrics.expiringSoon > 0 && (
        <Tooltip content="Leases con TTL ≤ 60s. Si el holder no renueva, se libera.">
          <Chip
            size="sm"
            variant="flat"
            color="danger"
            startContent={<AlertTriangle size={12} />}
          >
            {metrics.expiringSoon} vence pronto
          </Chip>
        </Tooltip>
      )}

      {metrics.needsAttention > 0 && (
        <Tooltip content="Sandbox tomado por el auto-fixer + pipeline esperando decisión humana (contestar / aprobar / reintentar).">
          <Chip
            size="sm"
            variant="flat"
            color="danger"
            startContent={<AlertTriangle size={12} />}
          >
            {metrics.needsAttention} necesita atención
          </Chip>
        </Tooltip>
      )}

      {isFetching && (
        <span className="text-xs text-default-400 italic">Actualizando…</span>
      )}
    </div>
  );
}
