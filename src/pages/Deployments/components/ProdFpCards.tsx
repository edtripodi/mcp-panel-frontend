import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Select, SelectItem } from "@heroui/select";
import { Tooltip } from "@heroui/tooltip";
import { Info } from "lucide-react";
import { useState } from "react";
import type {
  ProdStatusItem, Promotion, RegistryImage,
} from "../../../api/types";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { formatRelative } from "../../Sandbox/utils/formatRelative";
import { ConfirmationChip, StatusChip } from "./ProdFpTable";

export interface ProdFpCardsProps {
  items: ProdStatusItem[];
  imagesByRepo: Map<string, RegistryImage[]>;
  remoteReachable: boolean;
  onPromote: (input: {
    fpSlug: string;
    imageRepo: string;
    currentTag: string | null;
    targetTag: string;
  }) => void;
  onOpenDetails: (item: ProdStatusItem) => void;
}

/** Grid de cards de FPs deployables — vista alternativa a `ProdFpTable`,
 *  con la misma info empaquetada por FP. Selector de tag + botón Promover
 *  inline; rollback vive en el modal de Detalles. */
export function ProdFpCards({
  items, imagesByRepo, remoteReachable, onPromote, onOpenDetails,
}: ProdFpCardsProps) {
  return (
    <div className="grid gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => {
        const repo = item.remote?.image_repo;
        const images = repo ? (imagesByRepo.get(repo) ?? []) : [];
        return (
          <ProdFpCard
            key={item.fp_slug}
            item={item}
            images={images}
            remoteReachable={remoteReachable}
            onPromote={onPromote}
            onOpenDetails={onOpenDetails}
          />
        );
      })}
    </div>
  );
}

// ---- Card individual ------------------------------------------------

function ProdFpCard({
  item, images, remoteReachable, onPromote, onOpenDetails,
}: {
  item: ProdStatusItem;
  images: RegistryImage[];
  remoteReachable: boolean;
  onPromote: ProdFpCardsProps["onPromote"];
  onOpenDetails: ProdFpCardsProps["onOpenDetails"];
}) {
  const { has } = useWorkspace();
  const canPromote = has("promote_prod", {
    type: "frontend_project",
    id: item.fp_slug,
  });

  const currentTag = item.remote?.current_tag ?? null;
  const imageRepo = item.remote?.image_repo ?? null;

  const [selectedTag, setSelectedTag] = useState<string>(() => {
    if (currentTag && images.some((img) => img.tag === currentTag)) return currentTag;
    return images[0]?.tag ?? "";
  });

  const promoteDisabled =
    !remoteReachable
    || !canPromote
    || !imageRepo
    || !selectedTag
    || selectedTag === currentTag;

  const handlePromote = () => {
    if (!imageRepo || !selectedTag) return;
    onPromote({
      fpSlug: item.fp_slug,
      imageRepo,
      currentTag,
      targetTag: selectedTag,
    });
  };

  return (
    <Card shadow="sm">
      <CardHeader className="flex items-start justify-between gap-2 pb-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground truncate">
            {item.fp_slug}
          </h2>
          {item.remote?.domain && (
            <p className="text-xs text-default-500 truncate">
              {item.remote.domain}
            </p>
          )}
        </div>
        <StatusChip remote={item.remote} />
      </CardHeader>

      <CardBody className="flex flex-col gap-3 pt-2">
        <CurrentTagRow currentTag={currentTag} promotion={item.promotions.last} />

        <div className="flex items-end gap-2">
          <Select
            size="sm"
            variant="bordered"
            label="Promover tag"
            aria-label={`Seleccionar tag para promover en ${item.fp_slug}`}
            className="flex-1"
            selectedKeys={selectedTag ? new Set([selectedTag]) : new Set()}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as string | undefined;
              if (k) setSelectedTag(k);
            }}
            isDisabled={!remoteReachable || !canPromote || images.length === 0}
          >
            {images.map((img) => (
              <SelectItem
                key={img.tag}
                textValue={img.tag}
                description={
                  img.pushed_by
                    ? `${img.pushed_by.name} · ${formatRelative(img.pushed_at)}`
                    : `sin autor · ${formatRelative(img.pushed_at)}`
                }
              >
                {img.tag}
                {img.tag === currentTag && (
                  <span className="ml-2 text-xs text-default-400">(actual)</span>
                )}
              </SelectItem>
            ))}
          </Select>
          <PromoteButton
            disabled={promoteDisabled}
            canPromote={canPromote}
            remoteReachable={remoteReachable}
            selectedIsCurrent={selectedTag !== "" && selectedTag === currentTag}
            onPress={handlePromote}
          />
        </div>

        <div className="flex justify-end pt-1 border-t border-default-200">
          <Button
            size="sm"
            variant="light"
            startContent={<Info size={14} />}
            onPress={() => onOpenDetails(item)}
          >
            Detalles
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}

// ---- Sub-componentes internos ---------------------------------------

function CurrentTagRow({
  currentTag, promotion,
}: {
  currentTag: string | null;
  promotion: Promotion | null;
}) {
  if (!currentTag) {
    return (
      <p className="text-xs text-default-500">Sin tag corriendo actualmente.</p>
    );
  }
  return (
    <div className="flex items-center gap-2 flex-wrap text-xs">
      <span className="text-default-500">Corriendo:</span>
      <Chip size="sm" color="primary" variant="flat">{currentTag}</Chip>
      {promotion && (
        <>
          <span className="text-default-500">·</span>
          <span className="text-default-700 truncate max-w-[120px]">
            {promotion.requested_by.name}
          </span>
          <span className="text-default-500">·</span>
          <Tooltip content={promotion.created_at} placement="top">
            <span className="text-default-500 cursor-help">
              {formatRelative(promotion.created_at)}
            </span>
          </Tooltip>
          <ConfirmationChip lastEventId={promotion.last_event_id} />
        </>
      )}
    </div>
  );
}

function PromoteButton({
  disabled, canPromote, remoteReachable, selectedIsCurrent, onPress,
}: {
  disabled: boolean;
  canPromote: boolean;
  remoteReachable: boolean;
  selectedIsCurrent: boolean;
  onPress: () => void;
}) {
  const button = (
    <Button
      size="sm"
      color="primary"
      variant="flat"
      isDisabled={disabled}
      onPress={onPress}
    >
      Promover
    </Button>
  );
  if (!canPromote) {
    return (
      <Tooltip
        content="Requiere capability promote_prod sobre este FrontendProject"
        placement="top"
      >
        <span>{button}</span>
      </Tooltip>
    );
  }
  if (!remoteReachable) {
    return (
      <Tooltip content="El host de producción no responde" placement="top">
        <span>{button}</span>
      </Tooltip>
    );
  }
  if (selectedIsCurrent) {
    return (
      <Tooltip content="El tag seleccionado ya corre en prod" placement="top">
        <span>{button}</span>
      </Tooltip>
    );
  }
  return button;
}
