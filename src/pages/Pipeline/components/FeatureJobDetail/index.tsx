import { Button } from "@heroui/button";
import { Spinner } from "@heroui/spinner";
import { Tab, Tabs } from "@heroui/tabs";
import { useQuery } from "@tanstack/react-query";
import {
  GitMerge, MessageSquare, RotateCw,
} from "lucide-react";
import { useMemo, useState } from "react";
import { mcp } from "../../../../api/managementClient";
import type { FeatureJob } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import type { PipelineModalView } from "../../types/modalView";
import { useAnswerFeatureJob } from "../../hooks/useFeatureJobMutations";
import { latestVerdicts } from "../../utils/featureVerdicts";
import { useAnswerDraft } from "../../utils/useAnswerDraft";
import { distinctValidators } from "../../utils/verdictCounts";
import { buildCopyText } from "./buildCopyText";
import { FeatureJobHeader } from "./FeatureJobHeader";
import { RawJsonTab } from "./tabs/RawJsonTab";
import { ResourcesTab } from "./tabs/ResourcesTab";
import { RoundsTab } from "./tabs/RoundsTab";
import { SummaryTab } from "./tabs/SummaryTab";
import { VerificationTab } from "./tabs/VerificationTab";

// Claves de las sub-tabs del detalle. La activa se guarda en `useState`
// local — decisión deliberada: el modal no está ruteado, así que
// URL-params introducirían colisiones con el sp del outer page sin
// ganancia de deep-link (el modal se abre por selección de card).
type SubTab = "summary" | "verification" | "rounds" | "resources" | "raw";

const DEFAULT_TAB: SubTab = "summary";

export interface FeatureJobDetailProps {
  /** Job lite de la card (fallback + service_slug); se refetchea el detalle. */
  lite: FeatureJob;
  onClose: () => void;
  /** Pivotea a una vista de acción sobre el job ya resuelto. */
  onOpenAction: (view: PipelineModalView) => void;
  /** Abre el modal de detalle del plan asociado. Cuando no se provee, el
   *  chip del plan queda estático. */
  onOpenPlan?: (planId: number) => void;
  /** `"management"` (default) muestra los botones de acción del footer;
   *  `"audit"` los oculta — el detalle queda como consulta de infra. */
  variant?: "management" | "audit";
}

/** Detalle de una corrida del executor (`GET /feature_jobs/{id}`).
 *
 *  Rediseño 2026-07: shell con sub-tabs internas (Resumen / Verificación /
 *  Rondas / Recursos / JSON) para superficiar toda la data del payload sin
 *  scroll gigante. El header y footer son sticky; el contenido de cada tab
 *  se contiene en su propia superficie.
 *
 *  Expone answer (gate read_public, inline en el warning card del Resumen),
 *  approve_merge y requeue (gate staff-BE del slug o admin). */
export function FeatureJobDetail({
  lite, onClose, onOpenAction, onOpenPlan, variant = "management",
}: FeatureJobDetailProps) {
  const jobId = lite.id;
  const { data, isLoading, error } = useQuery({
    queryKey: ["getFeatureJob", jobId],
    queryFn: async () => (
      await mcp.get<FeatureJob>(`/api/management/feature_jobs/${jobId}`)
    ).data,
    // Polling 5s cuando hay un worker vivo (FR MCP #1868). El worker es campo
    // aditivo del detail response, así que refrescar el detalle refresca el
    // bloque `WorkerStatusBlock` sin fetch dedicado. Cuando el job termina
    // (`merged`/`failed`/`cancelled`) el server serializa `worker=null` y el
    // poll siguiente para el interval — no queda tráfico residual.
    refetchInterval: (query) =>
      query.state.data?.worker ? 5000 : false,
  });
  const job: FeatureJob | undefined = data ? { ...lite, ...data } : undefined;

  // Estado local del shell — ver comentario del type SubTab.
  const [tab, setTab] = useState<SubTab>(DEFAULT_TAB);
  const [selectedValidator, setSelectedValidator] = useState<string | null>(null);

  // Cuando el usuario pivotea desde el strip de Resumen a un verdict, seleccionamos
  // el validator y saltamos a Verificación en un solo click.
  const openVerdict = (validatorKey: string) => {
    setSelectedValidator(validatorKey);
    setTab("verification");
  };

  // Si no hay validator activo cuando entra a Verificación, tomamos el primero.
  const validators = useMemo(
    () => distinctValidators(job?.verdicts),
    [job?.verdicts],
  );
  const activeValidator = selectedValidator
    ?? (validators.length > 0 ? validators[0] : null);

  // Ronda máxima disponible — para el CTA "Rondas" que oculta el tab cuando
  // sólo hubo una ronda (nada que comparar).
  const hasMultipleRounds = useMemo(() => {
    if (!job?.verdicts?.length) return false;
    const rs = new Set(job.verdicts.map((v) => v.round));
    return rs.size > 1;
  }, [job?.verdicts]);

  // Precomputamos la cuenta de verdicts sólo para el badge de la tab.
  const latestCount = latestVerdicts(job?.verdicts).length;

  // Permisos por acción del server (FR MCP #1949). El BE ya incluye admin,
  // staff BE del slug/tech_lead y grants finos en cada boolean; el FE los
  // refleja tal cual y el server revalida al invocar. `undefined | null`
  // (payload viejo / cache) → falla cerrada: submit disabled.
  const perms = job?.permissions;
  const allowedAnswer = perms?.can_answer ?? false;
  const allowedApproveMerge = perms?.can_approve_merge ?? false;
  const allowedRequeue = perms?.can_requeue ?? false;

  // Visibilidad por status: cuándo cada acción TIENE SENTIDO (ortogonal al
  // permiso — el status decide si mostrar, el permiso decide si habilitar).
  const canAnswer = job?.status === "awaiting_answers";
  const canMerge = job?.status === "ready_review" || job?.status === "awaiting_merge";
  const canRequeue = job?.status === "need_human" || job?.status === "failed";
  // `interactive` alimenta el form de submit dentro del Resumen — gate compuesto:
  // status permite responder Y el server autoriza al caller.
  const interactive = variant === "management" && canAnswer && allowedAnswer;

  // Modo estructurado nuevo (FR MCP #2111): cuando el server manda
  // `questions[]`, el submit + resume viven dentro del `StructuredAnswerBlock`
  // renderizado por `SummaryTab`. El footer sticky con "Enviar respuestas" se
  // oculta — cada pregunta tiene su propio submit + hay botón "Retomar sesión"
  // integrado. El draft/answer legacy sigue vivo como fallback para jobs
  // viejos sin `questions[]`.
  const hasStructuredQuestions = (job?.questions?.length ?? 0) > 0;

  // Draft de respuesta vive en el shell para poder rendear el botón "Enviar
  // respuestas" en el footer sticky mientras los inputs viven adentro del
  // SummaryTab. Cuando el user cambia de tab los drafts persisten en state
  // + localStorage.
  const draft = useAnswerDraft("feature", jobId, job?.questions_md);
  const answer = useAnswerFeatureJob({ id: jobId, plan_id: lite.plan_id });

  const submitAnswer = () => {
    answer.mutate(draft.composed, {
      onSuccess: () => {
        draft.reset();
        setTab("summary");
      },
    });
  };

  const copyText = job ? buildCopyText(job) : undefined;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <FeatureJobHeader
        jobId={jobId}
        job={job}
        planId={lite.plan_id}
        planKindHint={lite.plan_kind}
        onOpenPlan={onOpenPlan}
        copyText={copyText}
      />

      {isLoading ? (
        <div className="p-6 flex-1 min-h-0">
          <Spinner size="sm" label="Cargando feature…" />
        </div>
      ) : error || !job ? (
        <div className="p-6 flex-1 min-h-0">
          <ApiErrorMessage error={error ?? new Error("Corrida no encontrada.")} />
        </div>
      ) : (
        <>
          <div className="px-4 md:px-6 border-b border-divider flex-shrink-0">
            <Tabs
              aria-label="Vistas del detalle del feature"
              selectedKey={tab}
              onSelectionChange={(k: React.Key) => setTab(String(k) as SubTab)}
              size="sm"
              variant="underlined"
              classNames={{ tabList: "gap-4 p-0", cursor: "bg-primary" }}
            >
              <Tab key="summary" title="Resumen" />
              <Tab
                key="verification"
                title={
                  <span className="flex items-center gap-1.5">
                    Verificación
                    {latestCount > 0 && (
                      <span className="text-[10px] font-mono text-default-400">
                        {latestCount}
                      </span>
                    )}
                  </span>
                }
              />
              {hasMultipleRounds && <Tab key="rounds" title="Rondas" />}
              <Tab key="resources" title="Recursos" />
              <Tab key="raw" title="JSON" />
            </Tabs>
          </div>

          <main className="flex-1 min-h-0 overflow-hidden">
            {tab === "summary" && (
              <SummaryTab
                job={job}
                onOpenPlan={onOpenPlan}
                onSelectVerdict={openVerdict}
                answerDraft={interactive ? draft : null}
                answerError={interactive && answer.isError ? answer.error : null}
                onResumed={onClose}
              />
            )}
            {tab === "verification" && (
              <VerificationTab
                job={job}
                selectedValidator={activeValidator}
                onSelectValidator={setSelectedValidator}
              />
            )}
            {tab === "rounds" && hasMultipleRounds && (
              <RoundsTab
                job={job}
                onOpenVerdict={(_round, key) => openVerdict(key)}
              />
            )}
            {tab === "resources" && <ResourcesTab job={job} />}
            {tab === "raw" && <RawJsonTab job={job} />}
          </main>
        </>
      )}

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap items-center justify-end gap-2 flex-shrink-0">
        {interactive && job && draft.isStructured && !hasStructuredQuestions && (
          <span className="text-xs text-default-500 mr-auto">
            {draft.answeredCount} de {draft.questions.length} respondidas
          </span>
        )}
        {interactive && job && !hasStructuredQuestions && (
          <Button
            size="sm"
            color="primary"
            startContent={<MessageSquare size={14} />}
            isDisabled={!draft.canSubmit || answer.isPending}
            isLoading={answer.isPending}
            onPress={submitAnswer}
          >
            {draft.isStructured ? "Enviar respuestas" : "Enviar respuesta"}
          </Button>
        )}
        {variant === "management" && job && canRequeue && (
          <GatedDecisionButton
            allowed={allowedRequeue}
            color="warning"
            icon={<RotateCw size={14} />}
            label="Reintentar"
            onPress={() => onOpenAction({ kind: "feature_requeue", job })}
          />
        )}
        {variant === "management" && job && canMerge && (
          <GatedDecisionButton
            allowed={allowedApproveMerge}
            color="success"
            icon={<GitMerge size={14} />}
            label="Aprobar merge"
            onPress={() => onOpenAction({ kind: "feature_merge", job })}
          />
        )}
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}

/** Botón de decisión (merge/requeue) gateado por staff-signal. Cuando no
 *  está permitido, va disabled con tooltip (no se esconde: comunica que la
 *  acción existe pero requiere permiso). */
function GatedDecisionButton({
  allowed, color, icon, label, onPress,
}: {
  allowed: boolean;
  color: "success" | "warning";
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
}) {
  if (allowed) {
    return (
      <Button size="sm" color={color} startContent={icon} onPress={onPress}>
        {label}
      </Button>
    );
  }
  return (
    <AppTooltip variant="action" title="Requiere ser staff del backend del slug o admin.">
      <span>
        <Button size="sm" color={color} isDisabled startContent={icon}>
          {label}
        </Button>
      </span>
    </AppTooltip>
  );
}
