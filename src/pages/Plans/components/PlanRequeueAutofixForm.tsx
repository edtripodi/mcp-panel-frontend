import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Textarea } from "@heroui/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { AlertTriangle, RotateCw, Sparkles } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  PlanFull, PostRequeueAutofixResponse,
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
 *  decide sola dónde re-encolar (triage vs fixer).
 *
 *  Gate real (EndpointDoc id 2461): `read_public` sobre el scope del plan
 *  — si podés VER el job, podés reencolarlo. Reintentar el bot es
 *  inofensivo (no asigna, no cierra, no pisa trabajo); el control fino va
 *  por ESTADO del plan, no por capability. El FE no bloquea el botón: el
 *  endpoint valida server-side y los errores tipados se muestran acá. */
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
  plan, resp, onDone,
}: {
  plan: PlanFull;
  resp: PostRequeueAutofixResponse;
  onDone: () => void;
}) {
  const isTriage = resp.action === "triage_requeued";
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
          <div className="flex flex-wrap items-center gap-2">
            <Chip size="sm" variant="flat" color="success">
              {isTriage ? "Triage encolado" : "Fixer encolado"}
            </Chip>
            {isTriage && resp.triage_job != null && (
              <Chip size="sm" variant="flat" color="default">
                triage_job #{resp.triage_job}
              </Chip>
            )}
            {!isTriage && resp.from_status && (
              <Chip size="sm" variant="flat" color="default">
                venía de: {resp.from_status}
              </Chip>
            )}
          </div>
          <p className="text-xs text-success-700">
            {isTriage
              ? "El triage se re-encoló con attempts=0. El plan vuelve a triaging y el bot lo va a re-clasificar antes de decidir el fix."
              : "El plan pasó a open y se creó un fix_job nuevo (hereda la difficulty del anterior). El bot lo va a tomar cuando esté libre."}
          </p>
          {!isTriage && resp.enqueued === false && (
            <p className="text-xs text-warning-700">
              El BE aceptó el pedido pero el fix_job no quedó en cola todavía.
              Verificá el estado del plan en unos segundos.
            </p>
          )}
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

/** Mapa `data.error` (code tipado del BE) → mensaje humano específico al
 *  re-encolado. Los codes salen del EndpointDoc oficial (id 2461); el
 *  payload del MCP sigue la convención `{ error: "<code>", detail }`
 *  (ver `extractApiError`). Fallback al ApiErrorMessage genérico cuando el
 *  code no matchea (cubre 401/403 de acceso sin duplicar copy). */
function RequeueErrorMessage({ error }: { error: unknown }) {
  if (error instanceof AxiosError) {
    const code = (error.response?.data as { error?: unknown } | undefined)?.error;
    const custom = typeof code === "string" ? REQUEUE_ERROR_BY_CODE[code] : undefined;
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

const REQUEUE_ERROR_BY_CODE: Record<string, RequeueErrorText> = {
  not_autofixable: {
    title: "Este plan no es auto-fixable",
    hint:
      "El BE lo rechazó como no candidato al bot: tiene que ser kind=bug "
      + "sobre un scope de service.",
  },
  plan_not_found: {
    title: "El plan no existe",
    hint:
      "No se encontró el plan a re-encolar. Refrescá la lista; puede haber "
      + "sido borrado o fusionado.",
  },
  plan_terminal: {
    title: "El plan está cerrado",
    hint:
      "Está en estado terminal (done / cancelled). Reabrilo primero con "
      + "reopen_bug y después reintentá el auto-fix.",
  },
  not_failed: {
    title: "El plan no está fallido",
    hint:
      "Lo tiene un humano (in_progress) o hay un fix esperando merge "
      + "(ready_review). El re-encolado solo aplica a corridas fallidas.",
  },
  already_active: {
    title: "Ya hay una corrida activa",
    hint:
      "Existe un fix_job o triage_job en curso (queued / running / "
      + "verifying) para este plan. Esperá a que termine antes de re-encolar.",
  },
  autofix_unavailable: {
    title: "Servicio de auto-fix no disponible",
    hint:
      "La infra de fix_jobs/triage_jobs no está disponible. Reintentá en "
      + "unos minutos; si persiste, avisá al equipo de backend.",
  },
};
