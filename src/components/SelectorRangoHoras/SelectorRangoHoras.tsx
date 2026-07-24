import React, { useState } from "react";
import { Button } from "@heroui/button";
import { RangeCalendar } from "@heroui/calendar";
import { TimeInput, type TimeInputValue } from "@heroui/date-input";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Select, SelectItem } from "@heroui/select";
import { I18nProvider } from "@react-aria/i18n";
import {
  getLocalTimeZone,
  parseAbsoluteToLocal,
  Time,
  toCalendarDate,
  toCalendarDateTime,
  today,
  toTime,
  toZoned as zonedFromDateTime,
  type CalendarDate,
  type ZonedDateTime,
} from "@internationalized/date";
import { Clock, RotateCcw } from "lucide-react";

import { AppTooltip } from "../ChartTooltipCard";
import {
  formatearRangoVisual,
  OPCIONES_RANGO_HORAS,
  RANGO_HORAS_LABELS,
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
  /** Variante icon-only: un botón con reloj que abre el menú de presets (y,
   *  dentro del mismo popover, el rango personalizado). Para barras de
   *  filtros compactas donde el Select completo no entra. */
  iconOnly?: boolean;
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
  iconOnly = false,
  startContent,
  endContent,
}) => {
  const [isSelectOpen, setIsSelectOpen] = useState(false);
  const [isCustomPopoverOpen, setIsCustomPopoverOpen] = useState(false);
  // Único popover para el modo icon-only, con dos "vistas" adentro
  // (presets / custom). Antes había DOS popovers anidados y el trigger del
  // externo también se disparaba al clickear el botón interno — con las dos
  // superficies abiertas al mismo tiempo, los clicks sobre TimeInput y
  // Aceptar dentro del custom quedaban ambiguos y no llegaban al target
  // esperado.
  const [iconMenuOpen, setIconMenuOpen] = useState(false);
  const [iconView, setIconView] = useState<"presets" | "custom">("presets");
  const [tempDesde, setTempDesde] = useState(desde);
  const [tempHasta, setTempHasta] = useState(hasta);

  /** Cierra la superficie de selección y abre la del rango personalizado
   *  (modo default). En icon-only el switch es interno al mismo popover
   *  (`iconView`), así que ese path no aplica. */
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

  /** Texto del rango vigente — trigger del modo icon-only y su tooltip. */
  const resumen =
    periodo === "custom"
      ? `${formatearRangoVisual(desde) || "inicio"} → ${
          formatearRangoVisual(hasta) || "ahora"
        }`
      : RANGO_HORAS_LABELS[periodo];

  // El editor del rango se renderiza **abierto**: calendario, horas y
  // "Aceptar" en la misma superficie. Un `DateRangePicker` acá obligaría a un
  // click extra para desplegar su calendario, y ese calendario —que abre en su
  // propio overlay— taparía el botón de aceptar.
  const zDesde = toZoned(tempDesde);
  const zHasta = toZoned(tempHasta);

  const combinar = (fecha: CalendarDate, hora: Time): string =>
    zonedFromDateTime(
      toCalendarDateTime(fecha, hora),
      getLocalTimeZone(),
    )
      .toDate()
      .toISOString();

  const handleCalendarChange = (r: {
    start: CalendarDate;
    end: CalendarDate;
  } | null) => {
    if (!r) return;
    // Las horas ya elegidas se conservan al cambiar de días; sin ellas, el
    // rango arranca al principio del primer día y termina al final del último.
    setTempDesde(combinar(r.start, zDesde ? toTime(zDesde) : new Time(0, 0)));
    setTempHasta(combinar(r.end, zHasta ? toTime(zHasta) : new Time(23, 59)));
  };

  const handleHoraChange = (cual: "desde" | "hasta", hora: TimeInputValue | null) => {
    if (!hora) return;
    const base = cual === "desde" ? zDesde : zHasta;
    const fecha = base ? toCalendarDate(base) : today(getLocalTimeZone());
    const iso = combinar(fecha, new Time(hora.hour, hora.minute));
    if (cual === "desde") setTempDesde(iso);
    else setTempHasta(iso);
  };

  const rangeEditor = (
    <I18nProvider locale="es-AR">
      <div className="flex flex-col gap-3">
        <RangeCalendar
          aria-label="Rango de días"
          visibleMonths={1}
          maxValue={today(getLocalTimeZone())}
          value={
            zDesde && zHasta
              ? { start: toCalendarDate(zDesde), end: toCalendarDate(zHasta) }
              : null
          }
          onChange={handleCalendarChange}
        />
        <div className="flex items-end gap-2">
          <TimeInput
            label="Desde"
            size="sm"
            variant="bordered"
            granularity="minute"
            hourCycle={24}
            value={zDesde ? toTime(zDesde) : null}
            onChange={(v) => handleHoraChange("desde", v)}
          />
          <TimeInput
            label="Hasta"
            size="sm"
            variant="bordered"
            granularity="minute"
            hourCycle={24}
            value={zHasta ? toTime(zHasta) : null}
            onChange={(v) => handleHoraChange("hasta", v)}
          />
        </div>
      </div>
    </I18nProvider>
  );

  if (iconOnly) {
    // UN solo Popover con dos vistas — anidarlos hacía que el trigger del
    // externo también se disparara al clickear el botón, con las dos
    // superficies abiertas al mismo tiempo. En ese estado, los clicks
    // dentro del editor de rango (TimeInput, botón Aceptar) quedaban
    // ambiguos: el popover del preset menu los consideraba "fuera" y
    // consumía el evento antes de que llegue al target.
    const closeMenu = () => {
      setIconMenuOpen(false);
      setIconView("presets");
    };
    return (
      <Popover
        isOpen={iconMenuOpen}
        onOpenChange={(open) => {
          setIconMenuOpen(open);
          if (!open) setIconView("presets");
        }}
        placement="bottom-end"
      >
        <AppTooltip variant="action" title={`${label}: ${resumen}`}>
          <span className="inline-flex">
            <PopoverTrigger>
              <Button
                isIconOnly
                size="sm"
                variant="flat"
                aria-label={`${label}: ${resumen}`}
              >
                <Clock size={16} />
              </Button>
            </PopoverTrigger>
          </span>
        </AppTooltip>

        {iconView === "presets" ? (
          <PopoverContent className="p-1 w-auto bg-content2 border-2 border-default-300 shadow-large rounded-medium">
            <ul className="flex flex-col whitespace-nowrap" role="listbox">
              {OPCIONES_RANGO_HORAS.map((p) => {
                const selected = periodo === p.id;
                return (
                  <li key={p.id} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onClick={() => {
                        if (p.id === "custom") {
                          setTempDesde(desde);
                          setTempHasta(hasta);
                          setIconView("custom");
                          return;
                        }
                        closeMenu();
                        onChange(p.id, "", "");
                      }}
                      className={
                        "w-full text-left px-3 py-1.5 text-sm rounded transition " +
                        (selected
                          ? "bg-primary-50 text-primary font-medium"
                          : "hover:bg-default-100 text-foreground")
                      }
                    >
                      {p.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </PopoverContent>
        ) : (
          <PopoverContent className="p-4 flex flex-col gap-3 min-w-[320px]">
            <div className="w-full flex justify-between items-center">
              <span className="text-sm font-bold text-foreground">
                Rango personalizado
              </span>
              <Button
                size="sm"
                variant="light"
                onPress={() => setIconView("presets")}
              >
                ← Volver
              </Button>
            </div>

            {rangeEditor}

            <p className="text-xs text-default-500">
              Horario de Argentina. Sin fecha desde, el server usa las últimas
              24 horas.
            </p>

            <Button
              color="primary"
              size="sm"
              onPress={() => {
                onChange("custom", tempDesde, tempHasta);
                closeMenu();
              }}
            >
              Aceptar
            </Button>
          </PopoverContent>
        )}
      </Popover>
    );
  }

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

          {rangeEditor}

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
