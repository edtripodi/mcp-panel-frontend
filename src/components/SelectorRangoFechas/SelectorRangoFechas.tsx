import React, { useState } from "react";
import { Select, SelectItem } from "@heroui/select";
import { DateRangePicker } from "@heroui/date-picker";
import { Button } from "@heroui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@heroui/popover";
import { parseDate } from "@internationalized/date";
import { RotateCcw, CalendarDays } from "lucide-react";
import { I18nProvider } from "@react-aria/i18n";

import {
  OPCIONES_PERIODO,
  calcularRangoPorPeriodo,
  PeriodoKey,
} from "./utils/calendar";

interface Props {
  /** Fecha desde en formato ISO date (YYYY-MM-DD). "" = sin filtro. */
  desde: string;
  /** Fecha hasta en formato ISO date (YYYY-MM-DD). "" = sin filtro. */
  hasta: string;
  onChange: (desde: string, hasta: string) => void;
  onReset: () => void;
  /** Título del selector (uppercase). Default "Periodo". */
  label?: string;
  /** Oculta ciertas opciones del preset (ej. si no aplican al dominio). */
  opcionesOcultas?: PeriodoKey[];
  /** Variante inline: omite el header (label + botón "Reiniciar") y renderiza
   *  sólo el Select. Pensado para embeberlo en una barra de búsqueda donde
   *  el reset/label vive afuera. */
  inline?: boolean;
  /** Override del startContent del Select (default: ícono `CalendarDays`).
   *  En modo inline lo usa la CriteriaSearchBar para meter el ModeSelector. */
  startContent?: React.ReactNode;
  /** Contenido adicional al final del Select — típicamente clear X + trigger
   *  de filtros avanzados cuando se usa inline. */
  endContent?: React.ReactNode;
  /** Preset a mostrar como seleccionado en el trigger al montar y luego de
   *  cada `Reiniciar`. El caller sigue siendo responsable de pasar el
   *  desde/hasta correspondiente. Default "custom" (mantiene comportamiento
   *  histórico: el trigger muestra las fechas literales). */
  initialPeriodoKey?: PeriodoKey;
}

const SelectorRangoFechas: React.FC<Props> = ({
  desde,
  hasta,
  onChange,
  onReset,
  label = "Periodo",
  opcionesOcultas = [],
  inline = false,
  startContent,
  endContent,
  initialPeriodoKey = "custom",
}) => {
  const [periodoKey, setPeriodoKey] = useState<PeriodoKey>(initialPeriodoKey);
  const [isSelectOpen, setIsSelectOpen] = useState(false);
  const [isCustomPopoverOpen, setIsCustomPopoverOpen] = useState(false);
  const [tempDesde, setTempDesde] = useState(desde);
  const [tempHasta, setTempHasta] = useState(hasta);

  const formatearFechaVisual = (fechaStr: string) => {
    if (!fechaStr) return "";
    const partes = fechaStr.split("-");
    if (partes.length === 3) return `${partes[2]}/${partes[1]}/${partes[0]}`;
    return fechaStr;
  };

  const handlePeriodoChange = (key: PeriodoKey) => {
    setPeriodoKey(key);

    if (key === "custom") {
      setTempDesde(desde);
      setTempHasta(hasta);
      setIsSelectOpen(false);
      setTimeout(() => setIsCustomPopoverOpen(true), 150);
    } else {
      setIsCustomPopoverOpen(false);
      const rango = calcularRangoPorPeriodo(key);
      if (rango) {
        onChange(rango.desde.toString(), rango.hasta.toString());
      }
    }
  };

  const handleAceptarCustom = () => {
    onChange(tempDesde, tempHasta);
    setIsCustomPopoverOpen(false);
  };

  const opcionesVisibles = OPCIONES_PERIODO.filter(
    (p) => !opcionesOcultas.includes(p.id),
  );

  const hasValue = desde !== "" || hasta !== "";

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
                      setPeriodoKey(initialPeriodoKey);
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
              isOpen={isSelectOpen}
              onOpenChange={setIsSelectOpen}
              selectedKeys={hasValue ? new Set([periodoKey]) : new Set()}
              onSelectionChange={(keys) => {
                const selectedKey = Array.from(keys)[0] as PeriodoKey;
                if (selectedKey) handlePeriodoChange(selectedKey);
              }}
              placeholder="Sin filtro"
              renderValue={(items) => {
                return items.map((item) => {
                  if (item.key === "custom" && (desde || hasta)) {
                    return `${formatearFechaVisual(desde)} - ${formatearFechaVisual(hasta)}`;
                  }
                  return item.textValue;
                });
              }}
              startContent={startContent ?? (
                <CalendarDays size={16} className="text-default-400" />
              )}
              endContent={endContent}
              // HeroUI Select sin `label` computa `labelPlacement="outside"` y
              // aplica `mt-4`/`mb-4` al slot endContent — pensado para input con
              // label flotante. En un trigger `size="sm"` (32px) eso hace que
              // el innerWrapper crezca a 56px y desborde verticalmente, lo que
              // vuelve el trigger inservible y dispara scrollbars en ancestros.
              classNames={{ endContent: "!mt-0 !mb-0" }}
            >
              {opcionesVisibles.map((p) => (
                <SelectItem key={p.id} textValue={p.label}>
                  <div
                    className="w-full block"
                    onPointerDownCapture={(e) => {
                      if (p.id === "custom" && periodoKey === "custom") {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsSelectOpen(false);
                        setTempDesde(desde);
                        setTempHasta(hasta);
                        setTimeout(() => setIsCustomPopoverOpen(true), 150);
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

        <PopoverContent className="p-4 flex flex-col gap-3 min-w-[300px]">
          <div className="w-full flex justify-between items-center">
            <span className="text-sm font-bold text-foreground">
              Rango Personalizado
            </span>
          </div>

          <I18nProvider locale="es-AR">
            <DateRangePicker
              aria-label="Rango manual"
              size="sm"
              value={
                tempDesde && tempHasta
                  ? { start: parseDate(tempDesde), end: parseDate(tempHasta) }
                  : undefined
              }
              onChange={(r) => {
                if (r) {
                  setTempDesde(r.start.toString());
                  setTempHasta(r.end.toString());
                }
              }}
            />
          </I18nProvider>

          <Button
            color="primary"
            size="sm"
            onPress={handleAceptarCustom}
          >
            Aceptar
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  );
};

export default SelectorRangoFechas;
