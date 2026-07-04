import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Checkbox } from "@heroui/checkbox";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@heroui/popover";
import { Spinner } from "@heroui/spinner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Filter, RefreshCw, Search, X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { mcp } from "../../api/managementClient";
import type { LocalDev, MountState } from "../../api/types";
import { ApiErrorMessage } from "../../components/ApiErrorMessage";
import { CreateWorktreeModal } from "./components/CreateWorktreeModal";
import { MountActionsBar } from "./components/MountActionsBar";
import { MountHistoryTable } from "./components/MountHistoryTable";
import { MountQueueList } from "./components/MountQueueList";
import { MountStatusCard } from "./components/MountStatusCard";
import { RequestMountModal } from "./components/RequestMountModal";
import { ServicesMountTable } from "./components/ServicesMountTable";
import { WorktreesTable } from "./components/WorktreesTable";
import type { SandboxFilters } from "./types/filters";
import type { SandboxModalView } from "./types/modalView";

/** Cuenta filtros avanzados (los del popover) activos. `serviceSearch` y
 *  `onlyLeased` no cuentan porque tienen su propio UI dedicado en la barra. */
function countAdvancedActive(f: SandboxFilters): number {
  let n = 0;
  if (f.stackFilter) n++;
  return n;
}

export function SandboxPage() {
  const [sp, setSp] = useSearchParams();
  const qc = useQueryClient();

  const filters = useMemo<SandboxFilters>(() => ({
    serviceSearch: sp.get("q") ?? "",
    stackFilter: sp.get("stack") ?? "",
    onlyLeased: sp.get("leased") === "1",
  }), [sp]);

  const selectedSlug = sp.get("slug");

  const writeUrl = useCallback((
    next: SandboxFilters,
    nextSlug: string | null | undefined,
  ) => {
    const params = new URLSearchParams();
    if (next.serviceSearch) params.set("q", next.serviceSearch);
    if (next.stackFilter) params.set("stack", next.stackFilter);
    if (next.onlyLeased) params.set("leased", "1");
    if (nextSlug) params.set("slug", nextSlug);
    setSp(params, { replace: true });
  }, [setSp]);

  const patchFilters = useCallback((patch: Partial<SandboxFilters>) => {
    writeUrl({ ...filters, ...patch }, selectedSlug);
  }, [filters, selectedSlug, writeUrl]);

  const handleSelectSlug = useCallback((slug: string) => {
    writeUrl(filters, slug);
  }, [filters, writeUrl]);

  const handleCloseDetail = useCallback(() => {
    writeUrl(filters, null);
  }, [filters, writeUrl]);

  const handleResetFilters = useCallback(() => {
    writeUrl(
      { serviceSearch: "", stackFilter: "", onlyLeased: false },
      selectedSlug,
    );
  }, [selectedSlug, writeUrl]);

  const handleRefresh = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["getMountState"] });
    qc.invalidateQueries({ queryKey: ["getListarServicesForSandbox"] });
    qc.invalidateQueries({ queryKey: ["getMountHistory"] });
  }, [qc]);

  const [modalView, setModalView] = useState<SandboxModalView>(null);
  const closeModal = useCallback(() => setModalView(null), []);

  const activeAdvanced = countAdvancedActive(filters);
  const anyActive = activeAdvanced > 0 || filters.onlyLeased;

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Sandbox</h1>
          <p className="text-sm text-default-500 mt-1">
            Estado del <b>mount</b> (lease sobre el sandbox) y <b>worktrees</b>
            {" "}de cada backend. Fan-out client-side por ahora (FR #1622 al MCP
            {" "}pide un endpoint bulk).
          </p>
        </div>
        <Button
          size="sm"
          variant="flat"
          startContent={<RefreshCw size={16} />}
          onPress={handleRefresh}
        >
          Refrescar
        </Button>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-3 h-full overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <Input
              size="sm"
              variant="bordered"
              placeholder="Buscar service (slug, nombre, stack o dominio)"
              value={filters.serviceSearch}
              onValueChange={(v) => patchFilters({ serviceSearch: v })}
              startContent={<Search size={14} className="text-default-400" />}
              endContent={
                <Popover placement="bottom-end">
                  <PopoverTrigger>
                    <Button
                      size="sm"
                      isIconOnly
                      variant="light"
                      aria-label="Filtros avanzados"
                    >
                      <span className="relative inline-flex">
                        <Filter size={16} />
                        {activeAdvanced > 0 && (
                          <span
                            aria-hidden
                            className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-primary"
                          />
                        )}
                      </span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="p-3 min-w-[240px]">
                    <div className="flex flex-col gap-2 w-full">
                      <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
                        Stack
                      </p>
                      <Input
                        size="sm"
                        variant="bordered"
                        placeholder="ej: django, react (opcional)"
                        value={filters.stackFilter}
                        onValueChange={(v) => patchFilters({ stackFilter: v })}
                        isClearable
                        onClear={() => patchFilters({ stackFilter: "" })}
                      />
                    </div>
                  </PopoverContent>
                </Popover>
              }
              isClearable
              onClear={() => patchFilters({ serviceSearch: "" })}
              className="flex-1 min-w-[280px]"
            />
            <Checkbox
              size="sm"
              isSelected={filters.onlyLeased}
              onValueChange={(v) => patchFilters({ onlyLeased: v })}
            >
              Sólo con lease activo
            </Checkbox>
            {anyActive && (
              <Button
                size="sm"
                variant="light"
                startContent={<X size={14} />}
                onPress={handleResetFilters}
              >
                Limpiar filtros
              </Button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-auto">
            <ServicesMountTable
              filters={filters}
              selectedSlug={selectedSlug}
              onSelectSlug={handleSelectSlug}
            />
          </div>
        </CardBody>
      </Card>

      <SandboxDetailModal
        serviceSlug={selectedSlug}
        onClose={handleCloseDetail}
        onRequestMount={(mount) =>
          setModalView({ kind: "request_mount", service: mount })
        }
        onCreateWorktree={(mount) =>
          setModalView({
            kind: "create_worktree",
            serviceSlug: mount.service_slug,
            existingLabels: mount.worktrees,
          })
        }
      />

      {modalView?.kind === "request_mount" && (
        <RequestMountModal
          serviceSlug={modalView.service.service_slug}
          mount={modalView.service}
          onClose={closeModal}
        />
      )}
      {modalView?.kind === "create_worktree" && (
        <CreateWorktreeModal
          serviceSlug={modalView.serviceSlug}
          existingLabels={modalView.existingLabels}
          onClose={closeModal}
        />
      )}
    </div>
  );
}

interface SandboxDetailModalProps {
  serviceSlug: string | null;
  onClose: () => void;
  onRequestMount: (mount: MountState) => void;
  onCreateWorktree: (mount: MountState) => void;
}

/** Modal wrapper — el detail se abre como overlay (pattern canónico del panel,
 *  igual que PlansModal), no como panel lateral fijo. Cerrar con X, backdrop
 *  o Escape limpia `?slug=` de la URL y desmontea el detail. */
function SandboxDetailModal(
  { serviceSlug, onClose, onRequestMount, onCreateWorktree }: SandboxDetailModalProps,
) {
  return (
    <Modal
      isOpen={serviceSlug != null}
      onClose={onClose}
      size="5xl"
      scrollBehavior="inside"
      classNames={{
        // El scroll vive DENTRO del tab content (para que Refrescar, status
        // card, actions y tabs nav queden fijos). ModalBody no scrollea.
        body: "!py-0 bg-content1 flex flex-col",
      }}
    >
      <ModalContent className="!max-w-[1280px] h-[95vh] flex flex-col overflow-hidden">
        {serviceSlug && (
          <>
            <ModalHeader className="flex-shrink-0 flex flex-col gap-1">
              <span className="text-base font-semibold">{serviceSlug}</span>
              <span className="text-xs text-default-500 font-normal">
                Sandbox — estado del mount, worktrees, historial y cola.
              </span>
            </ModalHeader>
            <ModalBody className="flex-1 min-h-0 overflow-hidden pt-2">
              <SandboxDetail
                serviceSlug={serviceSlug}
                onRequestMount={onRequestMount}
                onCreateWorktree={onCreateWorktree}
              />
            </ModalBody>
            <ModalFooter className="flex-shrink-0">
              <Button size="sm" variant="light" onPress={onClose}>
                Cerrar
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}

interface SandboxDetailProps {
  serviceSlug: string;
  onRequestMount: (mount: MountState) => void;
  onCreateWorktree: (mount: MountState) => void;
}

const DETAIL_STALE_MS = 5 * 60 * 1000;

/** SandboxDetail es la única fuente de la data del mount para el detail.
 *  Fetchea una sola vez y pasa `mount` + `devsById` por props a los hijos
 *  (P3 del análisis de HAR — evita N observers separados con el mismo
 *  queryKey y clarifica el flow). El botón "Refrescar" invalida solo las
 *  queries del slug abierto. */
function SandboxDetail(
  { serviceSlug, onRequestMount, onCreateWorktree }: SandboxDetailProps,
) {
  const qc = useQueryClient();

  const mountQuery = useQuery({
    queryKey: ["getMountState", serviceSlug],
    queryFn: async () => (
      await mcp.get<MountState>(
        `/api/management/services/${serviceSlug}/mount`,
      )
    ).data,
    staleTime: DETAIL_STALE_MS,
    refetchOnMount: false,
  });

  const devsQuery = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs")
    ).data,
    staleTime: DETAIL_STALE_MS,
    refetchOnMount: false,
  });
  const devsById = useMemo(() => {
    const map = new Map<number, LocalDev>();
    for (const d of devsQuery.data ?? []) {
      if (d) map.set(d.id, d);
    }
    return map;
  }, [devsQuery.data]);

  const handleRefreshThis = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["getMountState", serviceSlug] });
    qc.invalidateQueries({ queryKey: ["getMountHistory", serviceSlug] });
  }, [qc, serviceSlug]);

  if (mountQuery.isLoading) {
    return (
      <div className="p-3">
        <Spinner size="sm" label="Cargando estado del sandbox…" />
      </div>
    );
  }
  if (mountQuery.error) return <ApiErrorMessage error={mountQuery.error} />;
  if (!mountQuery.data) return null;

  const mount = mountQuery.data;

  return (
    <div className="flex flex-col gap-4 h-full min-h-0">
      <div className="flex justify-end flex-shrink-0">
        <Button
          size="sm"
          variant="flat"
          startContent={<RefreshCw size={14} />}
          isLoading={mountQuery.isFetching}
          onPress={handleRefreshThis}
        >
          Refrescar
        </Button>
      </div>
      <div className="flex-shrink-0">
        <MountStatusCard mount={mount} devsById={devsById} />
      </div>
      <div className="flex-shrink-0">
        <MountActionsBar
          serviceSlug={serviceSlug}
          mount={mount}
          onRequestMount={() => onRequestMount(mount)}
        />
      </div>
      <DetailTabs
        serviceSlug={serviceSlug}
        mount={mount}
        devsById={devsById}
        onCreateWorktree={() => onCreateWorktree(mount)}
      />
    </div>
  );
}

type DetailTab = "worktrees" | "history" | "queue";

const DETAIL_TAB_LABELS: Record<DetailTab, string> = {
  worktrees: "Worktrees",
  history: "Historial",
  queue: "Cola",
};

interface DetailTabsProps {
  serviceSlug: string;
  mount: MountState;
  devsById: Map<number, LocalDev>;
  onCreateWorktree: () => void;
}

function DetailTabs(
  { serviceSlug, mount, devsById, onCreateWorktree }: DetailTabsProps,
) {
  const [tab, setTab] = useState<DetailTab>("worktrees");
  return (
    <div className="flex flex-col flex-1 min-h-0 gap-3">
      <nav
        role="tablist"
        aria-label="Detalle del sandbox"
        className="flex flex-wrap gap-1 border-b border-divider flex-shrink-0"
      >
        {(Object.keys(DETAIL_TAB_LABELS) as DetailTab[]).map((k) => (
          <button
            type="button"
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={
              "min-h-11 px-4 text-sm transition border-b-2 " + (
                tab === k
                  ? "border-primary text-primary font-medium"
                  : "border-transparent text-default-500 hover:text-foreground"
              )
            }
          >
            {DETAIL_TAB_LABELS[k]}
          </button>
        ))}
      </nav>
      {/* Único scroll container del detail: solo el tab body scrollea, el
          resto del modal (Refrescar, StatusCard, ActionsBar, tabs nav) queda
          fijo. Vertical con barra visible; horizontal bloqueado con
          `overflow-x-hidden`. */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        {tab === "worktrees" && (
          <WorktreesTable
            serviceSlug={serviceSlug}
            worktrees={mount.worktrees}
            appliedLabel={mount.applied_label}
            onOpenCreate={onCreateWorktree}
          />
        )}
        {tab === "history" && (
          <MountHistoryTable serviceSlug={serviceSlug} devsById={devsById} />
        )}
        {tab === "queue" && (
          <MountQueueList queue={mount.queue} devsById={devsById} />
        )}
      </div>
    </div>
  );
}
