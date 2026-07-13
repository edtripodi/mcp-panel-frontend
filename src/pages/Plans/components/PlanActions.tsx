import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bug, Edit, Link2, RotateCw, Shuffle, Unlink, UserCog, UserPlus,
} from "lucide-react";
import { mcp } from "../../../api/managementClient";
import type { PlanFull } from "../../../api/types";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { AppTooltip } from "../../../components/ChartTooltipCard";

// Acciones inline del detail de un plan. Claim / start_work / close_plan se
// disparan desde la terminal (Claude Code) — acá solo quedan los flows que
// requieren UI: reasignar, linkear sprint, reclasificar, set_fixed.

export type PlanActionKind =
  | "update"
  | "assign"
  | "link_sprint"
  | "set_fixed"
  | "claim_other"
  | "reclassify"
  | "requeue_autofix";

export interface PlanActionsProps {
  plan: PlanFull;
  onOpenAction: (kind: PlanActionKind) => void;
}

export function PlanActions({ plan, onOpenAction }: PlanActionsProps) {
  const qc = useQueryClient();
  const { has } = useWorkspace();

  // reclassify: override humano del triage. Solo aplica entre bug ↔
  // feature_request (los demás kinds no son reclasificables por endpoint).
  // El scope debe ser service o frontend_project — `has()` no resuelve cross/
  // global por scope_id arbitrario. Gate client-side; el server vuelve a
  // validar la capability igual.
  const isReclassifiableScope =
    plan.scope_type === "service" || plan.scope_type === "frontend_project";
  const canReclassify =
    (plan.kind === "bug" || plan.kind === "feature_request") &&
    plan.status !== "done" &&
    plan.status !== "cancelled" &&
    isReclassifiableScope &&
    has("reclassify", {
      type: plan.scope_type as "service" | "frontend_project",
      id: plan.scope_id,
    });
  // claim_other: tech_lead asigna a un miembro específico del team. Solo
  // tiene sentido cuando el plan está team-routed (assigned_team_role_slug
  // != null) y no hay un dev asignado todavía. El backend valida la
  // capability claim_task_for_others.
  const canClaimOther =
    plan.assignee == null &&
    plan.assigned_team_role_slug != null &&
    plan.status !== "done" &&
    plan.status !== "cancelled";
  // set_fixed es específico para bugs: pasa a done + emite event 'fixed'
  // con commit_sha. Para plans/tasks/directives el cierre se hace por terminal.
  const canSetFixed =
    plan.kind === "bug" &&
    plan.status !== "done" &&
    plan.status !== "cancelled";
  // requeue_autofix: re-encola una corrida fallida del bot. Aplica solo a
  // bugs, en scopes con catálogo (service/frontend_project), en estados no
  // terminales. Gate por capability `reopen_bug` sobre el scope; el server
  // vuelve a validar igual.
  const isRequeueableScope =
    plan.scope_type === "service" || plan.scope_type === "frontend_project";
  const canRequeueAutofix =
    plan.kind === "bug" &&
    plan.status !== "done" &&
    plan.status !== "cancelled" &&
    isRequeueableScope &&
    has("reopen_bug", {
      type: plan.scope_type as "service" | "frontend_project",
      id: plan.scope_id,
    });

  const unlinkSprint = useMutation({
    mutationFn: async () =>
      (await mcp.delete(`/api/management/plans/${plan.id}/sprint`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getPlan", plan.id] });
      qc.invalidateQueries({ queryKey: ["getListarPlans"] });
    },
  });

  const errorMsg = unlinkSprint.error
    ? String((unlinkSprint.error as Error)?.message ?? unlinkSprint.error)
    : null;

  return (
    <div className="flex flex-wrap items-center gap-2 mr-auto">
      {canClaimOther && (
        <AppTooltip
          variant="action"
          title="Tech-lead: asignar el bug a un miembro del team (requiere capability claim_task_for_others)"
        >
          <Button
            size="sm"
            color="primary"
            variant="bordered"
            startContent={<UserPlus size={14} />}
            onPress={() => onOpenAction("claim_other")}
          >
            Claim a otro
          </Button>
        </AppTooltip>
      )}
      {canSetFixed && (
        <AppTooltip
          variant="action"
          title="Marca el bug como fixed con un resumen + commit SHA (set_fixed). Pasa a done."
        >
          <Button
            size="sm"
            variant="flat"
            color="success"
            startContent={<Bug size={14} />}
            onPress={() => onOpenAction("set_fixed")}
          >
            Marcar fixed
          </Button>
        </AppTooltip>
      )}

      {canReclassify && (
        <AppTooltip
          variant="action"
          title="Reclasifica entre bug y feature_request (override del clasificador automático). Reclasificar a bug encola el auto-fixer directo."
        >
          <Button
            size="sm"
            variant="bordered"
            color="default"
            startContent={<Shuffle size={14} />}
            onPress={() => onOpenAction("reclassify")}
          >
            Reclasificar
          </Button>
        </AppTooltip>
      )}

      {canRequeueAutofix && (
        <AppTooltip
          variant="action"
          title="Reencola una corrida fallida del bot de auto-fix. El BE decide si va a triage o al fixer. Requiere capability reopen_bug."
        >
          <Button
            size="sm"
            variant="bordered"
            color="warning"
            startContent={<RotateCw size={14} />}
            onPress={() => onOpenAction("requeue_autofix")}
          >
            Reencolar auto-fix
          </Button>
        </AppTooltip>
      )}

      {plan.sprint_id != null ? (
        <AppTooltip
          variant="action"
          title={`Desligar del sprint #${plan.sprint_id}`}
        >
          <Button
            size="sm"
            color="warning"
            variant="flat"
            startContent={<Unlink size={14} />}
            isLoading={unlinkSprint.isPending}
            onPress={() => unlinkSprint.mutate()}
          >
            Desligar sprint
          </Button>
        </AppTooltip>
      ) : (
        <AppTooltip
          variant="action"
          title="Asociar el plan a un sprint activo (link_plan_to_sprint)"
        >
          <Button
            size="sm"
            color="default"
            variant="flat"
            startContent={<Link2 size={14} />}
            onPress={() => onOpenAction("link_sprint")}
          >
            Linkear sprint
          </Button>
        </AppTooltip>
      )}

      <AppTooltip
        variant="action"
        title="Editar título/body/status/prioridad (update_plan)"
      >
        <Button
          size="sm"
          variant="flat"
          color="default"
          startContent={<Edit size={14} />}
          onPress={() => onOpenAction("update")}
        >
          Editar
        </Button>
      </AppTooltip>
      <AppTooltip
        variant="action"
        title="Reasignar a otro dev (incluido vos mismo) o team (assign_task)"
      >
        <Button
          size="sm"
          variant="flat"
          color="default"
          startContent={<UserCog size={14} />}
          onPress={() => onOpenAction("assign")}
        >
          Reasignar
        </Button>
      </AppTooltip>

      {errorMsg && (
        <Chip size="sm" color="danger" variant="flat">
          Error: {errorMsg}
        </Chip>
      )}
    </div>
  );
}
