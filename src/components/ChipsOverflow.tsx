import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import { CHART_TOOLTIP_CLASSES } from "./ChartTooltipCard";

export interface ChipsOverflowProps {
  values: string[];
  /** Máximo de chips visibles antes de colapsar a "+N más". Default 4. */
  maxVisible?: number;
  /** Texto a mostrar cuando `values` está vacío. Si se omite, no renderiza nada. */
  emptyLabel?: string;
}

/** Lista de chips con overflow: muestra los primeros `maxVisible` y colapsa
 *  el resto en un único chip `+N más` con tooltip al hover.
 *
 *  Útil dentro del `renderValue` de un Select de HeroUI multi-selección
 *  para que el valor no se infle ocupando varias líneas cuando hay muchos
 *  items seleccionados. */
export function ChipsOverflow({
  values, maxVisible = 4, emptyLabel,
}: ChipsOverflowProps) {
  if (values.length === 0) {
    if (!emptyLabel) return null;
    return <span className="text-xs text-default-400">{emptyLabel}</span>;
  }
  const visible = values.slice(0, maxVisible);
  const hidden = values.slice(maxVisible);
  return (
    <div className="flex flex-wrap gap-1">
      {visible.map((v) => (
        <Chip key={v} size="sm" variant="flat">{v}</Chip>
      ))}
      {hidden.length > 0 && (
        <Tooltip
          classNames={CHART_TOOLTIP_CLASSES}
          placement="top"
          content={
            <div className="flex flex-col gap-0.5 max-w-xs py-1">
              {hidden.map((v) => (
                <code key={v} className="text-xs">{v}</code>
              ))}
            </div>
          }
        >
          <Chip size="sm" variant="flat" color="primary">
            +{hidden.length} más
          </Chip>
        </Tooltip>
      )}
    </div>
  );
}
