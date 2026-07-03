import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Textarea } from "@heroui/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { AlertTriangle, RotateCw, Sparkles } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  PlanFull, PostRequeueAutofixResponse, RequeueAutofixAction,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

export interface PlanRequeueAutofixFormProps {
  plan: PlanFull;
  /** Se invoca con la respuesta del BE (qué se re-encoló). El caller
   *  decide si vuelve al detail, cierra el modal, o navega a otro lado. */
  onSuccess: (resp: PostRequeueAutofixResponse) => void;
  onCancel: () => void;
}

/** Re-encola una corrida fallida del bot de auto-fix. La lógica del BE
 *  decide sola dónde re-encolar (triage vs fixer). Gate por capability
 *  `reopen_bug` sobre el scope del plan; el botón que abre este form ya
 *  chequea con `has(...)`, igualmente el endpoint valida server-side.
 *
 *  Ver FR #1606 al MCP: el endpoint todavía no tiene EndpointDoc; los
 *  contratos usados acá derivan de la directiva de Giuliano (2026-07-03).
 *  Cuando el FR entregue, revalidar body/response contra el doc oficial. */
export function PlanRequeueAutofixForm({
  plan, onSuccess, onCancel,
}: PlanRequeueAutofixFormProps) {
  const [reason, setReason] = useState("");
  const qc = useQueryClient();

  const requeue = useMutation({
    mutationFn: async () => {
      const body: Record<string, unknown> = {};
      const trimmed = reason.trim();
      if (trimmed) body.reason = trimmed;
      return (
        await mcp.post<PostRequeueAutofixResponse>(
          `/api/management/autofix/plans/${plan.id}/requeue`,
          body,
        )
      ).data;
    },
    onSuccess: (resp) => {
      qc.invalidateQueries({ queryKey: ["getListarFixJobsGlobal"] });
      qc.invalidateQueries({ queryKey: ["getPlan", plan.id] });
      qc.invalidateQueries({ queryKey: ["getListarPlanEvents", plan.id] });
      qc.invalidateQueries({ queryKey: ["getPlanFixJobs", plan.id] });
      onSuccess(resp);
    },
  });

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Reencolar auto-fix
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Bug #{plan.id} · {plan.title}
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="bg-secondary-50 border border-secondary-200 rounded-md p-3 flex gap-2">
          <Sparkles size={16} className="text-secondary shrink-0 mt-0.5" />
          <div className="text-xs text-secondary-700 space-y-1">
            <p className="font-medium text-secondary-800">
              El BE decide dónde re-encolar
            </p>
            <p>
              Si la falla fue en <strong>triage</strong>: se re-encola el
              triage con <code>attempts=0</code> y el plan vuelve a{" "}
              <code>triaging</code>.
            </p>
            <p>
              Cualquier otro fallo: el plan pasa a <code>open</code>, se crea
              un <code>fix_job</code> nuevo heredando la <em>difficulty</em>{" "}
              del anterior y queda evento de auditoría.
            </p>
          </div>
        </div>

        <Textarea
          size="sm"
          variant="bordered"
          label="Motivo (opcional)"
          placeholder="Ej: 'Bot deslogueado durante ~2h, ya se restableció el /login.' Queda en el audit log."
          minRows={3}
          value={reason}
          onValueChange={setReason}
          description="Texto libre. Ayuda a que futuros devs entiendan por qué re-encolaste."
        />

        {requeue.isError && <RequeueErrorMessage error={requeue.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button
          size="sm"
          variant="light"
          onPress={onCancel}
          isDisabled={requeue.isPending}
        >
          Cancelar
        </Button>
        <Button
          size="sm"
          color="warning"
          startContent={<RotateCw size={14} />}
          isDisabled={requeue.isPending}
          isLoading={requeue.isPending}
          onPress={() => requeue.mutate()}
        >
          Reencolar
        </Button>
      </footer>
    </div>
  );
}

/** Confirmación visual del re-encolado. Se muestra dentro del modal antes
 *  de cerrarlo, para que el user vea qué se ejecutó (triage vs fixer). El
 *  consumidor (PlansModal) cierra a `detail` cuando el user aprieta OK. */
export function PlanRequeueAutofixSuccess({
  plan, action, onDone,
}: {
  plan: PlanFull;
  action: RequeueAutofixAction;
  onDone: () => void;
}) {
  const isTriage = action === "triage_requeued";
  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Re-encolado ✓
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Bug #{plan.id}
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-3">
        <div className="bg-success-50 border border-success-200 rounded-md p-3 space-y-2">
          <div className="flex items-center gap-2">
            <Chip size="sm" variant="flat" color="success">
              {isTriage ? "Triage encolado" : "Fixer encolado"}
            </Chip>
          </div>
          <p className="text-xs text-success-700">
            {isTriage
              ? "El triage se re-encoló con attempts=0. El plan vuelve a triaging y el bot lo va a re-clasificar antes de decidir el fix."
              : "El plan pasó a open y se creó un fix_job nuevo (hereda la difficulty del anterior). El bot lo va a tomar cuando esté libre."}
          </p>
        </div>
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex justify-end flex-shrink-0">
        <Button size="sm" color="primary" onPress={onDone}>
          Volver al detalle
        </Button>
      </footer>
    </div>
  );
}

// ---- Error rendering ------------------------------------------------

/** Mapa status → mensaje humano específico al re-encolado. Fallback al
 *  ApiErrorMessage genérico cuando el status no matchea nuestros casos.
 *  Ver FR #1606 al MCP: hoy el union de error codes se deriva del texto
 *  de la directiva. Cuando el EndpointDoc del BE liste `code`s tipados,
 *  refinar el switch para leer `error.response.data.error`. */
function RequeueErrorMessage({ error }: { error: unknown }) {
  if (error instanceof AxiosError) {
    const status = error.response?.status;
    const custom = REQUEUE_ERROR_BY_STATUS[status ?? -1];
    if (custom) {
      return (
        <div
          className="bg-danger-50 border border-danger-200 rounded-md p-3 flex gap-2"
          role="alert"
        >
          <AlertTriangle
            size={16}
            className="text-danger shrink-0 mt-0.5"
          />
          <div className="text-xs text-danger-700 space-y-1">
            <p className="font-medium text-danger-800">{custom.title}</p>
            <p>{custom.hint}</p>
          </div>
        </div>
      );
    }
  }
  return <ApiErrorMessage error={error} />;
}

interface RequeueErrorText {
  title: string;
  hint: string;
}

const REQUEUE_ERROR_BY_STATUS: Record<number, RequeueErrorText> = {
  400: {
    title: "Este plan no es auto-fixable",
    hint:
      "El BE lo rechazó como no candidato al bot. Chequeá que el plan sea "
      + "kind=bug y no esté en un estado terminal.",
  },
  403: {
    title: "Sin permiso para re-encolar",
    hint:
      "Necesitás la capability `reopen_bug` sobre el scope del plan (o "
      + "ser admin). Pedile a un admin que te dé el grant.",
  },
  409: {
    title: "El plan no admite re-encolar ahora",
    hint:
      "El BE respondió 409: el plan está en estado terminal (done / "
      + "cancelled) o ya tiene una corrida activa. Verificá el estado en "
      + "el header del detalle.",
  },
  503: {
    title: "Servicio de auto-fix no disponible",
    hint:
      "Reintentá en unos minutos. Si persiste, avisá al equipo de "
      + "backend — puede ser un problema de infra de fix_jobs.",
  },
};
