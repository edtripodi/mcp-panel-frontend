import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Select, SelectItem } from "@heroui/select";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Info } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import { PLAN_KIND_LABELS } from "../../../api/labels";
import type { PlanFull, PlanKind, PlanStatus } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

type ReclassifyKind = "bug" | "feature_request";

interface ReclassifyResponse {
  id: number;
  kind: PlanKind;
  status: PlanStatus;
  /** El server emite true si la reclasificación a 'bug' encoló un fix_job
   *  nuevo (la decisión humana saltea el clasificador automático). */
  fix_job_queued?: boolean;
}

export interface PlanReclassifyFormProps {
  plan: PlanFull;
  onSuccess: (resp: ReclassifyResponse) => void;
  onCancel: () => void;
}

/** Override humano del triage automático (plan 1340 cerrado). Reclasifica
 *  entre 'bug' y 'feature_request'. POST /api/management/plans/{id}/reclassify
 *  (EndpointDoc 2045). Gateado por capability `reclassify` sobre el scope
 *  del plan (el botón en PlanActions ya verifica con `has(...)`); igual el
 *  endpoint valida server-side. */
export function PlanReclassifyForm({
  plan, onSuccess, onCancel,
}: PlanReclassifyFormProps) {
  // Default = opuesto al kind actual. Si el plan no es bug ni feature_request,
  // no debería llegar acá (el botón está gateado), pero por defensa caemos a
  // 'feature_request' como destino (no encola fix_job).
  const initialTarget: ReclassifyKind =
    plan.kind === "bug" ? "feature_request" : "bug";
  const [newKind, setNewKind] = useState<ReclassifyKind>(initialTarget);
  const qc = useQueryClient();

  const reclassify = useMutation({
    mutationFn: async () => (
      await mcp.post<ReclassifyResponse>(
        `/api/management/plans/${plan.id}/reclassify`,
        { new_kind: newKind },
      )
    ).data,
    onSuccess: (resp) => {
      qc.invalidateQueries({ queryKey: ["getPlan", plan.id] });
      qc.invalidateQueries({ queryKey: ["getListarPlans"] });
      qc.invalidateQueries({ queryKey: ["getMisPlans"] });
      if (resp.fix_job_queued) {
        qc.invalidateQueries({ queryKey: ["getListarFixJobsGlobal"] });
        qc.invalidateQueries({ queryKey: ["getPlanFixJobs", plan.id] });
      }
      onSuccess(resp);
    },
  });

  const currentLabel = PLAN_KIND_LABELS[plan.kind] ?? plan.kind;
  const targetLabel = PLAN_KIND_LABELS[newKind] ?? newKind;
  const isNoOp = (newKind as PlanKind) === plan.kind;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Reclasificar plan
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Override humano del triage automático. La decisión es autoritativa:
          si elegís <em>bug</em>, el plan se encola directo al auto-fixer
          (saltea el clasificador).
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-default-500">Actual:</span>
          <Chip size="sm" variant="bordered" color="default">
            {currentLabel}
          </Chip>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <Select
          size="sm"
          variant="bordered"
          label="Nuevo tipo"
          isRequired
          selectedKeys={new Set([newKind])}
          onSelectionChange={(keys) => {
            const k = Array.from(keys)[0] as ReclassifyKind | undefined;
            if (k) setNewKind(k);
          }}
          aria-label="Nuevo tipo del plan"
        >
          <SelectItem
            key="bug"
            textValue="Bug"
            description="Defecto real sobre superficie existente — entra al auto-fixer."
          >
            Bug
          </SelectItem>
          <SelectItem
            key="feature_request"
            textValue="Feature request"
            description="Pedido de superficie nueva — queda como backlog humano/PM."
          >
            Feature request
          </SelectItem>
        </Select>

        {newKind === "bug" && plan.kind !== "bug" && (
          <div className="bg-warning-50 border border-warning-200 rounded-md p-3 flex gap-2">
            <AlertTriangle
              size={16}
              className="text-warning shrink-0 mt-0.5"
            />
            <div className="text-xs text-warning-700 space-y-1">
              <p className="font-medium">
                Esto encola el bot de auto-fix directo.
              </p>
              <p>
                Cualquier <code>triage_job</code> pendiente sobre el plan se
                cancela. El bot puede empezar a trabajar sin pasar por el
                clasificador automático.
              </p>
            </div>
          </div>
        )}

        {newKind === "feature_request" && plan.kind !== "feature_request" && (
          <div className="bg-default-100 border border-default-200 rounded-md p-3 flex gap-2">
            <Info size={16} className="text-default-500 shrink-0 mt-0.5" />
            <div className="text-xs text-default-600 space-y-1">
              <p className="font-medium">
                El plan deja de ser candidato a auto-fix.
              </p>
              <p>
                Queda como backlog para humano/PM. Si tenía corridas previas
                del bot, no se cancelan — pero no se encolan nuevas.
              </p>
            </div>
          </div>
        )}

        {isNoOp && (
          <p className="text-xs text-default-500">
            El plan ya es <strong>{targetLabel}</strong>. Cambiá la opción
            para reclasificar.
          </p>
        )}

        {reclassify.isError && <ApiErrorMessage error={reclassify.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onCancel}>Cancelar</Button>
        <Button
          size="sm"
          color={newKind === "bug" ? "warning" : "primary"}
          isDisabled={isNoOp || reclassify.isPending}
          isLoading={reclassify.isPending}
          onPress={() => reclassify.mutate()}
        >
          Reclasificar a {targetLabel}
        </Button>
      </footer>
    </div>
  );
}
