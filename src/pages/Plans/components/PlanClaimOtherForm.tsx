import { Button } from "@heroui/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { PlanFull } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { LocalDevAutocomplete } from "../../../components/LocalDevAutocomplete";

export interface PlanClaimOtherFormProps {
  plan: PlanFull;
  onSuccess: () => void;
  onCancel: () => void;
}

/** Tech-lead asigna un bug team-routed a un miembro específico del team.
 *  Llama al MISMO endpoint que el self-claim (`POST /plans/{id}/claim`)
 *  pero pasando `{dev_email: X}`. Requiere capability
 *  `claim_task_for_others` (gate del server). */
export function PlanClaimOtherForm({
  plan, onSuccess, onCancel,
}: PlanClaimOtherFormProps) {
  const [devEmail, setDevEmail] = useState("");
  const qc = useQueryClient();

  const claim = useMutation({
    mutationFn: async (email: string) => (
      await mcp.post(`/api/management/plans/${plan.id}/claim`, {
        dev_email: email,
      })
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getPlan", plan.id] });
      qc.invalidateQueries({ queryKey: ["getListarPlans"] });
      qc.invalidateQueries({ queryKey: ["getListarPlanEvents", plan.id] });
      onSuccess();
    },
  });

  const canSubmit = devEmail.trim().length > 0 && !claim.isPending;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Claim a un miembro del team
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Plan #{plan.id} · team{" "}
          <code>{plan.assigned_team_role_slug ?? "—"}</code>
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <p className="text-sm text-default-700">
          Asigna el plan a un dev específico del team{" "}
          <code>{plan.assigned_team_role_slug ?? "—"}</code> (vía
          {" "}<code>claim_task</code> con <code>dev_email</code>). Requiere
          capability <code>claim_task_for_others</code>.
        </p>

        <LocalDevAutocomplete
          value={devEmail}
          onChange={setDevEmail}
          label="Dev"
          placeholder="Buscar miembro del team…"
          isRequired
        />

        {claim.isError && <ApiErrorMessage error={claim.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onCancel}>Cancelar</Button>
        <Button
          size="sm"
          color="primary"
          isDisabled={!canSubmit}
          isLoading={claim.isPending}
          onPress={() => claim.mutate(devEmail)}
        >
          Claim
        </Button>
      </footer>
    </div>
  );
}
