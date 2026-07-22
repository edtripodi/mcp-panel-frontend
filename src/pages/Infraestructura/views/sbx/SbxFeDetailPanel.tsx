import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Info, Rocket, RotateCcw, Server, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import type { RegistryImage, RegistryReposItem } from "../../../../api/types";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";
import { FeRegistryPushGuide } from "./push-guide/FeRegistryPushGuide";

interface Props {
  item: RegistryReposItem;
  /** Tag inferido como "montado ahora" en el sandbox (el más reciente por
   *  `pushed_at` entre todos los repos del FP). */
  currentTag: string | null;
  /** Map `image_repo → tag corriendo en prod`. Calculado por `SbxFeView`
   *  cruzando `getProdStatus` con los repos de este FP. Sin entry = no
   *  corre nada en prod para ese repo (o remoto unreachable). */
  prodTagByRepo: Map<string, string>;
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
 *  el listado). Promote a prod se gatea por separado en Prod/FE.
 *
 *  Fase F1 de #2148: header expone botón "Cómo pushear al registry" que
 *  abre `FeRegistryPushGuide` (modal 3xl con pasos numerados + gestión de
 *  tokens inline).
 *  Fase F2 de #2148: chip verde "corre en prod" por imagen que matchea
 *  `prodTagByRepo` + banda-warning en el header cuando el tag sandbox
 *  difiere del tag prod. */
export function SbxFeDetailPanel({
  item,
  currentTag,
  prodTagByRepo,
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
  const [guideOpen, setGuideOpen] = useState(false);

  const primaryProdTag = useMemo(() => {
    const webRepo = `${item.fp_slug}_web`;
    if (prodTagByRepo.has(webRepo)) return prodTagByRepo.get(webRepo) ?? null;
    const values = Array.from(prodTagByRepo.values());
    return values.length > 0 ? values[0] : null;
  }, [prodTagByRepo, item.fp_slug]);

  const showDivergenceBanner =
    primaryProdTag != null &&
    currentTag != null &&
    primaryProdTag !== currentTag;

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="flex flex-col gap-3 p-4 border-b border-divider flex-shrink-0">
        <div className="flex items-start justify-between gap-3">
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
          <div className="flex items-center gap-2 flex-shrink-0">
            {currentTag && (
              <Chip
                size="sm"
                color="primary"
                variant="flat"
                className="font-mono"
              >
                {currentTag}
              </Chip>
            )}
            <AppTooltip
              variant="action"
              title="Guía inline: docker login + tag + push"
            >
              <Button
                size="sm"
                variant="flat"
                color="primary"
                startContent={<Upload size={14} />}
                onPress={() => setGuideOpen(true)}
              >
                Cómo pushear
              </Button>
            </AppTooltip>
          </div>
        </div>

        {showDivergenceBanner && (
          <div className="rounded-md border border-warning-200 bg-warning-50 p-2.5 text-xs text-warning-800 flex items-start gap-2">
            <Info size={14} className="text-warning-600 shrink-0 mt-0.5" />
            <p>
              En producción corre{" "}
              <code className="font-mono">{primaryProdTag}</code> — sandbox
              tiene <code className="font-mono">{currentTag}</code>. Si vas a
              rollback en sbx, considerá el impacto downstream.
            </p>
          </div>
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
                  {repo.images.length} imagen
                  {repo.images.length === 1 ? "" : "es"}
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
                          isRunningInProd={
                            prodTagByRepo.get(repo.repo) === img.tag
                          }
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

      <FeRegistryPushGuide
        fpSlug={item.fp_slug}
        isOpen={guideOpen}
        onClose={() => setGuideOpen(false)}
      />
    </div>
  );
}

// ---- Sub-componentes ------------------------------------------------

function ImageRow({
  image,
  repo,
  isMounted,
  isRunningInProd,
  canMountSbx,
  canPromoteProd,
  onMountVersion,
  onPromoteToProd,
  onOpenDrawer,
}: {
  image: RegistryImage;
  repo: string;
  isMounted: boolean;
  isRunningInProd: boolean;
  canMountSbx: boolean;
  canPromoteProd: boolean;
  onMountVersion: (input: { repo: string; tag: string }) => void;
  onPromoteToProd: (input: { repo: string; tag: string }) => void;
  onOpenDrawer: (drawerKey: string) => void;
}) {
  const rowBg =
    isMounted && isRunningInProd
      ? "bg-success-50/60 hover:bg-success-100/60"
      : isMounted
        ? "bg-primary-50/60 hover:bg-primary-100/60"
        : isRunningInProd
          ? "bg-warning-50/60 hover:bg-warning-100/60"
          : "hover:bg-default-50";

  return (
    <tr
      className={`relative border-t border-default-200 cursor-pointer ${rowBg}`}
      onClick={() => onOpenDrawer(`img:${repo}:${image.tag}`)}
    >
      <td className="px-3 py-2 align-middle">
        {(isMounted || isRunningInProd) && (
          <span className="absolute top-0.5 left-1 z-10 inline-flex gap-0.5">
            {isMounted && (
              <AppTooltip
                variant="action"
                title="Montada en Sandbox"
                placement="right"
              >
                <span className="inline-flex items-center justify-center rounded-full bg-primary-100 text-primary-700 w-4 h-4 cursor-help">
                  <Server size={10} />
                </span>
              </AppTooltip>
            )}
            {isRunningInProd && (
              <AppTooltip
                variant="action"
                title="Corre en Producción"
                placement="right"
              >
                <span className="inline-flex items-center justify-center rounded-full bg-warning-100 text-warning-700 w-4 h-4 cursor-help">
                  <Rocket size={10} />
                </span>
              </AppTooltip>
            )}
          </span>
        )}
        <div className="flex items-center gap-1.5 flex-wrap">
          <code className="font-mono text-default-700">{image.tag}</code>
          {!image.tracked && (
            <AppTooltip
              variant="action"
              title="Imagen pre-atribución (sin datos de pusher)"
            >
              <Info
                size={12}
                className="text-default-400"
                aria-label="pre-atribución"
              />
            </AppTooltip>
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
            <AppTooltip
              variant="dense"
              title="Volver a esta versión"
              footer={
                canMountSbx
                  ? "Monta la sandbox en esta imagen"
                  : "Requiere capability read_full sobre este service"
              }
            >
              <span className="inline-flex">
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
              </span>
            </AppTooltip>
            <AppTooltip
              variant="dense"
              title="Promover a producción"
              footer={
                canPromoteProd
                  ? "Promueve esta versión al entorno productivo"
                  : "Requiere capability promote_prod sobre este service"
              }
            >
              <span className="inline-flex">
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
              </span>
            </AppTooltip>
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
    <AppTooltip
      variant="action"
      title={formatDateTime(iso)}
      placement="top"
    >
      <span className="text-default-700 cursor-help">
        {formatRelative(iso)}
      </span>
    </AppTooltip>
  );
}
