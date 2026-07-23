import React, { useState } from "react";
import { Button } from "@heroui/button";
import { DateRangePicker } from "@heroui/date-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Select, SelectItem } from "@heroui/select";
import { I18nProvider } from "@react-aria/i18n";
import {
  getLocalTimeZone, now, parseAbsoluteToLocal, type ZonedDateTime,
} from "@internationalized/date";
import { Clock, RotateCcw } from "lucide-react";

import {
  formatearRangoVisual,
  OPCIONES_RANGO_HORAS,
  type RangoHorasKey,
} from "./utils/rangoHoras";

interface Props {
  /** Preset activo. **Controlado**: a diferencia de `SelectorRangoFechas`,
   *  que lo guarda en estado local, acá el preset suele vivir en la URL como
   *  view-mode (sobrevive a "Limpiar filtros"). */
  periodo: RangoHorasKey;
  /** Desde en ISO-8601. "" = sin filtro (con preset relativo lo calcula el
   *  consumidor contra su propia ancla). */
  desde: string;
  /** Hasta en ISO-8601. "" = ventana abierta hacia el presente. */
  hasta: string;
  /** Emite el preset **y** el rango juntos: con un preset relativo van
   *  vacíos (la ventana se resuelve contra el ancla del consumidor); con
   *  `custom` van los dos timestamps elegidos. */
  onChange: (periodo: RangoHorasKey, desde: string, hasta: string) => void;
  onReset: () => void;
  /** Título del selector (uppercase). Default "Ventana". */
  label?: string;
  /** Variante inline: omite el header (label + "Reiniciar") y renderiza sólo
   *  el Select. */
  inline?: boolean;
  /** Override del startContent del Select (default: ícono `Clock`). */
  startContent?: React.ReactNode;
  /** Contenido adicional al final del Select. */
  endContent?: React.ReactNode;
}

function toZoned(iso: string): ZonedDateTime | null {
  if (!iso) return null;
  try {
    return parseAbsoluteToLocal(iso);
  } catch {
    return null;
  }
}

/** Selector de ventanas cortas — hermano de `SelectorRangoFechas` con la
 *  misma forma (Select + popover de rango personalizado + header con
 *  "Reiniciar"), pero en la unidad que necesita una consola de runtime:
 *  minutos y horas. Los presets de `SelectorRangoFechas` son por día, así que
 *  no sirven para mirar lo que pasó hace 15 minutos. */
const SelectorRangoHoras: React.FC<Props> = ({
  periodo,
  desde,
  hasta,
  onChange,
  onReset,
  label = "Ventana",
  inline = false,
  startContent,
  endContent,
}) => {
  const [isSelectOpen, setIsSelectOpen] = useState(false);
  const [isCustomPopoverOpen, setIsCustomPopoverOpen] = useState(false);
  const [tempDesde, setTempDesde] = useState(desde);
  const [tempHasta, setTempHasta] = useState(hasta);

  const abrirCustom = () => {
    setTempDesde(desde);
    setTempHasta(hasta);
    setIsSelectOpen(false);
    setTimeout(() => setIsCustomPopoverOpen(true), 150);
  };

  const handlePeriodoChange = (key: RangoHorasKey) => {
    if (key === "custom") {
      abrirCustom();
      return;
    }
    setIsCustomPopoverOpen(false);
    onChange(key, "", "");
  };

  const handleAceptarCustom = () => {
    onChange("custom", tempDesde, tempHasta);
    setIsCustomPopoverOpen(false);
  };

  const hasValue = periodo === "custom" ? desde !== "" || hasta !== "" : true;

  return (
    <div className="flex flex-col gap-1 w-full">
      <Popover
        isOpen={isCustomPopoverOpen}
        onOpenChange={setIsCustomPopoverOpen}
        placement="bottom-end"
      >
        <PopoverTrigger>
          <div className="w-full flex flex-col gap-1">
            {!inline && (
              <div className="flex justify-between items-center px-1">
                <label className="text-xs font-bold text-default-500 uppercase">
                  {label}
                </label>
                {hasValue && (
                  <Button
                    variant="light"
                    size="sm"
                    color="danger"
                    onPress={() => {
                      setIsCustomPopoverOpen(false);
                      onReset();
                    }}
                    startContent={<RotateCcw size={12} />}
                  >
                    Reiniciar
                  </Button>
                )}
              </div>
            )}

            <Select
              aria-label={`Seleccione ${label.toLowerCase()}`}
              size="sm"
              variant="bordered"
              disallowEmptySelection
              isOpen={isSelectOpen}
              onOpenChange={setIsSelectOpen}
              selectedKeys={new Set([periodo])}
              onSelectionChange={(keys) => {
                const selectedKey = Array.from(keys)[0] as RangoHorasKey;
                if (selectedKey) handlePeriodoChange(selectedKey);
              }}
              renderValue={(items) =>
                items.map((item) => {
                  if (item.key === "custom" && (desde || hasta)) {
                    return `${formatearRangoVisual(desde) || "inicio"} - ${
                      formatearRangoVisual(hasta) || "ahora"
                    }`;
                  }
                  return item.textValue;
                })
              }
              startContent={
                startContent ?? <Clock size={16} className="text-default-400" />
              }
              endContent={endContent}
            >
              {OPCIONES_RANGO_HORAS.map((p) => (
                <SelectItem key={p.id} textValue={p.label}>
                  <div
                    className="w-full block"
                    onPointerDownCapture={(e) => {
                      // Re-elegir "Personalizado" ya seleccionado no dispara
                      // `onSelectionChange`; sin esto el popover no reabre.
                      if (p.id === "custom" && periodo === "custom") {
                        e.preventDefault();
                        e.stopPropagation();
                        abrirCustom();
                      }
                    }}
                  >
                    {p.label}
                  </div>
                </SelectItem>
              ))}
            </Select>
          </div>
        </PopoverTrigger>

        <PopoverContent className="p-4 flex flex-col gap-3 min-w-[320px]">
          <div className="w-full flex justify-between items-center">
            <span className="text-sm font-bold text-foreground">
              Rango personalizado
            </span>
          </div>

          <I18nProvider locale="es-AR">
            <DateRangePicker
              aria-label="Rango manual con hora"
              size="sm"
              granularity="minute"
              hideTimeZone
              maxValue={now(getLocalTimeZone())}
              value={
                toZoned(tempDesde) && toZoned(tempHasta)
                  ? {
                      start: toZoned(tempDesde)!,
                      end: toZoned(tempHasta)!,
                    }
                  : null
              }
              onChange={(r) => {
                if (!r) return;
                setTempDesde(r.start.toDate().toISOString());
                setTempHasta(r.end.toDate().toISOString());
              }}
            />
          </I18nProvider>

          <p className="text-xs text-default-500">
            Horario de Argentina. Sin fecha desde, el server usa las últimas
            24 horas.
          </p>

          <Button color="primary" size="sm" onPress={handleAceptarCustom}>
            Aceptar
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  );
};

export default SelectorRangoHoras;
