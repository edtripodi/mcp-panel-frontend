import { Button } from "@heroui/button";
import { Container, History, Upload } from "lucide-react";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";

export interface ImageBannerCellProps {
  fpSlug: string;
  /** Display name del registry item cuando difiere del slug; `null` si
   *  coinciden. */
  displayName: string | null;
  repoCount: number;
  imageCount: number;
  onOpenPushGuide: () => void;
  onOpenHistoryDrawer: () => void;
}

/** Celda 1 de la barra de banners FE — identidad del FrontendProject.
 *  Espeja al `GitBannerCell` del BE en estructura (título arriba, counts
 *  abajo) pero con "Cómo pushear" e "Historial" como acciones — que son
 *  las dos preguntas que se responden acá y no en las otras dos cols. */
export function ImageBannerCell({
  fpSlug,
  displayName,
  repoCount,
  imageCount,
  onOpenPushGuide,
  onOpenHistoryDrawer,
}: ImageBannerCellProps) {
  return (
    <div className="min-w-0 h-full px-2 py-2 flex flex-col gap-1 justify-center">
      <div className="flex items-center gap-2 min-w-0">
        <Container
          size={12}
          className="text-primary flex-shrink-0"
          aria-hidden="true"
        />
        <h2 className="text-sm font-semibold text-foreground truncate">
          {fpSlug}
        </h2>
        {displayName && (
          <span className="text-[11px] text-default-500 truncate">
            {displayName}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1 flex-shrink-0">
          <AppTooltip
            variant="action"
            title="Historial completo de promociones del FP"
            placement="bottom"
          >
            <span className="inline-flex">
              <Button
                size="sm"
                isIconOnly
                variant="flat"
                aria-label="Historial de promociones"
                onPress={onOpenHistoryDrawer}
              >
                <History size={14} />
              </Button>
            </span>
          </AppTooltip>
          <AppTooltip
            variant="action"
            title="Guía inline: docker login + tag + push"
            placement="bottom"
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
      <div className="flex items-center gap-1.5 text-[11px] text-default-500">
        <span>
          {repoCount} {repoCount === 1 ? "repo" : "repos"}
        </span>
        <span className="text-default-400">·</span>
        <span>
          {imageCount} {imageCount === 1 ? "imagen" : "imágenes"}
        </span>
      </div>
    </div>
  );
}
