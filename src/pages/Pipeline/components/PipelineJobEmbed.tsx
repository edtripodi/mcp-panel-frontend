import { Button } from "@heroui/button";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  DesignJob, FeatureJob, PlanPipelineState, TriageJob,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import type { PipelineModalView } from "../types/modalView";
import { PipelineModalBody } from "./PipelineModalBody";

export interface PipelineJobEmbedProps {
  pipeline: PlanPipelineState;
  onClose: () => void;
  /** Se dispara desde el chip del plan en el header del JobDetail. Cuando se
   *  provee, el chip pivotea el modal al detalle del plan. */
  onOpenPlan?: (planId: number) => void;
  /** Fallback para etapas no embebibles (hoy: `fix`) — navega a la vista
   *  clásica del pipeline / auto-fix. */
  onFallbackNavigate: () => void;
}

/** Wrapper que resuelve `pipeline.stage` + `pipeline.job_id` → JobDetail
 *  embebido dentro de un `<ModalContent>` externo (el de PlansModal). Fetchea
 *  el lite del job del endpoint correcto y delega la UI (detalle + forms de
 *  answer/approve/merge/requeue) a `PipelineModalBody`, el mismo case-switch
 *  que usa `/pipeline`. Para stage `fix` (auto-fixer del bot) mostramos un
 *  fallback con navegación — el FixJobDetailModal es un modal top-level y no
 *  se embebe. */
export function PipelineJobEmbed({
  pipeline, onClose, onOpenPlan, onFallbackNavigate,
}: PipelineJobEmbedProps) {
  const stage = pipeline.stage;
  const jobId = pipeline.job_id;

  if (stage === "fix" || stage == null) {
    return (
      <FallbackStage
        reason={stage === "fix" ? "fix" : "unknown"}
        onNavigate={onFallbackNavigate}
        onClose={onClose}
      />
    );
  }

  return (
    <StageJobFetcher
      stage={stage}
      jobId={jobId}
      onClose={onClose}
      onOpenPlan={onOpenPlan}
    />
  );
}

interface StageJobFetcherProps {
  stage: "triage" | "design" | "feature";
  jobId: number;
  onClose: () => void;
  onOpenPlan?: (planId: number) => void;
}

function StageJobFetcher({
  stage, jobId, onClose, onOpenPlan,
}: StageJobFetcherProps) {
  // Reusamos las mismas queryKeys que `*JobDetail` internamente
  // (`getTriageJob` / `getDesignJob` / `getFeatureJob`) para que este fetch
  // bootstrap alimente el cache que el detalle refetchea después — evita el
  // doble request.
  const { data: lite, isLoading, error } = useQuery({
    queryKey: [STAGE_TO_QUERY_KEY[stage], jobId],
    queryFn: async () => {
      const path = STAGE_TO_PATH[stage];
      const res = await mcp.get(`${path}/${jobId}`);
      return res.data as TriageJob | DesignJob | FeatureJob;
    },
  });

  const [view, setView] = useState<PipelineModalView>(null);

  // Seed inicial: cuando el lite resuelve, entramos al detalle
  // correspondiente. Reset a null cuando cambia el job (por si el user pivotea
  // entre acciones y vuelve).
  useEffect(() => {
    if (!lite) return;
    if (view != null) return;
    if (stage === "triage") setView({ kind: "triage_detail", job: lite as TriageJob });
    else if (stage === "design") setView({ kind: "design_detail", job: lite as DesignJob });
    else setView({ kind: "feature_detail", job: lite as FeatureJob });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lite, stage]);

  if (isLoading) {
    return (
      <div className="p-6 flex-1 min-h-0">
        <Spinner size="sm" label="Cargando job del pipeline…" />
      </div>
    );
  }
  if (error || !lite) {
    return (
      <div className="p-6 flex-1 min-h-0">
        <ApiErrorMessage
          error={error ?? new Error(`Job #${jobId} no encontrado.`)}
        />
      </div>
    );
  }
  if (!view) {
    return (
      <div className="p-6 flex-1 min-h-0">
        <Spinner size="sm" label="Preparando detalle…" />
      </div>
    );
  }

  return (
    <PipelineModalBody
      view={view}
      onClose={onClose}
      onSetView={setView}
      onOpenPlan={onOpenPlan}
    />
  );
}

const STAGE_TO_PATH = {
  triage: "/api/management/triage_jobs",
  design: "/api/management/design_jobs",
  feature: "/api/management/feature_jobs",
} as const;

const STAGE_TO_QUERY_KEY = {
  triage: "getTriageJob",
  design: "getDesignJob",
  feature: "getFeatureJob",
} as const;

interface FallbackStageProps {
  reason: "fix" | "unknown";
  onNavigate: () => void;
  onClose: () => void;
}

function FallbackStage({ reason, onNavigate, onClose }: FallbackStageProps) {
  const message = reason === "fix"
    ? "Este plan está en la fase de auto-fix del bot; el detalle vive en "
      + "otra vista (Bugs · Auto-fix) y no se embebe acá."
    : "No pudimos identificar la etapa del pipeline para este plan.";
  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg font-semibold text-foreground">
          Pipeline en fase no embebible
        </h2>
      </header>
      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6">
        <p className="text-sm text-default-600">{message}</p>
      </main>
      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cancelar</Button>
        <Button
          size="sm"
          color="primary"
          startContent={<ExternalLink size={14} />}
          onPress={onNavigate}
        >
          Abrir vista clásica
        </Button>
      </footer>
    </div>
  );
}
