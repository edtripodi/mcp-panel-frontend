import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { Spinner } from "@heroui/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Pencil, RotateCw } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../../api/managementClient";
import type { DevLlmUsageRow } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { StatCard } from "../../../Metrics/components/StatCard";
import { formatUsd } from "../../../Metrics/utils/formatDuration";

export interface LlmUsageCardProps {
  devId: number;
}

type ActionMode = null | "budget" | "rotate";

interface BudgetUpdateResponse {
  dev_id: number;
  max_budget: number;
}

interface RotateKeyResponse {
  dev_id: number;
  /** El back devuelve metadata; el secreto en sí queda en el gateway. */
  key_alias?: string;
  rotated_at?: string;
}

export function LlmUsageCard({ devId }: LlmUsageCardProps) {
  const qc = useQueryClient();
  const { isAdmin, has } = useWorkspace();
  // Edit gating: MANAGE_DEVS global o admin. El back hard-gatea igual.
  const canEdit = isAdmin || has("manage_devs");

  const { data, isLoading, error } = useQuery({
    queryKey: ["getDevLlmUsage", devId],
    queryFn: async () => (
      await mcp.get<DevLlmUsageRow>(`/api/management/devs/${devId}/usage`)
    ).data,
  });

  const [mode, setMode] = useState<ActionMode>(null);
  const [budgetInput, setBudgetInput] = useState("");

  const patchBudget = useMutation({
    mutationFn: async (body: { max_budget: number }) => (
      await mcp.patch<BudgetUpdateResponse>(
        `/api/management/devs/${devId}/budget`, body,
      )
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getDevLlmUsage", devId] });
      qc.invalidateQueries({ queryKey: ["getLlmUsageGlobal"] });
      setMode(null);
      setBudgetInput("");
    },
  });

  const rotateKey = useMutation({
    mutationFn: async () => (
      await mcp.post<RotateKeyResponse>(
        `/api/management/devs/${devId}/llm_key/rotate`,
      )
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getDevLlmUsage", devId] });
      qc.invalidateQueries({ queryKey: ["getLlmUsageGlobal"] });
      setMode(null);
    },
  });

  const openBudgetEdit = () => {
    setBudgetInput(data?.max_budget != null ? String(data.max_budget) : "");
    setMode("budget");
  };

  const submitBudget = () => {
    const parsed = Number(budgetInput);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    patchBudget.mutate({ max_budget: parsed });
  };

  const budgetInputValid =
    budgetInput !== "" &&
    Number.isFinite(Number(budgetInput)) &&
    Number(budgetInput) >= 0;

  return (
    <Card shadow="sm">
      <CardHeader className="text-sm font-semibold text-foreground">
        Uso LLM (gateway LiteLLM)
      </CardHeader>
      <CardBody className="space-y-3">
        {isLoading ? (
          <Spinner size="sm" label="Cargando uso LLM…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : !data ? (
          <p className="text-sm text-default-500">No hay datos de uso LLM.</p>
        ) : !data.has_key ? (
          <p className="text-sm text-default-500">
            El dev aún no tiene virtual-key configurada en el gateway.
          </p>
        ) : (
          <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
            <div className="col-span-4 md:col-span-4 xl:col-span-4">
              <StatCard
                label="Gasto actual"
                value={formatUsd(data.spend)}
              />
            </div>
            <div className="col-span-4 md:col-span-4 xl:col-span-4">
              <StatCard
                label="Cap configurado"
                value={
                  data.max_budget != null
                    ? formatUsd(data.max_budget)
                    : "Sin cap"
                }
                description={data.budget_duration
                  ? `Período: ${data.budget_duration}` : undefined}
              />
            </div>
            <div className="col-span-4 md:col-span-4 xl:col-span-4">
              <StatCard
                label="% usado"
                value={
                  data.spend_pct != null
                    ? `${data.spend_pct.toFixed(0)}%`
                    : "Sin cap referente"
                }
                badge={
                  data.spend_pct != null && data.spend_pct >= 90
                    ? { text: "tope", color: "danger" }
                    : data.spend_pct != null && data.spend_pct >= 70
                      ? { text: "alerta", color: "warning" }
                      : undefined
                }
              />
            </div>
          </div>
        )}

        {data?.has_key && (
          <div className="flex flex-wrap items-center gap-2">
            <Chip size="sm" variant="flat" color="success">key activa</Chip>
            {canEdit && mode === null && (
              <>
                <Button
                  size="sm"
                  variant="flat"
                  startContent={<Pencil size={14} />}
                  onPress={openBudgetEdit}
                >
                  Editar cap
                </Button>
                <Button
                  size="sm"
                  variant="flat"
                  color="warning"
                  startContent={<RotateCw size={14} />}
                  onPress={() => setMode("rotate")}
                >
                  Rotar key
                </Button>
              </>
            )}
          </div>
        )}

        {mode === "budget" && (
          <div className="border border-default-200 rounded-md p-3 space-y-2">
            <p className="text-xs text-default-500">
              Cap mensual (USD). Período del back: <code>30d</code>. Subílo o
              bajálo según necesidad — la key existente se actualiza en LiteLLM.
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <Input
                size="sm"
                variant="bordered"
                label="max_budget"
                type="number"
                min={0}
                step={1}
                value={budgetInput}
                onValueChange={setBudgetInput}
                startContent={<KeyRound size={12} className="text-default-400" />}
                className="max-w-xs"
              />
              <Button
                size="sm"
                color="primary"
                isDisabled={!budgetInputValid}
                isLoading={patchBudget.isPending}
                onPress={submitBudget}
              >
                Guardar
              </Button>
              <Button
                size="sm"
                variant="light"
                onPress={() => { setMode(null); setBudgetInput(""); }}
              >
                Cancelar
              </Button>
            </div>
            {patchBudget.isError && (
              <ApiErrorMessage error={patchBudget.error} />
            )}
          </div>
        )}

        {mode === "rotate" && (
          <div className="border border-warning-200 rounded-md p-3 space-y-2 bg-warning-50">
            <p className="text-sm text-warning-700">
              ⚠ Vas a rotar la virtual-key. La key actual queda inválida — los
              procesos del dev que la usen van a empezar a fallar hasta cargar
              la nueva.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                color="warning"
                isLoading={rotateKey.isPending}
                onPress={() => rotateKey.mutate()}
              >
                Rotar ahora
              </Button>
              <Button
                size="sm"
                variant="light"
                onPress={() => setMode(null)}
              >
                Cancelar
              </Button>
            </div>
            {rotateKey.isError && (
              <ApiErrorMessage error={rotateKey.error} />
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
