import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { PlanFull } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { SelectSprint } from "./SelectSprint";

export interface PlanLinkSprintFormProps {
  plan: PlanFull;
  onSuccess: () => void;
  onCancel: () => void;
}

/** Linkear plan a sprint. Sprint picker = `SelectSprint` que fetchea
 *  `GET /api/management/sprints/mine`. Submit = `POST /plans/{id}/sprint`
 *  con `{sprint_id}`. */
export function PlanLinkSprintForm({
  plan, onSuccess, onCancel,
}: PlanLinkSprintFormProps) {
  const [selectedSprintId, setSelectedSprintId] = useState<number | null>(null);
  const qc = useQueryClient();

  const link = useMutation({
    mutationFn: async (sprintId: number) => (
      await mcp.post(`/api/management/plans/${plan.id}/sprint`, {
        sprint_id: sprintId,
      })
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getPlan", plan.id] });
      qc.invalidateQueries({ queryKey: ["getListarPlans"] });
      qc.invalidateQueries({ queryKey: ["getMisPlans"] });
      qc.invalidateQueries({ queryKey: ["getListarPlanEvents", plan.id] });
      onSuccess();
    },
  });

  const canSubmit = selectedSprintId !== null && !link.isPending;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Linkear plan #{plan.id} a sprint
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <SelectSprint
          value={selectedSprintId}
          onChange={setSelectedSprintId}
          scopeType={plan.scope_type}
          scopeId={plan.scope_id}
          isRequired
        />

        {plan.sprint_id != null && (
          <Chip size="sm" color="warning" variant="flat">
            Atención: este plan ya está linkeado al sprint #{plan.sprint_id}.
            Linkearlo a otro lo va a relink (no duplica).
          </Chip>
        )}

        {link.isError && <ApiErrorMessage error={link.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onCancel}>Cancelar</Button>
        <Button
          size="sm"
          color="primary"
          isDisabled={!canSubmit}
          isLoading={link.isPending}
          onPress={() => {
            if (selectedSprintId !== null) link.mutate(selectedSprintId);
          }}
        >
          Linkear
        </Button>
      </footer>
    </div>
  );
}
