import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getProdStatus, getRegistryRepos } from "../../api/prodRegistry";
import type { RegistryImage } from "../../api/types";
import { ApiErrorMessage } from "../../components/ApiErrorMessage";
import {
  parseViewMode, readStoredViewMode, ViewModeSwitch, writeStoredViewMode,
  type ViewMode,
} from "../../components/ViewModeSwitch";
import { ProdConfirmPromoteModal } from "./components/ProdConfirmPromoteModal";
import { ProdDeployProgressModal } from "./components/ProdDeployProgressModal";
import { ProdDetailsModal } from "./components/ProdDetailsModal";
import { ProdFpCards } from "./components/ProdFpCards";
import { ProdFpTable } from "./components/ProdFpTable";
import type { DeploymentsModalView } from "./types/modalView";

const VIEW_MODE_SECTION = "deployments";

interface PageState {
  modalView: DeploymentsModalView;
}

/** Vista `/deployments` — Fase 3 del circuito registry (directiva #2081).
 *
 *  Contenedor único: lista `getProdStatus` con toggle tabla | cards
 *  (default `table`, persistido por sección) y coordina 3 modales via
 *  discriminated union — `confirm-promote`, `mount-progress`, `details`.
 *
 *  Las imágenes disponibles del registry se traen UNA sola vez (query
 *  `getRegistryRepos`) y se distribuyen filtradas por `image_repo`. */
export function DeploymentsPage() {
  const [sp, setSp] = useSearchParams();
  const viewMode = useMemo(() => parseViewMode(sp.get("ui")), [sp]);

  // Seed inicial desde localStorage: si la URL no trae `?ui=`, aplicamos el
  // último modo elegido por el user en esta sección. Solo en mount — después
  // la URL manda. Mismo patrón que NotesPage / Plans.
  useEffect(() => {
    if (sp.has("ui")) return;
    const stored = readStoredViewMode(VIEW_MODE_SECTION);
    if (stored && stored !== "table") {
      const params = new URLSearchParams(sp);
      params.set("ui", stored);
      setSp(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSetViewMode = useCallback((next: ViewMode) => {
    writeStoredViewMode(VIEW_MODE_SECTION, next);
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      if (next === "table") params.delete("ui");
      else params.set("ui", next);
      return params;
    }, { replace: true });
  }, [setSp]);

  const [state, setState] = useState<PageState>({ modalView: null });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  const statusQuery = useQuery({
    queryKey: ["getProdStatus"],
    queryFn: getProdStatus,
  });

  const reposQuery = useQuery({
    queryKey: ["getRegistryRepos"],
    queryFn: getRegistryRepos,
    staleTime: 30_000,
  });

  /** Map `image_repo` → images[], lookup O(1). Imágenes con `pushed_at=null`
   *  (pre-atribución, `tracked=false`) van al fondo. */
  const imagesByRepo = useMemo(() => {
    const map = new Map<string, RegistryImage[]>();
    if (!reposQuery.data) return map;
    for (const fp of reposQuery.data.items) {
      for (const repo of fp.repos) {
        const sorted = [...repo.images].sort((a, b) => {
          if (a.pushed_at == null && b.pushed_at == null) return 0;
          if (a.pushed_at == null) return 1;
          if (b.pushed_at == null) return -1;
          return b.pushed_at.localeCompare(a.pushed_at);
        });
        map.set(repo.repo, sorted);
      }
    }
    return map;
  }, [reposQuery.data]);

  const handlePromote: React.ComponentProps<typeof ProdFpTable>["onPromote"] = (
    input,
  ) => {
    setKey("modalView", { kind: "confirm-promote", ...input });
  };

  const handleOpenDetails: React.ComponentProps<typeof ProdFpTable>["onOpenDetails"] =
    (item) => {
      setKey("modalView", { kind: "details", item });
    };

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Deployments</h1>
          <p className="text-sm text-default-500 mt-1">
            Promoción de imágenes FE de sandbox a producción. La orquestación
            corre en el mount-server del host de prod (10.66.66.1); el panel
            dispara el pull+swap y muestra el estado en vivo.
          </p>
        </div>
        <ViewModeSwitch value={viewMode} onChange={handleSetViewMode} />
      </header>

      {statusQuery.isLoading && (
        <div className="flex items-center gap-2 text-default-500">
          <Spinner size="sm" />
          <span className="text-sm">Cargando estado de producción…</span>
        </div>
      )}

      {statusQuery.error && (
        <ApiErrorMessage error={statusQuery.error} />
      )}

      {statusQuery.data && !statusQuery.data.remote_reachable && (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800">
          El host de producción (10.66.66.1) no está respondiendo. Se muestra
          el historial local; el estado en vivo por FP quedó no disponible.
          {statusQuery.data.remote_error && (
            <span className="block mt-1 text-xs text-warning-700">
              Detalle: {statusQuery.data.remote_error}
            </span>
          )}
        </div>
      )}

      {reposQuery.data && !reposQuery.data.registry_reachable && (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800">
          El registry no está respondiendo. Los selectores de tag caen al
          cache local (parcial).
        </div>
      )}

      {reposQuery.error && (
        <ApiErrorMessage error={reposQuery.error} />
      )}

      {statusQuery.data && statusQuery.data.items.length === 0 && (
        <div className="text-sm text-default-500">
          No hay FrontendProjects visibles para tu usuario.
        </div>
      )}

      {statusQuery.data && statusQuery.data.items.length > 0 && (
        viewMode === "cards" ? (
          <ProdFpCards
            items={statusQuery.data.items}
            imagesByRepo={imagesByRepo}
            remoteReachable={statusQuery.data.remote_reachable}
            onPromote={handlePromote}
            onOpenDetails={handleOpenDetails}
          />
        ) : (
          <ProdFpTable
            items={statusQuery.data.items}
            imagesByRepo={imagesByRepo}
            remoteReachable={statusQuery.data.remote_reachable}
            onPromote={handlePromote}
            onOpenDetails={handleOpenDetails}
          />
        )
      )}

      {state.modalView?.kind === "confirm-promote" && (
        <ProdConfirmPromoteModal
          fpSlug={state.modalView.fpSlug}
          imageRepo={state.modalView.imageRepo}
          currentTag={state.modalView.currentTag}
          targetTag={state.modalView.targetTag}
          onConfirmed={(remoteMountId) => {
            const view = state.modalView;
            if (view?.kind !== "confirm-promote") return;
            setKey("modalView", {
              kind: "mount-progress",
              remoteMountId,
              fpSlug: view.fpSlug,
              tag: view.targetTag,
            });
          }}
          onCancel={() => setKey("modalView", null)}
        />
      )}

      {state.modalView?.kind === "mount-progress" && (
        <ProdDeployProgressModal
          remoteMountId={state.modalView.remoteMountId}
          fpSlug={state.modalView.fpSlug}
          tag={state.modalView.tag}
          onClose={() => setKey("modalView", null)}
        />
      )}

      {state.modalView?.kind === "details" && (
        <ProdDetailsModal
          item={state.modalView.item}
          remoteReachable={statusQuery.data?.remote_reachable ?? false}
          onRollback={(input) => setKey("modalView", { kind: "confirm-promote", ...input })}
          onClose={() => setKey("modalView", null)}
        />
      )}
    </div>
  );
}
