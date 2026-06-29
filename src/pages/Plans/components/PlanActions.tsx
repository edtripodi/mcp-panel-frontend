import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bug, Check, CheckCircle2, Edit, Hand, Link2,
  MessageSquarePlus, Play, Shuffle, Unlink, UserCog, UserPlus,
} from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { PlanFull } from "../../../api/types";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { formatToolCall } from "../../../lib/formatToolCall";

// One-click actions van inline. Acciones con form (close/log_progress/update/
// assign) las dispara el parent via onOpenAction → cambia el modalView.

export type PlanActionKind =
  | "close" | "log_progress" | "update" | "assign" | "link_sprint"
  | "set_fixed" | "claim_other" | "reclassify";

export interface PlanActionsProps {
  plan: PlanFull;
  onOpenAction: (kind: PlanActionKind) => void;
}

export function PlanActions({ plan, onOpenAction }: PlanActionsProps) {
  const qc = useQueryClient();
  const { has } = useWorkspace();

  const canClaim = plan.assignee == null
    && plan.status !== "done"
    && plan.status !== "cancelled";
  // reclassify: override humano del triage. Solo aplica entre bug ↔
  // feature_request (los demás kinds no son reclasificables por endpoint).
  // El scope debe ser service o frontend_project — `has()` no resuelve cross/
  // global por scope_id arbitrario. Gate client-side; el server vuelve a
  // validar la capability igual.
  const isReclassifiableScope = plan.scope_type === "service"
    || plan.scope_type === "frontend_project";
  const canReclassify =
    (plan.kind === "bug" || plan.kind === "feature_request")
    && plan.status !== "done"
    && plan.status !== "cancelled"
    && isReclassifiableScope
    && has("reclassify", {
      type: plan.scope_type as "service" | "frontend_project",
      id: plan.scope_id,
    });
  // claim_other: tech_lead asigna a un miembro específico del team. Solo
  // tiene sentido cuando el plan está team-routed (assigned_team_role_slug
  // != null) y no hay un dev asignado todavía. El backend valida la
  // capability claim_task_for_others.
  const canClaimOther = canClaim
    && plan.assigned_team_role_slug != null;
  // start_work transiciona open → in_progress. Solo cuando el plan está
  // todavía sin arrancar — para drafts el flow es publicar primero.
  const canStartWork = plan.status === "open";
  const canClose = plan.status !== "done" && plan.status !== "cancelled";
  // set_fixed es específico para bugs: pasa a done + emite event 'fixed'
  // con commit_sha. Para plans/tasks/directives usar Cerrar.
  const canSetFixed = plan.kind === "bug"
    && plan.status !== "done"
    && plan.status !== "cancelled";

  const claim = useMutation({
    mutationFn: async () => (
      await mcp.post(`/api/management/plans/${plan.id}/claim`)
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getPlan", plan.id] });
      qc.invalidateQueries({ queryKey: ["getListarPlans"] });
    },
  });

  const unlinkSprint = useMutation({
    mutationFn: async () => (
      await mcp.delete(`/api/management/plans/${plan.id}/sprint`)
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getPlan", plan.id] });
      qc.invalidateQueries({ queryKey: ["getListarPlans"] });
    },
  });

  // start_work no tiene REST mirror — copiamos el comando para que el user
  // lo ejecute en Claude Code. Feedback inline tipo "Copiado ✓".
  const [startCopied, setStartCopied] = useState(false);
  const handleStartWork = async () => {
    const cmd = formatToolCall("start_work", { plan_id: plan.id });
    try {
      await navigator.clipboard.writeText(cmd);
      setStartCopied(true);
      setTimeout(() => setStartCopied(false), 1800);
    } catch {
      // best-effort
    }
  };

  const errorMsg = claim.error
    ? String((claim.error as Error)?.message ?? claim.error)
    : unlinkSprint.error
      ? String((unlinkSprint.error as Error)?.message ?? unlinkSprint.error)
      : null;

  return (
    <div className="flex flex-wrap items-center gap-2 mr-auto">
      {canClaim && (
        <Tooltip content="Toma el plan a tu cargo (POST /plans/{id}/claim)">
          <Button
            size="sm"
            color="primary"
            variant="flat"
            startContent={<Hand size={14} />}
            isLoading={claim.isPending}
            onPress={() => claim.mutate()}
          >
            Claim
          </Button>
        </Tooltip>
      )}

      {canClaimOther && (
        <Tooltip content="Tech-lead: asignar el bug a un miembro del team (requiere capability claim_task_for_others)">
          <Button
            size="sm"
            color="primary"
            variant="bordered"
            startContent={<UserPlus size={14} />}
            onPress={() => onOpenAction("claim_other")}
          >
            Claim a otro
          </Button>
        </Tooltip>
      )}

      {canStartWork && (
        <Tooltip content="Copia el comando start_work(plan_id) al portapapeles. Pegalo en Claude Code para arrancar el trabajo (necesario para que el tiempo invertido quede asociado).">
          <Button
            size="sm"
            color={startCopied ? "success" : "primary"}
            variant="flat"
            startContent={
              startCopied ? <Check size={14} /> : <Play size={14} />
            }
            onPress={handleStartWork}
          >
            {startCopied ? "Copiado" : "Empezar"}
          </Button>
        </Tooltip>
      )}

      <Tooltip content="Registrar un avance (log_progress)">
        <Button
          size="sm"
          variant="flat"
          color="default"
          startContent={<MessageSquarePlus size={14} />}
          onPress={() => onOpenAction("log_progress")}
        >
          Log
        </Button>
      </Tooltip>

      {canClose && (
        <Tooltip content="Cerrar el plan (close_plan con gates E2E)">
          <Button
            size="sm"
            variant="flat"
            color="success"
            startContent={<CheckCircle2 size={14} />}
            onPress={() => onOpenAction("close")}
          >
            Cerrar
          </Button>
        </Tooltip>
      )}

      {canSetFixed && (
        <Tooltip content="Marca el bug como fixed con un resumen + commit SHA (set_fixed). Pasa a done.">
          <Button
            size="sm"
            variant="flat"
            color="success"
            startContent={<Bug size={14} />}
            onPress={() => onOpenAction("set_fixed")}
          >
            Marcar fixed
          </Button>
        </Tooltip>
      )}

      {canReclassify && (
        <Tooltip content="Reclasifica entre bug y feature_request (override del clasificador automático). Reclasificar a bug encola el auto-fixer directo.">
          <Button
            size="sm"
            variant="bordered"
            color="default"
            startContent={<Shuffle size={14} />}
            onPress={() => onOpenAction("reclassify")}
          >
            Reclasificar
          </Button>
        </Tooltip>
      )}

      {plan.sprint_id != null ? (
        <Tooltip content={`Desligar del sprint #${plan.sprint_id}`}>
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
        </Tooltip>
      ) : (
        <Tooltip content="Asociar el plan a un sprint activo (link_plan_to_sprint)">
          <Button
            size="sm"
            color="default"
            variant="flat"
            startContent={<Link2 size={14} />}
            onPress={() => onOpenAction("link_sprint")}
          >
            Linkear sprint
          </Button>
        </Tooltip>
      )}

      <Tooltip content="Editar título/body/status/prioridad (update_plan)">
        <Button
          size="sm"
          variant="flat"
          color="default"
          startContent={<Edit size={14} />}
          onPress={() => onOpenAction("update")}
        >
          Editar
        </Button>
      </Tooltip>
      <Tooltip content="Reasignar a otro dev o team (assign_task)">
        <Button
          size="sm"
          variant="flat"
          color="default"
          startContent={<UserCog size={14} />}
          onPress={() => onOpenAction("assign")}
        >
          Reasignar
        </Button>
      </Tooltip>

      {errorMsg && (
        <Chip size="sm" color="danger" variant="flat">
          Error: {errorMsg}
        </Chip>
      )}
    </div>
  );
}
