import { Chip } from "@heroui/chip";
import { formatDurationSeconds } from "../../../../../lib/formatDuration";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import type { PipelineHumanWaitSegment } from "../types/pipelineRunModel";

interface Props {
  segments: PipelineHumanWaitSegment[];
  totalWaitS: number;
}

/** Los handoffs al humano, con su costo **en tiempo**.
 *
 *  Es la mitad explicable del `idle_time_s` del ticket (la otra es la espera
 *  en cola, en `jobs[].queue_wait_s`). Una pregunta abierta se muestra como
 *  "en curso" y **no** suma al total: un contador que crece solo afirmaría una
 *  espera que todavía no terminó. */
export function PipelineRunQuestionsList({ segments, totalWaitS }: Props) {
  if (segments.length === 0) {
    return (
      <p className="text-xs text-default-400">
        Este ticket no le preguntó nada a un humano.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-default-500">
        {segments.length} pregunta{segments.length === 1 ? "" : "s"} ·{" "}
        <span className="tabular-nums text-default-700">
          {formatDurationSeconds(totalWaitS)}
        </span>{" "}
        de espera humana acumulada
      </p>
      <ul className="space-y-1">
        {segments.map((s) => (
          <li
            key={s.key}
            className="border border-divider rounded-md px-2.5 py-1.5"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Chip size="sm" variant="flat" className="h-4 text-[10px]">
                {s.jobKind}
              </Chip>
              <span className="text-xs text-default-700">{s.kind}</span>
              {s.round != null && (
                <span className="text-[10px] text-default-400">
                  ronda {s.round}
                </span>
              )}
              <div className="flex-1" />
              {s.answeredAt == null ? (
                <Chip size="sm" variant="flat" color="warning" className="h-4 text-[10px]">
                  en curso
                </Chip>
              ) : (
                <span className="text-[11px] text-default-600 tabular-nums">
                  {formatDurationSeconds(s.durationS)}
                </span>
              )}
            </div>
            <p className="text-[10px] text-default-400 mt-0.5">
              Preguntada {formatDateTime(s.askedAt)}
              {s.answeredBy && ` · respondió ${s.answeredBy}`}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
