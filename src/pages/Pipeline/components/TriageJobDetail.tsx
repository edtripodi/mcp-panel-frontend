import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import {
  triageClassificationColor, triageClassificationLabel,
  triageJobStatusColor, triageJobStatusLabel,
} from "../../../api/labels";
import type { TriageJob } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { CopyButton } from "../../../components/CopyButton";
import { FeatureRefChip } from "../../../components/FeatureRefChip";
import { PipelineTraceability } from "./PipelineTraceability";

/** Un triage clasificado como algo distinto de `bug` fue ruteado al pipeline
 *  de features → su plan es (o pasa a ser) un feature_request con flow. */
function isFeatureRoute(job: TriageJob): boolean {
  return !!job.classification && job.classification !== "bug";
}

function buildCopyText(job: TriageJob): string {
  return [
    `# Triage · job #${job.id}`,
    `Plan de origen: #${job.plan_id}`,
    `Service: ${job.service_slug ?? "—"}`,
    `Status: ${triageJobStatusLabel(job.status)}`,
    `Clasificación: ${triageClassificationLabel(job.classification)}`,
    typeof job.attempts === "number" ? `Intentos: ${job.attempts}` : null,
    "",
    "## Razonamiento",
    job.classification_detail?.trim() || "(sin detalle)",
  ].filter((l) => l !== null).join("\n");
}

export interface TriageJobDetailProps {
  /** Job lite de la card (fallback + service_slug); se refetchea el detalle. */
  lite: TriageJob;
  onClose: () => void;
}

/** Detalle de una corrida de triage (`GET /triage_jobs/{id}`): clasificación
 *  + razonamiento completo. Read-only (el override humano es `reclassify`,
 *  que vive en la sección Plans). */
export function TriageJobDetail({ lite, onClose }: TriageJobDetailProps) {
  const jobId = lite.id;
  const { data, isLoading, error } = useQuery({
    queryKey: ["getTriageJob", jobId],
    queryFn: async () => (
      await mcp.get<TriageJob>(`/api/management/triage_jobs/${jobId}`)
    ).data,
  });
  // Merge: el detalle puede no traer service_slug/plan_title; caemos al lite.
  const job: TriageJob | undefined = data
    ? { ...lite, ...data }
    : undefined;
  const featureRoute = job ? isFeatureRoute(job) : false;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg md:text-xl font-semibold text-foreground">
              Triage · job #{jobId}
            </h2>
            {job && (
              <Chip size="sm" variant="flat" color={triageJobStatusColor(job.status)}>
                {triageJobStatusLabel(job.status)}
              </Chip>
            )}
            {job?.classification && (
              <Chip
                size="sm"
                variant="bordered"
                color={triageClassificationColor(job.classification)}
              >
                {triageClassificationLabel(job.classification)}
              </Chip>
            )}
          </div>
          {job && (
            <CopyButton
              text={buildCopyText(job)}
              ariaLabel="Copiar el detalle del triage job"
              tooltip="Copiar el detalle del triage al portapapeles"
            />
          )}
        </div>
        {job && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-default-500">
            {featureRoute
              ? <FeatureRefChip planId={job.plan_id} />
              : (
                <Chip size="sm" variant="flat" color="default">
                  plan #{job.plan_id}
                </Chip>
              )}
            {job.service_slug && <code>{job.service_slug}</code>}
            {typeof job.attempts === "number" && (
              <span>{job.attempts} intento{job.attempts === 1 ? "" : "s"}</span>
            )}
          </div>
        )}
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        {isLoading ? (
          <Spinner size="sm" label="Cargando corrida…" />
        ) : error || !job ? (
          <ApiErrorMessage error={error ?? new Error("Corrida no encontrada.")} />
        ) : (
          <>
            {featureRoute && <PipelineTraceability planId={job.plan_id} />}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-default-500 uppercase">
                Razonamiento del clasificador
              </p>
              {job.classification_detail?.trim() ? (
                <p className="text-sm text-default-700 whitespace-pre-wrap">
                  {job.classification_detail}
                </p>
              ) : (
                <p className="text-sm text-default-400 italic">
                  {job.status === "done"
                    ? "El clasificador no dejó detalle del razonamiento."
                    : "Clasificación todavía en curso."}
                </p>
              )}
            </div>
          </>
        )}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
