import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { FileText, HelpCircle, Maximize2 } from "lucide-react";
import { designJobStatusColor, designJobStatusLabel } from "../api/labels";
import type { DesignJob } from "../api/types";
import { FeatureRefChip } from "./FeatureRefChip";

export interface DesignJobCardProps {
  job: DesignJob;
  onOpenDetail: (job: DesignJob) => void;
  showServiceSlug?: boolean;
}

/** Card de una corrida del designer (Fase B). Chips de status + badges de
 *  preguntas abiertas / diseño listo, con contador de rounds. */
export function DesignJobCard({
  job, onOpenDetail, showServiceSlug = false,
}: DesignJobCardProps) {
  return (
    <li className="border border-default-200 rounded-md p-3 space-y-2 hover:border-default-300 transition-colors">
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-xs text-default-500">job #{job.id}</code>
        <FeatureRefChip planId={job.plan_id} />
        <Chip size="sm" variant="flat" color={designJobStatusColor(job.status)}>
          {designJobStatusLabel(job.status)}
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
        {job.has_design && (
          <Chip
            size="sm"
            variant="flat"
            color="success"
            startContent={<FileText size={12} />}
          >
            Diseño listo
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
      <p className="text-xs text-default-500">
        {job.rounds === 1 ? "1 ronda" : `${job.rounds} rondas`} de ping-pong
      </p>
    </li>
  );
}
