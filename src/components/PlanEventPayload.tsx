import { MarkdownView } from "./MarkdownView";

export interface PlanEventPayloadProps {
  kind: string;
  payload: Record<string, unknown>;
  /** Si true, kinds sin render enriquecido devuelven null en lugar del
   *  JSON dump. Pensado para timelines embebidos donde el ruido del JSON
   *  crudo distrae del hilo principal (ej. FixJobCard). Default false
   *  (PlanEventsTab quiere ver TODO para auditoría). */
  omitUnknownPayload?: boolean;
}

/** Renderiza el `payload_json` de un PlanEvent según su `kind`. Los kinds del
 *  bot auto-fix (`answered` / `need_human` / `ready_review`) y `status_changed`
 *  tienen render enriquecido (narrativa legible); el resto cae a un JSON dump
 *  salvo que `omitUnknownPayload` esté en true.
 *
 *  Compartido entre PlanEventsTab (detalle de un plan) y FixJobCard (auto-fix
 *  tab de /bugs), donde queremos mostrar inline el razonamiento del bot sin
 *  obligar a ir al detalle del bug. */
export function PlanEventPayload({
  kind, payload, omitUnknownPayload = false,
}: PlanEventPayloadProps) {
  if (kind === "answered" && typeof payload.response_md === "string") {
    return (
      <div className="bg-default-50 rounded p-3 mt-2 space-y-1">
        <p className="text-xs font-semibold text-default-500 uppercase">
          Respuesta del bot
        </p>
        <MarkdownView source={payload.response_md} />
      </div>
    );
  }
  if (kind === "need_human" && typeof payload.reason === "string") {
    return (
      <div className="bg-danger-50 border border-danger-200 rounded p-3 mt-2 space-y-1">
        <p className="text-xs font-semibold text-danger-700 uppercase">
          Por qué se trabó
        </p>
        <p className="text-sm text-default-700 whitespace-pre-wrap">
          {payload.reason}
        </p>
      </div>
    );
  }
  if (kind === "ready_review") {
    const branch = typeof payload.branch === "string" ? payload.branch : null;
    const commit = typeof payload.commit === "string" ? payload.commit : null;
    return (
      <div className="bg-warning-50 border border-warning-200 rounded p-3 mt-2 space-y-1">
        <p className="text-xs font-semibold text-warning-700 uppercase">
          Listo para mergear
        </p>
        {branch && (
          <p className="text-xs">
            <span className="text-default-500">Branch:</span>{" "}
            <code>{branch}</code>
          </p>
        )}
        {commit && (
          <p className="text-xs">
            <span className="text-default-500">Commit:</span>{" "}
            <code>{commit.slice(0, 12)}</code>
          </p>
        )}
      </div>
    );
  }
  if (kind === "status_changed") {
    const from = typeof payload.from === "string" ? payload.from : null;
    const to = typeof payload.to === "string" ? payload.to : null;
    if (from || to) {
      return (
        <p className="text-xs text-default-600 mt-1">
          {from && <code>{from}</code>}
          {from && to && " → "}
          {to && <code>{to}</code>}
        </p>
      );
    }
  }
  if (omitUnknownPayload) return null;
  return (
    <pre className="text-xs bg-default-50 text-default-700 p-2 rounded mt-2 overflow-x-auto">
      {JSON.stringify(payload, null, 2)}
    </pre>
  );
}
