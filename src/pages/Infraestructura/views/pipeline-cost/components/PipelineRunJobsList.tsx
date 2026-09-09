import { Chip } from "@heroui/chip";
import type { PipelineRunJobRef } from "../../../../../api/types";
import { formatDurationSeconds } from "../../../../../lib/formatDuration";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";

interface Props {
  jobs: PipelineRunJobRef[];
}

/** Los jobs que tocaron el ticket, con su espera **en cola**.
 *
 *  `queue_wait_s` es la otra mitad del `idle_time_s`, la que no depende de
 *  ningún humano. Separarla de la espera humana es lo que permite decir si un
 *  ticket tardó por saturación del pipeline o por un handoff. */
export function PipelineRunJobsList({ jobs }: Props) {
  if (jobs.length === 0) {
    return <p className="text-xs text-default-400">Sin jobs registrados.</p>;
  }

  const totalQueue = jobs.reduce((a, j) => a + (j.queue_wait_s ?? 0), 0);

  return (
    <div className="space-y-2">
      <p className="text-xs text-default-500">
        {jobs.length} job{jobs.length === 1 ? "" : "s"} ·{" "}
        <span className="tabular-nums text-default-700">
          {formatDurationSeconds(totalQueue)}
        </span>{" "}
        en cola
      </p>
      <ul className="space-y-1">
        {jobs.map((j) => (
          <li
            key={`${j.kind}-${j.id}`}
            className="border border-divider rounded-md px-2.5 py-1.5"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Chip size="sm" variant="flat" className="h-4 text-[10px]">
                {j.kind}
              </Chip>
              <span className="text-[11px] font-mono text-default-400">
                #{j.id}
              </span>
              <span className="text-xs text-default-700">{j.status}</span>
              {j.attempts > 1 && (
                <Chip size="sm" variant="bordered" color="warning" className="h-4 text-[10px]">
                  {j.attempts} intentos
                </Chip>
              )}
              <div className="flex-1" />
              {j.queue_wait_s != null && (
                <span className="text-[11px] text-default-500 tabular-nums">
                  cola {formatDurationSeconds(j.queue_wait_s)}
                </span>
              )}
            </div>
            {j.requested_at && (
              <p className="text-[10px] text-default-400 mt-0.5">
                Pedido {formatDateTime(j.requested_at)}
                {j.rounds != null && ` · ${j.rounds} rondas`}
              </p>
            )}
            {j.last_error && (
              <p className="text-[10px] text-danger mt-0.5 break-words">
                {j.last_error}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
