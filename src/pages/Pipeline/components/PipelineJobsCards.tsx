import { Spinner } from "@heroui/spinner";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { CompactJobCard, PIPELINE_JOB_KIND_LABEL } from "../../Sandbox/components/CompactJobCard";
import type { PipelineJob } from "../../Sandbox/components/CompactJobCard";
import type { PipelineStageOrAll } from "../hooks/useJobBucketCounts";
import type { JobBucket } from "../utils/jobBuckets";
import { JOB_BUCKET_LABELS } from "../utils/jobBuckets";

function stageCopyLabel(stage: PipelineStageOrAll): string {
  if (stage === "all") return "corridas";
  return `corridas de ${PIPELINE_JOB_KIND_LABEL[stage].toLowerCase()}`;
}

export interface PipelineJobsCardsProps {
  items: PipelineJob[];
  stage: PipelineStageOrAll;
  bucket: JobBucket;
  totalUnfiltered: number;
  isLoading: boolean;
  error: unknown;
  approx: boolean;
  onSelectJob: (job: PipelineJob) => void;
  hasServiceFilter: boolean;
  /** Ver `PipelineJobsTable` — cuando se provee, el header/empty state
   *  reflejan modo "búsqueda por ID". */
  focusPlanId?: number | null;
}

/** Vista "cards" del listado de jobs. Reusa `CompactJobCard` envuelta en un
 *  contenedor bordered para el look de grid (vs. la lista del sidebar). Grid
 *  1/2/3/4 col (sm/md/lg/xl). Click abre modal. */
export function PipelineJobsCards({
  items, stage, bucket, totalUnfiltered, isLoading, error, approx,
  onSelectJob, hasServiceFilter, focusPlanId,
}: PipelineJobsCardsProps) {
  if (isLoading && items.length === 0) {
    return <Spinner size="sm" label="Cargando jobs…" />;
  }
  if (error) return <ApiErrorMessage error={error} />;
  if (items.length === 0) {
    const label = stageCopyLabel(stage);
    return (
      <p className="text-default-500 mt-2">
        {focusPlanId != null
          ? `Sin ${label} para el plan #${focusPlanId}.`
          : bucket === "all"
          ? `Sin ${label} con los filtros actuales.`
          : `Sin ${label} en "${JOB_BUCKET_LABELS[bucket]}".`}
      </p>
    );
  }

  return (
    <div className="flex flex-col h-full gap-2">
      <div className="flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
        <p className="text-xs text-default-500">
          {focusPlanId != null ? (
            <>
              {items.length} para plan #{focusPlanId}
              {" · ID exacto ignora bucket/service/status"}
            </>
          ) : (
            <>
              {items.length} de {totalUnfiltered}
              {approx && <> · aprox. (cap {totalUnfiltered}+)</>}
              {bucket !== "all" && <> · filtro "{JOB_BUCKET_LABELS[bucket]}"</>}
            </>
          )}
        </p>
      </div>
      <div className="flex-1 min-h-0 overflow-auto">
        <div
          role="listbox"
          aria-label={`Jobs de ${stageCopyLabel(stage)}`}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3"
        >
          {items.map((entry) => (
            <div
              key={`${entry.kind}-${entry.job.id}`}
              className={
                "border border-divider rounded-md overflow-hidden "
                + "hover:border-primary/40 transition-colors"
              }
            >
              <CompactJobCard
                entry={entry}
                isSelected={false}
                showServiceSlug={!hasServiceFilter}
                onClick={() => onSelectJob(entry)}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
