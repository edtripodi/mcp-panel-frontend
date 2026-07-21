import { Chip } from "@heroui/chip";
import type { ProdStatusItem, RegistryImage } from "../../../../api/types";
import { StatusChip } from "../../../Deployments/components/ProdFpTable";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";

interface Props {
  items: ProdStatusItem[];
  imagesByRepo: Map<string, RegistryImage[]>;
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
}

/** Col 1 (1/3) del layout Prod/FE. Minicards de FPs con estado remoto y
 *  contador de imágenes disponibles. La selección se persiste en `?slug=`
 *  vía el padre; el `aria-selected` refleja la coincidencia. */
export function ProdFeMinicardList({
  items,
  imagesByRepo,
  selectedSlug,
  onSelect,
}: Props) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-default-500 p-4">
        No hay FrontendProjects visibles para tu usuario.
      </p>
    );
  }

  return (
    <ul
      role="listbox"
      aria-label="FrontendProjects"
      className="flex flex-col"
    >
      {items.map((item) => {
        const isSelected = item.fp_slug === selectedSlug;
        const repo = item.remote?.image_repo;
        const imageCount = repo ? (imagesByRepo.get(repo)?.length ?? 0) : 0;
        const lastPromotion = item.promotions.last;
        return (
          <li key={item.fp_slug}>
            <button
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => onSelect(item.fp_slug)}
              className={[
                "w-full text-left p-3 flex flex-col gap-1.5 border-b border-divider transition-colors",
                isSelected
                  ? "bg-primary-50 border-l-2 border-l-primary"
                  : "hover:bg-default-50 border-l-2 border-l-transparent",
              ].join(" ")}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground truncate">
                  {item.fp_slug}
                </span>
                {item.remote ? (
                  <StatusChip remote={item.remote} />
                ) : (
                  <Chip size="sm" color="warning" variant="flat">
                    sin datos
                  </Chip>
                )}
              </div>
              {item.remote?.current_tag && (
                <div className="text-xs text-default-500 truncate">
                  <span className="font-mono text-foreground">
                    {item.remote.current_tag}
                  </span>
                  {item.remote.domain && (
                    <span className="text-default-400">
                      {" · "}
                      {item.remote.domain}
                    </span>
                  )}
                </div>
              )}
              <div className="flex items-center gap-2 text-[11px] text-default-400">
                <span>
                  {imageCount} imagen{imageCount === 1 ? "" : "es"}
                </span>
                {lastPromotion && (
                  <>
                    <span>·</span>
                    <span>
                      última hace {formatRelative(lastPromotion.created_at)}
                    </span>
                  </>
                )}
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
