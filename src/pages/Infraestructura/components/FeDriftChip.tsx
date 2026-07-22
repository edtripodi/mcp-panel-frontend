import { Chip } from "@heroui/chip";
import { AppTooltip } from "../../../components/ChartTooltipCard";

interface Props {
  /** Tag inferido como "montado ahora" en el sandbox del FP. */
  sbxTag: string | null;
  /** Tag corriendo en producción según `getProdStatus.remote.current_tag`. */
  prodTag: string | null;
}

/** Chip compacto que resume la sincronización Sbx↔Prod para un FP. Vive
 *  en el header del `FeUnifiedDetailPanel` para dar señal at-a-glance
 *  sin obligar a comparar visualmente las dos columnas. Estados:
 *
 *  - Sin datos → chip default "sin push".
 *  - Mismo tag → chip success "en sync".
 *  - Distinto → chip warning "sbx ≠ prod" (tooltip con los dos tags). */
export function FeDriftChip({ sbxTag, prodTag }: Props) {
  if (!sbxTag && !prodTag) {
    return (
      <Chip size="sm" color="default" variant="flat">
        sin push
      </Chip>
    );
  }
  if (sbxTag && prodTag && sbxTag === prodTag) {
    return (
      <Chip size="sm" color="success" variant="flat">
        en sync
      </Chip>
    );
  }
  return (
    <AppTooltip
      variant="action"
      title={`sbx=${sbxTag ?? "—"} · prod=${prodTag ?? "—"}`}
      placement="top"
    >
      <Chip size="sm" color="warning" variant="flat" className="cursor-help">
        sbx ≠ prod
      </Chip>
    </AppTooltip>
  );
}
