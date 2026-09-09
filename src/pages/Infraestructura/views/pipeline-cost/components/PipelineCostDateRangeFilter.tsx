import { getLocalTimeZone, parseDate } from "@internationalized/date";
import { X } from "lucide-react";
import SelectorRangoFechas from "../../../../../components/SelectorRangoFechas/SelectorRangoFechas";
import type { PipelineRunFilters } from "../types/pipelineCostFilters";

interface Props {
  filters: PipelineRunFilters;
  onPatch: (patch: Partial<PipelineRunFilters>) => void;
}

/** Rango temporal de la vista de costos, en la fila de las tabs.
 *
 *  Escribe `startedSince`/`startedUntil` — los mismos filtros que consumen el
 *  summary y el listado — así que la ventana vale para las dos tabs y las
 *  cifras siguen cerrando entre el dashboard y la tabla.
 *
 *  Filtra por **cuándo arrancó el ticket**, no por cuándo se gastó la plata:
 *  es el mismo criterio que agrupa `by_period` (trampa #5 del `_VIEW.md`), y
 *  usar otro campo acá haría que el eje X del chart y su propio filtro
 *  hablaran de cosas distintas.
 *
 *  Variante `inline`: sin header (label + "Reiniciar") para que entre en la
 *  altura de la fila de tabs. El reset vive en la X del `endContent`, igual
 *  que en `CriteriaSearchBar`. */
export function PipelineCostDateRangeFilter({ filters, onPatch }: Props) {
  const hasValue = filters.startedSince !== "" || filters.startedUntil !== "";

  const reset = () => onPatch({ startedSince: "", startedUntil: "" });

  return (
    // Ancho fijo: con el rango custom el trigger muestra las dos fechas
    // completas (`24/07/2026 - 30/07/2026`) y en `w-60` se truncaba.
    <div className="w-72">
      <SelectorRangoFechas
        inline
        label="Inicio del ticket"
        desde={isoToYmd(filters.startedSince)}
        hasta={isoToYmd(filters.startedUntil)}
        onChange={(desde, hasta) =>
          onPatch({
            startedSince: ymdToIsoSince(desde),
            startedUntil: ymdToIsoUntil(hasta),
          })
        }
        onReset={reset}
        endContent={
          hasValue ? (
            <button
              type="button"
              aria-label="Limpiar rango de fechas"
              onClick={reset}
              className="text-default-400 hover:text-foreground"
            >
              <X size={14} />
            </button>
          ) : undefined
        }
      />
    </div>
  );
}

// ---- ISO ⇄ YYYY-MM-DD -----------------------------------------------
//
// `SelectorRangoFechas` opera en YMD local; el filtro viaja en ISO-8601.
// `since` se ancla al inicio del día local y `until` al final: con el rango
// half-open del backend (`_until` es `<`) eso deja el día de cierre incluido.
// Mismo criterio que `CriteriaSearchBar` y `Home/utils/dateRange`.

/** ⚠ **No es `iso.slice(0, 10)`** — el ISO está en UTC y el YMD que espera el
 *  selector es local. En ARG (UTC-3) el `until` de un día se serializa como
 *  `T23:59:59.999` local = `T02:59:59Z` del día **siguiente**, así que el
 *  slice devolvería un día de más: al recargar un bookmark, el trigger diría
 *  "24/07 - 31/07" sobre un filtro que en realidad cierra el 30/07. */
function isoToYmd(iso: string): string {
  if (!iso) return "";
  // Un YMD pelado (bookmark escrito a mano) ya está en la forma que se quiere;
  // pasarlo por `new Date` lo interpretaría como UTC y lo correría un día.
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function ymdToIsoSince(ymd: string): string {
  if (!ymd) return "";
  try {
    return parseDate(ymd).toDate(getLocalTimeZone()).toISOString();
  } catch {
    return "";
  }
}

function ymdToIsoUntil(ymd: string): string {
  if (!ymd) return "";
  try {
    const d = parseDate(ymd).toDate(getLocalTimeZone());
    d.setHours(23, 59, 59, 999);
    return d.toISOString();
  } catch {
    return "";
  }
}
