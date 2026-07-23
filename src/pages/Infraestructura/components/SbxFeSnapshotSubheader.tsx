import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { ScrollText, Server, Upload } from "lucide-react";
import { AppTooltip } from "../../../components/ChartTooltipCard";

interface Props {
  fpSlug: string;
  /** name del registry item cuando difiere del slug; `null` si coinciden. */
  displayName: string | null;
  /** Tag inferido como "montado ahora" en el sandbox. */
  currentTag: string | null;
  onOpenPushGuide: () => void;
  /** Abre la consola de logs del FP en el drawer (`logs:<slug>`). */
  onOpenLogs: () => void;
}

/** Banner Sandbox del FE Tab. Estructura fija de 2 rows (acciones + slug)
 *  con `h-8` explícito en la primera para que el Button "Cómo pushear"
 *  (~28px) no rompa la paridad de altura con `ProdFeSnapshotSubheader`
 *  cuando ambos viven side-by-side en un grid. */
export function SbxFeSnapshotSubheader({
  fpSlug,
  displayName,
  currentTag,
  onOpenPushGuide,
  onOpenLogs,
}: Props) {
  return (
    <div className="p-3 bg-secondary-50/30 flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 h-8">
        <span className="inline-flex items-center gap-1 font-semibold text-secondary-700 text-xs">
          <Server size={12} className="text-secondary" />
          Sandbox
        </span>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {currentTag && (
            <Chip
              size="sm"
              color="secondary"
              variant="flat"
              className="font-mono"
            >
              {currentTag}
            </Chip>
          )}
          <AppTooltip
            variant="action"
            title="Ver los access logs de nginx de este FP"
          >
            <Button
              isIconOnly
              size="sm"
              variant="flat"
              aria-label="Ver los logs del frontend"
              onPress={onOpenLogs}
            >
              <ScrollText size={12} />
            </Button>
          </AppTooltip>
          <AppTooltip
            variant="action"
            title="Guía inline: docker login + tag + push"
          >
            <Button
              size="sm"
              variant="flat"
              color="secondary"
              startContent={<Upload size={12} />}
              onPress={onOpenPushGuide}
            >
              Cómo pushear
            </Button>
          </AppTooltip>
        </div>
      </div>
      <div className="min-w-0 flex items-baseline gap-2">
        <h2 className="text-sm font-semibold text-foreground truncate">
          {fpSlug}
        </h2>
        {displayName && (
          <span className="text-[11px] text-default-500 truncate">
            {displayName}
          </span>
        )}
      </div>
    </div>
  );
}
