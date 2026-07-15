import { Chip } from "@heroui/chip";
import { AlertTriangle } from "lucide-react";
import {
  designJobStatusColor, designJobStatusLabel,
  featureJobStatusColor, featureJobStatusLabel,
  PLAN_KIND_LABELS,
  triageClassificationColor, triageClassificationLabel,
  triageJobStatusColor, triageJobStatusLabel,
} from "../../../api/labels";
import { KIND_COLOR } from "../../Plans/utils/planChipColors";
import type {
  DesignJob, FeatureJob, PlanKind, TriageJob,
} from "../../../api/types";

export type PipelineJobKind = "triage" | "design" | "feature";

export type PipelineJob =
  | { kind: "triage"; job: TriageJob }
  | { kind: "design"; job: DesignJob }
  | { kind: "feature"; job: FeatureJob };

/** Label humano del kind del job — se usa como sustantivo en los cards del
 *  sidebar y en headers/copy text de los detail. Reemplaza al genérico "job"
 *  para que un `Triage #247` sea inequívocamente distinto de un `Feature #247`
 *  (los tres tipos comparten espacio de IDs y antes se veía "job #247" en los
 *  3, dependiendo del sub-tab activo). */
export const PIPELINE_JOB_KIND_LABEL: Record<PipelineJobKind, string> = {
  triage: "Triage",
  design: "Diseño",
  feature: "Feature",
};

export interface CompactJobCardProps {
  entry: PipelineJob;
  isSelected: boolean;
  showServiceSlug?: boolean;
  onClick: () => void;
}

/** Card compacta polimórfica del sidebar de /sandbox?view=pipeline. Un solo
 *  componente cubre triage/design/feature con la misma silueta (id +
 *  status chip + campos clave). `border-l-2` para marcar selección. */
export function CompactJobCard(
  { entry, isSelected, showServiceSlug, onClick }: CompactJobCardProps,
) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={isSelected}
      onClick={onClick}
      className={
        "w-full text-left px-3 py-2 flex flex-col gap-1 "
        + "border-l-2 transition-colors focus:outline-none "
        + "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset "
        + (isSelected
          ? "border-l-primary bg-primary-50 text-foreground"
          : "border-l-transparent hover:bg-default-100 text-foreground")
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <code className="text-xs font-semibold text-foreground">
            {PIPELINE_JOB_KIND_LABEL[entry.kind]} #{entry.job.id}
          </code>
          {showServiceSlug && entry.job.service_slug && (
            <code className="text-[10px] text-default-500">
              {entry.job.service_slug}
            </code>
          )}
        </div>
        <StatusChip entry={entry} />
      </div>

      {entry.kind === "triage" && (
        <TriageBody job={entry.job} />
      )}
      {entry.kind === "design" && (
        <DesignBody job={entry.job} />
      )}
      {entry.kind === "feature" && (
        <FeatureBody job={entry.job} />
      )}
    </button>
  );
}

function StatusChip({ entry }: { entry: PipelineJob }) {
  if (entry.kind === "triage") {
    return (
      <Chip
        size="sm"
        variant="flat"
        color={triageJobStatusColor(entry.job.status)}
      >
        {triageJobStatusLabel(entry.job.status)}
      </Chip>
    );
  }
  if (entry.kind === "design") {
    return (
      <Chip
        size="sm"
        variant="flat"
        color={designJobStatusColor(entry.job.status)}
      >
        {designJobStatusLabel(entry.job.status)}
      </Chip>
    );
  }
  return (
    <Chip
      size="sm"
      variant="flat"
      color={featureJobStatusColor(entry.job.status)}
    >
      {featureJobStatusLabel(entry.job.status)}
    </Chip>
  );
}

function PlanKindChip({ kind }: { kind: PlanKind | null | undefined }) {
  if (!kind) return null;
  return (
    <Chip size="sm" variant="flat" color={KIND_COLOR[kind]}>
      {PLAN_KIND_LABELS[kind] ?? kind}
    </Chip>
  );
}

function TriageBody({ job }: { job: TriageJob }) {
  return (
    <div className="flex flex-col gap-0.5 text-[11px]">
      <div className="flex items-center gap-1.5 flex-wrap">
        <PlanKindChip kind={job.plan_kind} />
        {job.classification && (
          <Chip
            size="sm"
            variant="flat"
            color={triageClassificationColor(job.classification)}
          >
            {triageClassificationLabel(job.classification)}
          </Chip>
        )}
        <code className="text-default-500">plan #{job.plan_id}</code>
      </div>
      {job.plan_title && (
        <span className="text-xs text-default-600 line-clamp-2 leading-snug">
          {job.plan_title}
        </span>
      )}
      {job.last_error && !job.classification && (
        <span className="inline-flex items-center gap-1 text-[10px] text-danger-600">
          <AlertTriangle size={10} aria-hidden />
          {job.last_error.slice(0, 60)}
          {job.last_error.length > 60 && "…"}
        </span>
      )}
    </div>
  );
}

function DesignBody({ job }: { job: DesignJob }) {
  return (
    <div className="flex flex-col gap-0.5 text-[11px]">
      <div className="flex items-center gap-1.5 flex-wrap text-default-500">
        <PlanKindChip kind={job.plan_kind} />
        <code>plan #{job.plan_id}</code>
        {job.rounds > 0 && (
          <span>{job.rounds} ronda{job.rounds === 1 ? "" : "s"}</span>
        )}
        {job.has_questions && (
          <Chip size="sm" variant="flat" color="warning">preguntas</Chip>
        )}
      </div>
      {job.plan_title && (
        <span className="text-xs text-default-600 line-clamp-2 leading-snug">
          {job.plan_title}
        </span>
      )}
    </div>
  );
}

function FeatureBody({ job }: { job: FeatureJob }) {
  return (
    <div className="flex flex-col gap-0.5 text-[11px]">
      <div className="flex items-center gap-1.5 flex-wrap text-default-500">
        <PlanKindChip kind={job.plan_kind} />
        <code>plan #{job.plan_id}</code>
        {job.branch && <code className="truncate max-w-[160px]">{job.branch}</code>}
      </div>
      {job.plan_title && (
        <span className="text-xs text-default-600 line-clamp-2 leading-snug">
          {job.plan_title}
        </span>
      )}
    </div>
  );
}
