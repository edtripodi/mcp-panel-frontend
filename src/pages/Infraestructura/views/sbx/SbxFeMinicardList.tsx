import { Chip } from "@heroui/chip";
import type {
  RegistryImage,
  RegistryMountsItem,
  RegistryReposItem,
} from "../../../../api/types";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";

interface Props {
  items: RegistryReposItem[];
  selectedSlug: string | null;
  /** `current_mounted.tag` por FP (source of truth). Ausencia = todavía no
   *  cargó o el FP nunca corrió un mount — caemos al heurístico de última
   *  pusheada como fallback. */
  mountsByFp: Map<string, RegistryMountsItem>;
  onSelect: (fpSlug: string) => void;
}

/** Fallback: imagen más reciente por `pushed_at`. Sólo se usa cuando el mount
 *  real del FP no está disponible — el heurístico miente después de un
 *  rollback manual (la última pusheada sigue siendo la nueva pero el
 *  contenedor corre la anterior). */
function pickLatestPushed(item: RegistryReposItem): RegistryImage | null {
  let best: RegistryImage | null = null;
  for (const repo of item.repos) {
    for (const img of repo.images) {
      if (!img.pushed_at) continue;
      if (!best || (best.pushed_at && img.pushed_at > best.pushed_at)) {
        best = img;
      }
    }
  }
  return best;
}

/** Busca la row de una imagen específica por tag entre todos los repos del FP
 *  — la usamos para conseguir `pushed_at` / `pushed_by` de la imagen MONTADA
 *  (el tag lo tenemos del mount, pero los metadatos de push viven en repos). */
function findImageByTag(
  item: RegistryReposItem,
  tag: string,
): RegistryImage | null {
  for (const repo of item.repos) {
    for (const img of repo.images) {
      if (img.tag === tag) return img;
    }
  }
  return null;
}

function countImages(item: RegistryReposItem): number {
  let n = 0;
  for (const repo of item.repos) n += repo.images.length;
  return n;
}

/** Col 1 (1/3) del layout Sbx/FE. Minicards de FrontendProjects con la
 *  imagen actualmente montada en sandbox (leída de `getRegistryMounts` →
 *  `current_mounted.tag`, con fallback al último `pushed_at` cuando no
 *  hay row de mount todavía) + contador de imágenes totales. */
export function SbxFeMinicardList({
  items,
  selectedSlug,
  mountsByFp,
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
      aria-label="FrontendProjects (sandbox)"
      className="flex flex-col"
    >
      {items.map((item) => {
        const isSelected = item.fp_slug === selectedSlug;
        const mountedTag = mountsByFp.get(item.fp_slug)?.current_mounted?.tag ?? null;
        const current = mountedTag
          ? (findImageByTag(item, mountedTag) ?? pickLatestPushed(item))
          : pickLatestPushed(item);
        const total = countImages(item);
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
                {current ? (
                  <Chip size="sm" color="secondary" variant="flat">
                    montada
                  </Chip>
                ) : (
                  <Chip size="sm" color="default" variant="flat">
                    sin push
                  </Chip>
                )}
              </div>
              {item.name !== item.fp_slug && (
                <span className="text-[11px] text-default-400 truncate">
                  {item.name}
                </span>
              )}
              {current && (
                <div className="text-xs text-default-500 truncate">
                  <span className="font-mono text-foreground">
                    {current.tag}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2 text-[11px] text-default-400">
                <span>
                  {total} imagen{total === 1 ? "" : "es"}
                </span>
                {current?.pushed_at && (
                  <>
                    <span>·</span>
                    <span>
                      última {formatRelative(current.pushed_at)}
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
