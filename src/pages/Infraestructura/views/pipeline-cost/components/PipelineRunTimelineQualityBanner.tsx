import { Info } from "lucide-react";
import type { PipelineRunDetailModel } from "../types/pipelineRunModel";

interface Props {
  model: PipelineRunDetailModel;
}

/** Aviso de que el eje temporal es aproximado.
 *
 *  ⚠ Superficie **neutra** (`bg-default-50` + `Info` en `default-500`), ni
 *  `warning` ni `danger`: los dos leen como "algo está roto", y acá no lo
 *  está. Los inicios derivados son una consecuencia de que `started_at` llegó
 *  con la migración 0075 y el histórico no se backfilleó — el costo y la
 *  duración de cada fase siguen siendo reales y medidos. Lo único aproximado
 *  es la POSICIÓN en el eje, y el Modo A ni siquiera la usa.
 *
 *  No se muestra cuando el timeline es exacto: un banner permanente que dice
 *  "todo bien" es ruido que entrena a no leer los banners. */
export function PipelineRunTimelineQualityBanner({ model }: Props) {
  if (model.timelineMode === "exact") return null;

  const pct = Math.round(model.derivedPct);

  return (
    <div className="bg-default-50 border border-divider rounded-md p-3 flex gap-2.5">
      <Info size={16} className="text-default-500 flex-shrink-0 mt-0.5" />
      <div className="min-w-0 space-y-1">
        <p className="text-xs text-default-700">
          <strong className="font-medium">Cronología aproximada</strong> —{" "}
          {model.timelineMode === "derived"
            ? "ninguna de las fases"
            : `${pct}% de las fases no`}{" "}
          {model.timelineMode === "derived" ? "registró" : "registró"} un inicio
          exacto; se estimó por acumulación de duraciones. Los tiempos
          individuales (duración, costo, turnos) siguen siendo reales: sólo la
          posición en el eje es aproximada.
        </p>
        {model.timelineNote && (
          <p className="text-[11px] text-default-500">{model.timelineNote}</p>
        )}
      </div>
    </div>
  );
}
