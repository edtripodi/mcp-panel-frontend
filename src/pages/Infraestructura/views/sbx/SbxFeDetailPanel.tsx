import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import { Info, Rocket, RotateCcw } from "lucide-react";
import type { RegistryImage, RegistryReposItem } from "../../../../api/types";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";

interface Props {
  item: RegistryReposItem;
  /** Tag inferido como "montado ahora" en el sandbox (el más reciente por
   *  `pushed_at` entre todos los repos del FP). */
  currentTag: string | null;
  onMountVersion: (input: { repo: string; tag: string }) => void;
  onPromoteToProd: (input: { repo: string; tag: string }) => void;
  onOpenDrawer: (drawerKey: string) => void;
}

/** Col 2 (2/3) del layout Sbx/FE. Sub-secciones por cada `repo` dentro
 *  del FP (típicamente 1 servible `<slug>_web` + posibles artefactos como
 *  `<slug>_smoketest`). Cada sub-sección lista sus imágenes con las 2
 *  acciones principales: "Volver a esta versión" (rollback sandbox) y
 *  "Promover a prod" (cross-jump).
 *
 *  Gate: `read_full` sobre el FP para el mount manual (misma cap que ver
 *  el listado). Promote a prod se gatea por separado en Prod/FE. */
export function SbxFeDetailPanel({
  item,
  currentTag,
  onMountVersion,
  onPromoteToProd,
  onOpenDrawer,
}: Props) {
  const { has } = useWorkspace();
  const canMountSbx = has("read_full", {
    type: "frontend_project",
    id: item.fp_slug,
  });
  const canPromoteProd = has("promote_prod", {
    type: "frontend_project",
    id: item.fp_slug,
  });

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="flex items-start justify-between gap-3 p-4 border-b border-divider flex-shrink-0">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground truncate">
            {item.fp_slug}
          </h2>
          {item.name !== item.fp_slug && (
            <p className="text-xs text-default-500 truncate mt-0.5">
              {item.name}
            </p>
          )}
        </div>
        {currentTag && (
          <Chip size="sm" color="primary" variant="flat" className="font-mono">
            {currentTag}
          </Chip>
        )}
      </header>

      <div className="flex-1 overflow-auto p-4 space-y-6">
        {item.repos.length === 0 ? (
          <p className="text-xs text-default-500">
            Sin repos en el registry para este FP.
          </p>
        ) : (
          item.repos.map((repo) => (
            <section key={repo.repo} className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
                  {repo.repo}
                </h3>
                <span className="text-[11px] text-default-500">
                  {repo.images.length} imagen{repo.images.length === 1 ? "" : "es"}
                </span>
              </div>
              {repo.images.length === 0 ? (
                <p className="text-xs text-default-500">
                  Sin imágenes en este repo.
                </p>
              ) : (
                <div className="border border-default-200 rounded-md overflow-hidden">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-default-700 uppercase tracking-wide">
                        <ThSticky>Tag</ThSticky>
                        <ThSticky>Pusheado por</ThSticky>
                        <ThSticky>Cuándo</ThSticky>
                        <ThSticky>Digest</ThSticky>
                        <ThSticky align="right">Acciones</ThSticky>
                      </tr>
                    </thead>
                    <tbody>
                      {repo.images.map((img) => (
                        <ImageRow
                          key={img.tag}
                          image={img}
                          repo={repo.repo}
                          isMounted={img.tag === currentTag}
                          canMountSbx={canMountSbx}
                          canPromoteProd={canPromoteProd}
                          onMountVersion={onMountVersion}
                          onPromoteToProd={onPromoteToProd}
                          onOpenDrawer={onOpenDrawer}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))
        )}
      </div>
    </div>
  );
}

// ---- Sub-componentes ------------------------------------------------

function ImageRow({
  image,
  repo,
  isMounted,
  canMountSbx,
  canPromoteProd,
  onMountVersion,
  onPromoteToProd,
  onOpenDrawer,
}: {
  image: RegistryImage;
  repo: string;
  isMounted: boolean;
  canMountSbx: boolean;
  canPromoteProd: boolean;
  onMountVersion: (input: { repo: string; tag: string }) => void;
  onPromoteToProd: (input: { repo: string; tag: string }) => void;
  onOpenDrawer: (drawerKey: string) => void;
}) {
  return (
    <tr
      className="border-t border-default-200 hover:bg-default-50 cursor-pointer"
      onClick={() => onOpenDrawer(`img:${repo}:${image.tag}`)}
    >
      <td className="px-3 py-2 align-middle">
        <div className="flex items-center gap-1.5">
          <code className="font-mono text-default-700">{image.tag}</code>
          {isMounted && (
            <Chip size="sm" color="primary" variant="flat">
              montada
            </Chip>
          )}
          {!image.tracked && (
            <Tooltip content="Imagen pre-atribución (sin datos de pusher)">
              <Info
                size={12}
                className="text-default-400"
                aria-label="pre-atribución"
              />
            </Tooltip>
          )}
        </div>
      </td>
      <td className="px-3 py-2 align-middle">
        <span className="text-default-700">
          {image.pushed_by?.name ?? "—"}
        </span>
      </td>
      <td className="px-3 py-2 align-middle">
        <TimestampWithTooltip iso={image.pushed_at} />
      </td>
      <td className="px-3 py-2 align-middle">
        <code className="text-default-500 text-[11px]">
          {image.digest ? image.digest.slice(7, 19) : "—"}
        </code>
      </td>
      <td
        className="px-3 py-2 align-middle text-right whitespace-nowrap"
        onClick={(e) => e.stopPropagation()}
      >
        {isMounted ? (
          <span className="text-default-400 text-[11px]">montada ahora</span>
        ) : (
          <div className="inline-flex gap-1">
            <Tooltip content="Volver la sandbox a esta versión">
              <Button
                size="sm"
                variant="light"
                color="primary"
                isIconOnly
                aria-label="Volver a esta versión"
                isDisabled={!canMountSbx}
                onPress={() => onMountVersion({ repo, tag: image.tag })}
              >
                <RotateCcw size={14} />
              </Button>
            </Tooltip>
            <Tooltip content="Promover esta versión a producción">
              <Button
                size="sm"
                variant="light"
                color="warning"
                isIconOnly
                aria-label="Promover a producción"
                isDisabled={!canPromoteProd}
                onPress={() => onPromoteToProd({ repo, tag: image.tag })}
              >
                <Rocket size={14} />
              </Button>
            </Tooltip>
          </div>
        )}
      </td>
    </tr>
  );
}

function ThSticky({
  children,
  align = "left",
}: {
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  return (
    <th
      className={[
        "sticky top-0 z-10 bg-default-100 px-3 py-2 font-semibold",
        align === "right" ? "text-right" : "text-left",
      ].join(" ")}
    >
      {children}
    </th>
  );
}

function TimestampWithTooltip({ iso }: { iso: string | null }) {
  if (!iso) return <span className="text-default-400">—</span>;
  return (
    <Tooltip content={formatDateTime(iso)} placement="top">
      <span className="text-default-700 cursor-help">
        {formatRelative(iso)}
      </span>
    </Tooltip>
  );
}
