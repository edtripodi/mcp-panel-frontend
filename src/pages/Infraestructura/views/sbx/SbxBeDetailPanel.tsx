import { Button } from "@heroui/button";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { Rocket } from "lucide-react";
import { mcp } from "../../../../api/managementClient";
import type {
  FeatureJob,
  LocalDev,
  MountRecentCommitsResponse,
  MountState,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { SandboxActionStrip } from "../../../Sandbox/components/SandboxActionStrip";
import { MountHistoryTable } from "../../../Sandbox/components/MountHistoryTable";
import { SandboxAuditView } from "../../../Sandbox/views/SandboxAuditView";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";
import { InfraDetailDrawer } from "../../components/InfraDetailDrawer";
import { BeCanonicalSection } from "./sections/BeCanonicalSection";
import { BeWorktreesSection } from "./sections/BeWorktreesSection";
import { BeBuildsSection } from "./sections/BeBuildsSection";
import { BeMountHistorySection } from "./sections/BeMountHistorySection";

const MOUNT_STALE_MS = 5 * 60 * 1000;

interface Props {
  selectedSlug: string | null;
  devsById: Map<number, LocalDev>;
  linkedFeatureJobBySlug: Map<string, FeatureJob>;
  drawerKey: string | null;
  onCloseDetail: () => void;
  onRequestMount: (mount: MountState) => void;
  onCreateWorktree: (mount: MountState) => void;
  onOpenDrawer: (key: string) => void;
  onCloseDrawer: () => void;
  /** Cross-jump a Prod/BE con el mismo slug seleccionado. Preserva el
   *  `service_slug` en el mismo espacio de nombres. */
  onJumpToProd: (slug: string) => void;
}

/** Col 2 (4/5) del layout Sbx/BE — rediseño Fase A #2130.
 *
 *  Cuando hay `slug`, renderiza layout lineal en secciones (canonical +
 *  worktrees + builds + historial) que invierte la jerarquía del
 *  ex-`ServiceDetailPanel`: las ramas son el pivote conceptual.
 *
 *  Cuando no hay `slug`, mantiene el empty state con `SandboxAuditView`
 *  (dashboard con 3 sub-tabs: General / Sandboxes vivos / Timeline). */
export function SbxBeDetailPanel(props: Props) {
  if (!props.selectedSlug) {
    return (
      <div className="flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden">
        <SandboxAuditView />
      </div>
    );
  }
  return <BeContent {...props} slug={props.selectedSlug} />;
}

// ---- Contenido con slug seleccionado -----------------------------

function BeContent({
  slug,
  devsById,
  linkedFeatureJobBySlug,
  drawerKey,
  onCloseDetail,
  onRequestMount,
  onCreateWorktree,
  onOpenDrawer,
  onCloseDrawer,
  onJumpToProd,
}: Props & { slug: string }) {
  const mountQuery = useQuery({
    queryKey: ["getMountState", slug],
    queryFn: async () =>
      (
        await mcp.get<MountState>(`/api/management/services/${slug}/mount`)
      ).data,
    staleTime: MOUNT_STALE_MS,
    refetchOnMount: false,
  });

  const linkedJob = linkedFeatureJobBySlug.get(slug) ?? null;
  const mount = mountQuery.data ?? null;

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="flex items-start justify-between gap-3 p-4 border-b border-divider flex-shrink-0">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground truncate">
            {slug}
          </h2>
          {mount?.applied_label && (
            <p className="text-xs text-default-500 truncate mt-0.5">
              Aplicado: <code className="font-mono">{mount.applied_label}</code>
            </p>
          )}
        </div>
        <div className="flex items-center gap-1">
          <AppTooltip variant="action" title="Ver este backend en Producción">
            <Button
              isIconOnly
              size="sm"
              variant="light"
              color="warning"
              aria-label="Ver en Producción / BE"
              onPress={() => onJumpToProd(slug)}
            >
              <Rocket size={16} />
            </Button>
          </AppTooltip>
          <SandboxActionStrip
            serviceSlug={slug}
            mount={mount}
            onRequestMount={onRequestMount}
            onCreateWorktree={onCreateWorktree}
            onClose={onCloseDetail}
          />
        </div>
      </header>

      <div className="flex-1 overflow-auto p-4 space-y-6">
        {mountQuery.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-sm">Cargando estado del mount…</span>
          </div>
        )}

        {mountQuery.error && <ApiErrorMessage error={mountQuery.error} />}

        {mount && (
          <>
            <BeCanonicalSection mount={mount} onOpenDrawer={onOpenDrawer} />
            <BeWorktreesSection
              mount={mount}
              devsById={devsById}
              linkedFeatureJob={linkedJob}
              onCreateWorktree={() => onCreateWorktree(mount)}
              onOpenDrawer={onOpenDrawer}
            />
            <BeBuildsSection
              serviceSlug={slug}
              devsById={devsById}
              onOpenDrawer={onOpenDrawer}
            />
            <BeMountHistorySection
              serviceSlug={slug}
              devsById={devsById}
              onOpenHistory={() => onOpenDrawer("history")}
            />
          </>
        )}
      </div>

      <InfraDetailDrawer
        isOpen={!!drawerKey && !!mount}
        onClose={onCloseDrawer}
        title={slug}
        subtitle={drawerKey ?? undefined}
      >
        {mount && drawerKey && (
          <DrawerContent
            slug={slug}
            mount={mount}
            drawerKey={drawerKey}
            devsById={devsById}
          />
        )}
      </InfraDetailDrawer>
    </div>
  );
}

// ---- Drawer content dispatcher -----------------------------------

function DrawerContent({
  slug,
  mount,
  drawerKey,
  devsById,
}: {
  slug: string;
  mount: MountState;
  drawerKey: string;
  devsById: Map<number, LocalDev>;
}) {
  if (drawerKey === "history") {
    return (
      <div className="p-4">
        <h3 className="text-sm font-semibold text-foreground mb-3">
          Historial completo de eventos mount
        </h3>
        <MountHistoryTable serviceSlug={slug} devsById={devsById} />
      </div>
    );
  }
  if (drawerKey.startsWith("wt:")) {
    const label = drawerKey.slice(3);
    return <WorktreeDrawerContent slug={slug} mount={mount} label={label} />;
  }
  if (drawerKey.startsWith("build:")) {
    const id = Number.parseInt(drawerKey.slice(6), 10);
    return (
      <div className="p-4 text-sm text-default-500">
        Detalle extendido del build #{id} — TBD Fase C. Ver la tabla de
        builds arriba para el status inline y el disparo.
      </div>
    );
  }
  return (
    <p className="p-4 text-sm text-default-500">
      Contenido desconocido: <code className="font-mono">{drawerKey}</code>.
    </p>
  );
}

// ---- Worktree drawer content ------------------------------------

function WorktreeDrawerContent({
  slug,
  mount,
  label,
}: {
  slug: string;
  mount: MountState;
  label: string;
}) {
  const worktrees = mount.worktrees ?? [];
  const wtRaw = worktrees.find((w) =>
    typeof w === "string" ? w === label : w.label === label,
  );
  const wt = typeof wtRaw === "string" ? { label: wtRaw, git: null } : wtRaw;

  const commitsQuery = useQuery({
    queryKey: ["mountRecentCommits", slug, label, 10],
    queryFn: async () =>
      (
        await mcp.get<MountRecentCommitsResponse>(
          `/api/management/services/${slug}/mount/recent_commits`,
          { params: { worktree: label, limit: 10 } },
        )
      ).data,
    staleTime: 60_000,
  });

  const commits = commitsQuery.data?.commits ?? [];

  if (!wt) {
    return (
      <p className="p-4 text-sm text-default-500">
        Worktree <code className="font-mono">{label}</code> no encontrado.
      </p>
    );
  }

  const git = wt.git;
  const ref = git?.ref ?? (typeof wtRaw === "object" ? wtRaw.branch : null);

  return (
    <div className="p-4 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-2">
          Worktree <code className="font-mono">{label}</code>
        </h3>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-xs">
          <Term>Ref</Term>
          <Desc mono>{ref ?? "—"}</Desc>
          <Term>HEAD SHA</Term>
          <Desc mono breakAll>
            {git?.head_sha ?? "—"}
          </Desc>
          <Term>Dirty</Term>
          <Desc>{git?.dirty ? "sí" : "no"}</Desc>
          {git?.head_subject && (
            <>
              <Term>Commit</Term>
              <Desc>{git.head_subject}</Desc>
            </>
          )}
          {git?.head_author && (
            <>
              <Term>Autor</Term>
              <Desc>
                {git.head_author}
                {git.head_author_email && (
                  <span className="text-default-500">
                    {" "}
                    ({git.head_author_email})
                  </span>
                )}
              </Desc>
            </>
          )}
          {git?.head_at && (
            <>
              <Term>Cuándo</Term>
              <Desc>{formatDateTime(git.head_at)}</Desc>
            </>
          )}
          {!git && (
            <>
              <Term>Git</Term>
              <Desc>Host git ↯ — sin datos enriquecidos.</Desc>
            </>
          )}
        </dl>
      </div>

      <div>
        <h4 className="text-xs font-semibold text-default-700 uppercase tracking-wide mb-2">
          Últimos commits
        </h4>
        {commitsQuery.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-xs">Cargando commits…</span>
          </div>
        )}
        {commitsQuery.error && <ApiErrorMessage error={commitsQuery.error} />}
        {commitsQuery.data && commits.length === 0 && (
          <p className="text-xs text-default-500">
            Sin commits en el rango consultado.
          </p>
        )}
        {commits.length > 0 && (
          <ol className="space-y-1.5">
            {commits.map((c) => (
              <li
                key={c.sha}
                className="border border-default-200 rounded-md p-2 text-xs space-y-0.5"
              >
                <div className="flex items-center gap-2">
                  <code className="text-default-500 text-[11px]">{c.short}</code>
                  <span className="text-foreground truncate">{c.subject}</span>
                </div>
                <div className="text-[11px] text-default-400">
                  {c.author_name} ·{" "}
                  <AppTooltip
                    variant="action"
                    title={formatDateTime(c.at)}
                    placement="top"
                  >
                    <span className="cursor-help">{formatRelative(c.at)}</span>
                  </AppTooltip>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

// ---- Helpers ---------------------------------------------------

function Term({ children }: { children: React.ReactNode }) {
  return (
    <dt className="text-default-500 uppercase tracking-wide text-[10px] pt-0.5">
      {children}
    </dt>
  );
}

function Desc({
  children,
  mono = false,
  breakAll = false,
}: {
  children: React.ReactNode;
  mono?: boolean;
  breakAll?: boolean;
}) {
  return (
    <dd
      className={[
        "text-default-700",
        mono ? "font-mono" : "",
        breakAll ? "break-all" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </dd>
  );
}
