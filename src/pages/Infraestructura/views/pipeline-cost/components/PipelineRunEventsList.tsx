import { Switch } from "@heroui/switch";
import { useState } from "react";
import type { PipelineRunEvent } from "../../../../../api/types";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";

interface Props {
  events: PipelineRunEvent[];
}

/** `status_changed` es ruidoso y satura el timeline (lo dice el EndpointDoc).
 *  Se filtra por default con un toggle para recuperarlo. */
const NOISY = new Set(["status_changed"]);

/** Los eventos que explican por qué un job se re-arrancó.
 *
 *  `feature_requeued_internal` y `feature_reaped` traen `cause` tipada — antes
 *  esa información sólo existía en el journal de systemd. Son los que
 *  convierten "el ticket tardó mucho" en "el ticket se reapeó tres veces". */
export function PipelineRunEventsList({ events }: Props) {
  const [showNoisy, setShowNoisy] = useState(false);

  if (events.length === 0) {
    return <p className="text-xs text-default-400">Sin eventos.</p>;
  }

  const noisyCount = events.filter((e) => NOISY.has(e.kind)).length;
  const shown = showNoisy ? events : events.filter((e) => !NOISY.has(e.kind));

  return (
    <div className="space-y-2">
      {noisyCount > 0 && (
        <Switch size="sm" isSelected={showNoisy} onValueChange={setShowNoisy}>
          <span className="text-xs">
            Mostrar cambios de estado ({noisyCount})
          </span>
        </Switch>
      )}
      <ul className="space-y-1">
        {shown.map((e, i) => (
          <li
            key={`${e.kind}-${e.ts}-${i}`}
            className="border-l-2 border-divider pl-2.5 py-0.5"
          >
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-xs font-medium text-default-700">
                {e.kind}
              </span>
              <span className="text-[10px] text-default-400">
                {formatDateTime(e.ts)}
              </span>
              {e.actor && (
                <span className="text-[10px] text-default-400">{e.actor}</span>
              )}
            </div>
            {e.payload != null && Object.keys(e.payload).length > 0 && (
              <p className="text-[10px] text-default-500 break-words mt-0.5">
                {summarizePayload(e.payload)}
              </p>
            )}
          </li>
        ))}
      </ul>
      {shown.length === 0 && (
        <p className="text-xs text-default-400">
          Sólo hay cambios de estado — activá el toggle para verlos.
        </p>
      )}
    </div>
  );
}

/** Resumen de una línea del payload. Se muestran los escalares y se omiten los
 *  objetos anidados: el payload de `created` trae el título completo del plan,
 *  que ya está en el header del drawer. */
function summarizePayload(payload: Record<string, unknown>): string {
  return Object.entries(payload)
    .filter(([, v]) => v != null && typeof v !== "object")
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(" · ");
}
