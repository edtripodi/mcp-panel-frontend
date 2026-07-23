import { Button } from "@heroui/button";
import { DatePicker } from "@heroui/date-picker";
import {
  getLocalTimeZone, now, parseAbsoluteToLocal, type ZonedDateTime,
} from "@internationalized/date";
import {
  LOGS_RANGE_LABELS,
  LOGS_RANGE_PRESETS,
  type LogsRangePreset,
} from "../types/filters";

export interface LogsTimeRangeProps {
  preset: LogsRangePreset;
  /** ISO-8601. Sólo se usan con `preset === "custom"`. */
  since: string;
  until: string;
  onPresetChange: (preset: LogsRangePreset) => void;
  onRangeChange: (patch: { since?: string; until?: string }) => void;
}

function toZoned(iso: string): ZonedDateTime | null {
  if (!iso) return null;
  try {
    return parseAbsoluteToLocal(iso);
  } catch {
    return null;
  }
}

/** Rango temporal del histórico: presets relativos + modo custom con
 *  precisión de minuto.
 *
 *  `SelectorRangoFechas` (el selector compartido del panel) no sirve acá:
 *  sus presets son por día y una consola de logs se mira en minutos. */
export function LogsTimeRange({
  preset, since, until, onPresetChange, onRangeChange,
}: LogsTimeRangeProps) {
  return (
    <div className="space-y-2">
      <div
        role="group"
        aria-label="Rango temporal del histórico"
        className="flex flex-wrap items-center gap-1"
      >
        {LOGS_RANGE_PRESETS.map((p) => (
          <Button
            key={p}
            size="sm"
            variant={p === preset ? "solid" : "flat"}
            color={p === preset ? "primary" : "default"}
            aria-pressed={p === preset}
            onPress={() => onPresetChange(p)}
          >
            {LOGS_RANGE_LABELS[p]}
          </Button>
        ))}
      </div>

      {preset === "custom" && (
        <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-2">
          <div className="col-span-4 md:col-span-8 xl:col-span-12">
            <DatePicker
              size="sm"
              variant="bordered"
              label="Desde"
              granularity="minute"
              hideTimeZone
              value={toZoned(since)}
              onChange={(v) =>
                onRangeChange({ since: v ? v.toDate().toISOString() : "" })
              }
            />
          </div>
          <div className="col-span-4 md:col-span-8 xl:col-span-12">
            <DatePicker
              size="sm"
              variant="bordered"
              label="Hasta"
              granularity="minute"
              hideTimeZone
              maxValue={now(getLocalTimeZone())}
              value={toZoned(until)}
              onChange={(v) =>
                onRangeChange({ until: v ? v.toDate().toISOString() : "" })
              }
            />
          </div>
          {!since && (
            <p className="col-span-4 md:col-span-8 xl:col-span-12 text-xs text-default-500">
              Sin fecha desde, el server usa las últimas 24 horas.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
