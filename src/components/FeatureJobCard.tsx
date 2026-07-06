import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { GitBranch, GitCommitHorizontal, HelpCircle, Maximize2 } from "lucide-react";
import { Tooltip } from "@heroui/tooltip";
import { featureJobStatusColor, featureJobStatusLabel } from "../api/labels";
import type { FeatureJob } from "../api/types";
import { FeatureRefChip } from "./FeatureRefChip";
import { VerdictChip } from "./VerdictChip";

export interface FeatureJobCardProps {
  job: FeatureJob;
  onOpenDetail: (job: FeatureJob) => void;
  showServiceSlug?: boolean;
}

/** Card de una corrida del executor (Fase C). Chips de status + verdicts
 *  V1/V2/V3 cuando existen + branch/commit del intento. */
export function FeatureJobCard({
  job, onOpenDetail, showServiceSlug = false,
}: FeatureJobCardProps) {
  const shortSha = job.commit_sha ? job.commit_sha.slice(0, 7) : null;
  const v = job.verdicts;

  return (
    <li className="border border-default-200 rounded-md p-3 space-y-2 hover:border-default-300 transition-colors">
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-xs text-default-500">job #{job.id}</code>
        <FeatureRefChip planId={job.plan_id} />
        <Chip size="sm" variant="flat" color={featureJobStatusColor(job.status)}>
          {featureJobStatusLabel(job.status)}
        </Chip>
        {job.has_questions && (
          <Chip
            size="sm"
            variant="flat"
            color="warning"
            startContent={<HelpCircle size={12} />}
          >
            Preguntas abiertas
          </Chip>
        )}
        {showServiceSlug && job.service_slug && (
          <Chip size="sm" variant="flat" color="default">
            <code className="text-xs">{job.service_slug}</code>
          </Chip>
        )}
        <div className="ml-auto">
          <Button
            size="sm"
            variant="flat"
            color="primary"
            startContent={<Maximize2 size={14} />}
            onPress={() => onOpenDetail(job)}
          >
            Ver detalle
          </Button>
        </div>
      </div>

      {job.plan_title && (
        <p className="text-sm text-foreground font-medium">{job.plan_title}</p>
      )}

      {v && (v.diff || v.e2e || v.security) && (
        <div className="flex flex-wrap gap-1.5">
          {v.diff && <VerdictChip dimension="diff" verdict={v.diff} />}
          {v.e2e && <VerdictChip dimension="e2e" verdict={v.e2e} />}
          {v.security && <VerdictChip dimension="security" verdict={v.security} />}
        </div>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-default-600">
        <span className="text-default-500">
          {job.rounds === 1 ? "1 ronda" : `${job.rounds} rondas`}
        </span>
        {job.branch && (
          <span className="flex items-center gap-1">
            <GitBranch size={12} className="text-default-400" />
            <code>{job.branch}</code>
          </span>
        )}
        {shortSha && (
          <Tooltip content={job.commit_sha ?? ""}>
            <span className="flex items-center gap-1">
              <GitCommitHorizontal size={12} className="text-default-400" />
              <code>{shortSha}</code>
            </span>
          </Tooltip>
        )}
      </div>
    </li>
  );
}
