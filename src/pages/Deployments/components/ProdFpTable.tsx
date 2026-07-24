import { Button } from "@heroui/button";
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

export interface ProdFpTableProps {
  items: ProdStatusItem[];
  /** Map `image_repo` → RegistryImage[] ordenadas desc por `pushed_at`. */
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

/** Tabla compacta de FPs deployables. Todos los controles inline en la
 *  fila — sin accordion. Layout por columnas: FP, estado, tag actual,
 *  selector de tag a promover, botón Promover, última promoción,
 *  acciones (Detalles). Rollback vive en el modal de Detalles (donde está
 *  el historial completo con un botón por fila). */
export function ProdFpTable({
  items, imagesByRepo, remoteReachable, onPromote, onOpenDetails,
}: ProdFpTableProps) {
  return (
    <div className="overflow-x-auto rounded-md border border-default-200">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-default-100 text-default-700 text-xs uppercase tracking-wide">
            <th className="text-left px-3 py-2 font-semibold">FrontendProject</th>
            <th className="text-left px-3 py-2 font-semibold">Estado</th>
            <th className="text-left px-3 py-2 font-semibold">Tag actual</th>
            <th className="text-left px-3 py-2 font-semibold w-[200px]">
              Promover a
            </th>
            <th className="text-left px-3 py-2 font-semibold w-[100px]" />
            <th className="text-left px-3 py-2 font-semibold">Última promoción</th>
            <th className="text-right px-3 py-2 font-semibold">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const repo = item.remote?.image_repo;
            const images = repo ? (imagesByRepo.get(repo) ?? []) : [];
            return (
              <FpRow
                key={item.fp_slug}
                item={item}
                images={images}
                remoteReachable={remoteReachable}
                onPromote={onPromote}
                onOpenDetails={onOpenDetails}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ---- Fila inline ----------------------------------------------------

function FpRow({
  item, images, remoteReachable, onPromote, onOpenDetails,
}: {
  item: ProdStatusItem;
  images: RegistryImage[];
  remoteReachable: boolean;
  onPromote: ProdFpTableProps["onPromote"];
  onOpenDetails: ProdFpTableProps["onOpenDetails"];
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
    <tr className="border-t border-default-200 hover:bg-default-50">
      <td className="px-3 py-2 align-middle">
        <div className="font-medium text-foreground">{item.fp_slug}</div>
        {item.remote?.domain && (
          <div className="text-xs text-default-500">{item.remote.domain}</div>
        )}
      </td>
      <td className="px-3 py-2 align-middle">
        <StatusChip remote={item.remote} />
      </td>
      <td className="px-3 py-2 align-middle">
        {currentTag ? (
          <Chip size="sm" color="primary" variant="flat">{currentTag}</Chip>
        ) : (
          <span className="text-xs text-default-500">—</span>
        )}
      </td>
      <td className="px-3 py-2 align-middle">
        <Select
          size="sm"
          variant="bordered"
          aria-label={`Tag a promover en ${item.fp_slug}`}
          className="min-w-[160px]"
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
                  ? `${img.pushed_by.username ? `@${img.pushed_by.username}` : img.pushed_by.name} · ${formatRelative(img.pushed_at)}`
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
      </td>
      <td className="px-3 py-2 align-middle">
        <PromoteButton
          disabled={promoteDisabled}
          canPromote={canPromote}
          remoteReachable={remoteReachable}
          selectedIsCurrent={selectedTag !== "" && selectedTag === currentTag}
          onPress={handlePromote}
        />
      </td>
      <td className="px-3 py-2 align-middle">
        <LastPromotionCell promotion={item.promotions.last} />
      </td>
      <td className="px-3 py-2 align-middle text-right">
        <Button
          size="sm"
          variant="light"
          startContent={<Info size={14} />}
          onPress={() => onOpenDetails(item)}
        >
          Detalles
        </Button>
      </td>
    </tr>
  );
}

// ---- Sub-componentes de presentación (reusados por el modal) --------

export function StatusChip({ remote }: { remote: ProdStatusItem["remote"] }) {
  if (!remote) return <Chip size="sm" color="default" variant="flat">sin datos</Chip>;
  if (!remote.exists) return <Chip size="sm" color="default" variant="flat">no montado</Chip>;
  if (!remote.running) return <Chip size="sm" color="warning" variant="flat">detenido</Chip>;
  return <Chip size="sm" color="success" variant="flat">running</Chip>;
}

export function ConfirmationChip({ lastEventId }: { lastEventId: string | null }) {
  if (lastEventId) {
    return (
      <Tooltip
        content="Confirmado en vivo por webhook del mount-server"
        placement="top"
      >
        <Chip size="sm" color="success" variant="flat">en vivo</Chip>
      </Tooltip>
    );
  }
  return (
    <Tooltip
      content="Inferido por reconciliación perezosa (sin webhook confirmado)"
      placement="top"
    >
      <Chip size="sm" color="default" variant="dot">inferido</Chip>
    </Tooltip>
  );
}

function LastPromotionCell({ promotion }: { promotion: Promotion | null }) {
  if (!promotion) {
    return <span className="text-xs text-default-500">Sin promociones</span>;
  }
  return (
    <div className="flex items-center gap-2 flex-wrap text-xs">
      <span className="text-default-700 truncate max-w-[160px]">
        {promotion.requested_by.name}
      </span>
      <Tooltip content={promotion.created_at} placement="top">
        <span className="text-default-500 cursor-help">
          {formatRelative(promotion.created_at)}
        </span>
      </Tooltip>
      <ConfirmationChip lastEventId={promotion.last_event_id} />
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
