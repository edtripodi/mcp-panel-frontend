import { Chip } from "@heroui/chip";
import { Clock, MessageCircleQuestion, X } from "lucide-react";
import {
  designJobStatusColor, designJobStatusLabel,
  featureJobStatusColor, featureJobStatusLabel,
} from "../../api/labels";
import { AppTooltip } from "../../components/ChartTooltipCard";
import type { JobContextCard } from "../../contexts/ChatPrefillContext";
import { formatDateTime } from "../Plans/utils/formatDateTime";

export interface ChatJobContextCardProps {
  context: JobContextCard;
  onDismiss: () => void;
}

/** Card en el header del panel del chat que resume el job del pipeline al que
 *  el usuario está contestando (se muestra apenas se abrió el chat con
 *  "Contestar preguntas"). Persiste hasta que el user la descarte o cierre el
 *  panel. Solo información — no dispara acciones sobre el job. */
export function ChatJobContextCard({ context, onDismiss }: ChatJobContextCardProps) {
  const {
    kind, jobId, planId, planTitle, serviceSlug, status, rounds,
    requestedAt, finishedAt, descriptionSnippet,
  } = context;

  const kindLabel = kind === "design" ? "Diseño" : "Feature";
  const statusLabel = status
    ? kind === "design"
      ? designJobStatusLabel(status as Parameters<typeof designJobStatusLabel>[0])
      : featureJobStatusLabel(status as Parameters<typeof featureJobStatusLabel>[0])
    : null;
  const statusColor = status
    ? kind === "design"
      ? designJobStatusColor(status as Parameters<typeof designJobStatusColor>[0])
      : featureJobStatusColor(status as Parameters<typeof featureJobStatusColor>[0])
    : "default";

  const roundsLabel = typeof rounds === "number"
    ? (rounds === 1 ? "1 ronda" : `${rounds} rondas`)
    : null;

  return (
    <div className="mx-3 mt-3 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2.5 flex flex-col gap-1.5 flex-shrink-0">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <MessageCircleQuestion size={14} className="text-primary shrink-0" />
          <span className="text-xs font-semibold text-primary uppercase tracking-wide truncate">
            Contestando a {kindLabel} · job #{jobId}
          </span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 text-primary/60 hover:text-primary transition"
          aria-label="Descartar contexto del job"
        >
          <X size={14} />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {statusLabel && (
          <Chip size="sm" variant="flat" color={statusColor}>
            {statusLabel}
          </Chip>
        )}
        {serviceSlug && (
          <code className="text-[11px] text-default-600 bg-content2 rounded px-1.5 py-0.5">
            {serviceSlug}
          </code>
        )}
        <code className="text-[11px] text-default-600 bg-content2 rounded px-1.5 py-0.5">
          plan #{planId}
        </code>
        {roundsLabel && (
          <span className="text-[11px] text-default-500">{roundsLabel}</span>
        )}
      </div>

      {(requestedAt || finishedAt) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-default-500">
          {requestedAt && (
            <AppTooltip variant="action" title={`Encolado: ${requestedAt}`}>
              <span className="flex items-center gap-1">
                <Clock size={10} className="text-default-400" />
                Encolado {formatDateTime(requestedAt)}
              </span>
            </AppTooltip>
          )}
          {finishedAt && (
            <AppTooltip variant="action" title={`Terminó: ${finishedAt}`}>
              <span>Terminó {formatDateTime(finishedAt)}</span>
            </AppTooltip>
          )}
        </div>
      )}

      {planTitle && (
        <p className="text-xs text-foreground line-clamp-2">
          {planTitle}
        </p>
      )}

      {descriptionSnippet && (
        <p className="text-[11px] text-default-500 italic line-clamp-2">
          {descriptionSnippet}
        </p>
      )}
    </div>
  );
}
