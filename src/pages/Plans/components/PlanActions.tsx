import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertOctagon, Bot, Bug, Calendar, CheckCircle2, ClipboardCheck, Copy,
  Edit, Flag, History, Link2, MessageCircle, Play, RotateCcw, RotateCw,
  Shuffle, Unlink, UserCog, UserPlus, Users, XCircle,
} from "lucide-react";
import { mcp } from "../../../api/managementClient";
import type { PlanFull } from "../../../api/types";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { AppTooltip } from "../../../components/ChartTooltipCard";

// Acciones inline del detail de un plan. Todas las editoriales generan
// comandos MCP para pegar en Claude Code (CLAUDE.md regla FE: el panel solo
// consume /api/management/*, la ejecución vive en Claude Code). Las
// administrativas (link_sprint, claim, reclassify, requeue_autofix) usan
// REST directo cuando el backend expone el endpoint.

export type PlanActionKind =
  | "update"
  | "assign"
  | "link_sprint"
  | "set_fixed"
  | "claim_other"
  | "reclassify"
  | "requeue_autofix"
  | "close"
  | "start_work"
  | "set_priority"
  | "set_deadline"
  | "cancel"
  | "mark_duplicate"
  | "reopen_bug"
  | "derivate_bug"
  | "bug_history"
  | "claim_for_autofix"
  | "mark_ready_review"
  | "mark_need_human"
  | "mark_answered";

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

  // Gates de lifecycle universal (Fase 1). Todos generan comandos para
  // pegar en Claude Code; los checks son client-side para evitar botones
  // no operables — el server valida las capabilities de nuevo.
  const isTerminalStatus =
    plan.status === "done" ||
    plan.status === "cancelled" ||
    plan.status === "fixed";
  // close_plan hace gates E2E + docs status: aplica solo a plan/task
  // (bugs cierran con set_fixed; directives con update_plan status=done;
  // feature_requests con el pipeline de merge).
  const canClose =
    (plan.kind === "plan" || plan.kind === "task") && !isTerminalStatus;
  // start_work: emitir el evento started_work para métrica de work-time.
  // Solo tiene sentido si el plan es del caller y aún no entró a in_progress
  // (el server es idempotente pero evitamos ruido en el timeline).
  const canStartWork =
    plan.assignee?.is_self === true &&
    (plan.status === "draft" ||
      plan.status === "triaging" ||
      plan.status === "open");
  const canSetPriority = !isTerminalStatus;
  const canSetDeadline = !isTerminalStatus;
  const canCancel = !isTerminalStatus;

  // Fase 2 — específicos de bug. bug_history es read-only (aplica siempre
  // sobre bugs). reopen solo sobre bugs cerrados (done/fixed/cancelled/answered).
  // mark_duplicate y derivate aplican sobre bugs no terminales.
  const isBug = plan.kind === "bug";
  const canMarkDuplicate = isBug && !isTerminalStatus;
  const canDerivateBug = isBug && !isTerminalStatus;
  const canReopenBug =
    isBug &&
    (plan.status === "done" ||
      plan.status === "fixed" ||
      plan.status === "cancelled" ||
      plan.status === "answered");
  const canBugHistory = isBug;

  // Fase 4 — overrides manuales del auto-fixer bot. Todos staff-only
  // (el server valida). claim_for_autofix solo tiene sentido si el bug
  // está libre (sin dueño); los otros 3 aplican sobre bugs no terminales.
  const canClaimForAutofix =
    isBug && !isTerminalStatus && plan.assigned_dev_id == null;
  const canMarkReadyReview = isBug && !isTerminalStatus;
  const canMarkNeedHuman = isBug && !isTerminalStatus;
  const canMarkAnswered = isBug && !isTerminalStatus;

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
      {canStartWork && (
        <AppTooltip
          variant="action"
          title="Emitir start_work: registra que arrancaste a trabajar el plan. Necesario para la métrica de work-time."
        >
          <Button
            size="sm"
            color="primary"
            variant="flat"
            startContent={<Play size={14} />}
            onPress={() => onOpenAction("start_work")}
          >
            Empezar
          </Button>
        </AppTooltip>
      )}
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
      {canMarkDuplicate && (
        <AppTooltip
          variant="action"
          title="Marca este bug como duplicado de otro (mark_duplicate). Pasa a cancelled y queda linkeado al bug canónico."
        >
          <Button
            size="sm"
            variant="flat"
            color="default"
            startContent={<Copy size={14} />}
            onPress={() => onOpenAction("mark_duplicate")}
          >
            Marcar duplicado
          </Button>
        </AppTooltip>
      )}
      {canReopenBug && (
        <AppTooltip
          variant="action"
          title="Reabre un bug ya cerrado (ticket_op reopen_bug). Vuelve a status open con un motivo."
        >
          <Button
            size="sm"
            variant="bordered"
            color="warning"
            startContent={<RotateCcw size={14} />}
            onPress={() => onOpenAction("reopen_bug")}
          >
            Reabrir bug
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
      {canClaimForAutofix && (
        <AppTooltip
          variant="action"
          title="Override manual: enviar el bug al bot auto-fixer (ticket_op claim_for_autofix). Staff-only."
        >
          <Button
            size="sm"
            variant="bordered"
            color="default"
            startContent={<Bot size={14} />}
            onPress={() => onOpenAction("claim_for_autofix")}
          >
            Enviar al bot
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
      {canDerivateBug && (
        <AppTooltip
          variant="action"
          title="Suma un dev adicional al bug sin desasignar al actual (ticket_op derivate_bug). Útil para cross-stack o segunda opinión."
        >
          <Button
            size="sm"
            variant="flat"
            color="default"
            startContent={<Users size={14} />}
            onPress={() => onOpenAction("derivate_bug")}
          >
            Derivar
          </Button>
        </AppTooltip>
      )}

      {canSetPriority && (
        <AppTooltip
          variant="action"
          title="Cambiar la prioridad del plan (ticket_op set_priority)"
        >
          <Button
            size="sm"
            variant="flat"
            color="default"
            startContent={<Flag size={14} />}
            onPress={() => onOpenAction("set_priority")}
          >
            Prioridad
          </Button>
        </AppTooltip>
      )}
      {canSetDeadline && (
        <AppTooltip
          variant="action"
          title="Cambiar el deadline del plan (ticket_op set_deadline)"
        >
          <Button
            size="sm"
            variant="flat"
            color="default"
            startContent={<Calendar size={14} />}
            onPress={() => onOpenAction("set_deadline")}
          >
            Deadline
          </Button>
        </AppTooltip>
      )}

      {canClose && (
        <AppTooltip
          variant="action"
          title="Cerrar el plan con gates E2E + docs (close_plan). Opcionalmente notifica a los FE consumidores del service."
        >
          <Button
            size="sm"
            color="success"
            variant="flat"
            startContent={<CheckCircle2 size={14} />}
            onPress={() => onOpenAction("close")}
          >
            Cerrar plan
          </Button>
        </AppTooltip>
      )}
      {canCancel && (
        <AppTooltip
          variant="action"
          title="Cancelar el plan (update_plan status=cancelled). Cierre soft sin gates."
        >
          <Button
            size="sm"
            variant="flat"
            color="danger"
            startContent={<XCircle size={14} />}
            onPress={() => onOpenAction("cancel")}
          >
            Cancelar
          </Button>
        </AppTooltip>
      )}
      {canMarkReadyReview && (
        <AppTooltip
          variant="action"
          title="Override manual del bot: marcar listo para review humano (ticket_op mark_ready_review). Staff-only."
        >
          <Button
            size="sm"
            variant="light"
            color="success"
            startContent={<ClipboardCheck size={14} />}
            onPress={() => onOpenAction("mark_ready_review")}
          >
            Listo para review
          </Button>
        </AppTooltip>
      )}
      {canMarkNeedHuman && (
        <AppTooltip
          variant="action"
          title="Override manual del bot: escalar a humano (ticket_op mark_need_human). Staff-only."
        >
          <Button
            size="sm"
            variant="light"
            color="warning"
            startContent={<AlertOctagon size={14} />}
            onPress={() => onOpenAction("mark_need_human")}
          >
            Escalar a humano
          </Button>
        </AppTooltip>
      )}
      {canMarkAnswered && (
        <AppTooltip
          variant="action"
          title="Override manual del bot: cerrar sin fix con respuesta al reporter (ticket_op mark_answered). Staff-only."
        >
          <Button
            size="sm"
            variant="light"
            color="default"
            startContent={<MessageCircle size={14} />}
            onPress={() => onOpenAction("mark_answered")}
          >
            Responder sin fix
          </Button>
        </AppTooltip>
      )}
      {canBugHistory && (
        <AppTooltip
          variant="action"
          title="Ver el timeline enriquecido del bug (ticket_op bug_history): derivaciones, reaperturas, auto-fix, reclassify."
        >
          <Button
            size="sm"
            variant="light"
            color="default"
            startContent={<History size={14} />}
            onPress={() => onOpenAction("bug_history")}
          >
            Historial
          </Button>
        </AppTooltip>
      )}

      {errorMsg && (
        <Chip size="sm" color="danger" variant="flat">
          Error: {errorMsg}
        </Chip>
      )}
    </div>
  );
}
