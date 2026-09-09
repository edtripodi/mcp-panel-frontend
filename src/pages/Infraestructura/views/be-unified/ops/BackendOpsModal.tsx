import { Button } from "@heroui/button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader,
} from "@heroui/modal";
import { useQueryClient } from "@tanstack/react-query";
import { Play, RefreshCw, Terminal } from "lucide-react";
import { useState } from "react";
import type { BeProdStatusItem } from "../../../../../api/types";
import {
  LastDeployCell,
  LastMigrationCell,
} from "../utils/prodStatusCells";
import { BeDeployProgressModal } from "../../shared/BeDeployProgressModal";
import { ExecCommandModal } from "./modals/ExecCommandModal";
import { MigrateConfirmModal } from "./modals/MigrateConfirmModal";
import { RestartConfirmModal } from "./modals/RestartConfirmModal";
import { RemoteLastDeploySummary } from "./RemoteLastDeploySummary";
import { LocalOrdersTab } from "./tabs/LocalOrdersTab";
import { MigrationsHistoryTab } from "./tabs/MigrationsHistoryTab";
import { MigrationsLiveTab } from "./tabs/MigrationsLiveTab";
import type {
  BackendOpsModalState,
  ProgressModalState,
} from "./types/backendOpsUi";

interface Props {
  state: BackendOpsModalState;
  /** Setter directo para pivotar entre `menu` y los sub-modales de acción.
   *  El padre siempre queda montado; sólo cambia el `kind`. */
  onSetState: (next: BackendOpsModalState | null) => void;
  /** Cierra el modal entero (state → null). */
  onClose: () => void;
}

type InternalTab = "live" | "history" | "orders";

const INTERNAL_TABS: { key: InternalTab; label: string }[] = [
  { key: "live", label: "Migraciones (live)" },
  { key: "history", label: "Historial" },
  { key: "orders", label: "Órdenes locales" },
];

/** Modal principal del refactor Operativa → BE (Fase 3). Único punto de
 *  entrada al flujo migrate / restart / exec de un backend en producción.
 *
 *  Layout: header con slug, bloque resumen (última migración, último deploy,
 *  detalle remoto), fila con 3 acciones que abren su sub-modal encima, y
 *  tabs internas con drift live, historial y órdenes locales. Los sub-modales
 *  montan como hijos del state — HeroUI apila; el padre no se desmonta al
 *  abrirlos, así que al cancelar el user vuelve al menú sin recargar nada.
 *
 *  `useProdStatus` NO se llama acá — el item viaja por props desde
 *  `BeUnifiedView` (una sola fuente, sin fan-out por row). */
export function BackendOpsModal({ state, onSetState, onClose }: Props) {
  const qc = useQueryClient();
  const item = state.item;
  const remote = item.remote;

  const [tab, setTab] = useState<InternalTab>("live");
  /** `remote_deploy_id` recién asignado por una mutation. Montamos el
   *  `BeDeployProgressModal` para pollear su avance. Nulleable —
   *  arranca sin progress y sólo aparece tras `onQueued`. */
  const [progress, setProgress] = useState<ProgressModalState | null>(null);

  const handleQueued = (
    opKind: "migrate" | "restart" | "exec",
    remoteDeployId: number,
  ) => {
    // Volvemos al menú del padre (cerrar el sub-modal) y disparamos el
    // progress. El sub-modal ya se desmonta porque cambia el `kind`.
    onSetState({ kind: "menu", item });
    setProgress({
      serviceSlug: item.service_slug,
      remoteDeployId,
      opKind,
    });
  };

  return (
    <>
      <Modal
        isOpen
        size="4xl"
        scrollBehavior="inside"
        onClose={onClose}
        // Cuando un sub-modal está abierto, no queremos que el click
        // afuera del padre cierre TODO. HeroUI trata cada modal con su
        // propio backdrop, pero el default `isDismissable` del padre sigue
        // activo aunque el hijo esté encima. Lo apagamos mientras hay
        // sub-modal o progress arriba.
        isDismissable={state.kind === "menu" && progress === null}
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-0.5">
            <span>
              Operativa · <code className="font-mono">{item.service_slug}</code>
              <span className="ml-2 text-xs text-default-500 font-normal">
                producción
              </span>
            </span>
            {remote?.current_version && (
              <span className="text-xs text-default-500 font-normal font-mono">
                versión corriendo: {remote.current_version}
              </span>
            )}
          </ModalHeader>

          <ModalBody className="flex flex-col gap-4 pb-4">
            {/* Bloque resumen — 3 columnas en xl, apila en mobile. */}
            <section
              aria-label="Resumen prod"
              className="grid grid-cols-1 xl:grid-cols-3 gap-3"
            >
              <SummaryCard label="Última migración">
                <LastMigrationCell mig={remote?.last_migration ?? null} />
              </SummaryCard>
              <SummaryCard label="Último deploy">
                <LastDeployCell
                  status={remote?.last_deploy?.status ?? null}
                  recreate={remote?.last_deploy?.recreate ?? null}
                />
              </SummaryCard>
              <SummaryCard label="Estado remoto">
                {remote === null ? (
                  <span className="text-warning-700 italic">
                    Host remoto no responde
                  </span>
                ) : (
                  <span className="text-default-600">
                    auto_migrate:{" "}
                    <code className="font-mono">
                      {remote.auto_migrate ? `on · ${remote.migrate_mode}` : "off"}
                    </code>
                  </span>
                )}
              </SummaryCard>
            </section>

            {/* Detalle full del último apply del hook (cuando hay). */}
            {remote?.last_deploy && (
              <RemoteLastDeploySummary lastDeploy={remote.last_deploy} />
            )}

            {/* Fila de acciones. */}
            <section
              aria-label="Acciones"
              className="flex flex-wrap items-center gap-2 border-t border-divider pt-3"
            >
              <Button
                size="sm"
                color="warning"
                startContent={<Play size={14} />}
                onPress={() => onSetState({ kind: "migrate", item })}
                isDisabled={remote === null}
              >
                Migrar
              </Button>
              <Button
                size="sm"
                color="secondary"
                startContent={<RefreshCw size={14} />}
                onPress={() => onSetState({ kind: "restart", item })}
                isDisabled={remote === null}
              >
                Reiniciar
              </Button>
              <Button
                size="sm"
                color="default"
                variant="flat"
                startContent={<Terminal size={14} />}
                onPress={() => onSetState({ kind: "exec", item })}
                isDisabled={remote === null}
              >
                Ejecutar comando
              </Button>
              {remote === null && (
                <span className="text-xs text-warning-700 ml-2">
                  Acciones deshabilitadas — no hay estado remoto.
                </span>
              )}
            </section>

            {/* Tabs internas — state local, NO en URL (decisión del user). */}
            <nav
              role="tablist"
              aria-label="Detalle prod"
              className="flex gap-1 border-b border-divider"
            >
              {INTERNAL_TABS.map((t) => {
                const active = t.key === tab;
                return (
                  <button
                    key={t.key}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => setTab(t.key)}
                    className={
                      "px-3 py-1.5 text-xs font-semibold border-b-2 -mb-px transition-colors " +
                      (active
                        ? "border-primary text-primary"
                        : "border-transparent text-default-500 hover:text-default-700")
                    }
                  >
                    {t.label}
                  </button>
                );
              })}
            </nav>
            <section
              role="tabpanel"
              aria-label={INTERNAL_TABS.find((t) => t.key === tab)?.label}
              className="min-h-[220px]"
            >
              {tab === "live" && (
                <MigrationsLiveTab
                  item={item}
                  onMigrate={(it) => onSetState({ kind: "migrate", item: it })}
                />
              )}
              {tab === "history" && <MigrationsHistoryTab item={item} />}
              {tab === "orders" && <LocalOrdersTab item={item} />}
            </section>
          </ModalBody>
        </ModalContent>
      </Modal>

      {state.kind === "migrate" && (
        <MigrateConfirmModal
          item={item}
          onClose={() => onSetState({ kind: "menu", item })}
          onQueued={(id) => handleQueued("migrate", id)}
        />
      )}
      {state.kind === "restart" && (
        <RestartConfirmModal
          item={item}
          onClose={() => onSetState({ kind: "menu", item })}
          onQueued={(id) => handleQueued("restart", id)}
        />
      )}
      {state.kind === "exec" && (
        <ExecCommandModal
          item={item}
          onClose={() => onSetState({ kind: "menu", item })}
          onQueued={(id) => handleQueued("exec", id)}
        />
      )}

      {progress && (
        <BeDeployProgressModal
          serviceSlug={progress.serviceSlug}
          remoteDeployId={progress.remoteDeployId}
          onClose={() => {
            setProgress(null);
            // El progress cerró — el status prod puede haber cambiado
            // (aunque la mutation ya invalidó al queue-ar). Doble-check
            // por si el deploy avanzó mientras la modal estaba abierta.
            qc.invalidateQueries({ queryKey: ["getProdStatus"] });
          }}
        />
      )}
    </>
  );
}

function SummaryCard({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-md border border-default-200 bg-default-50 p-2.5 space-y-1">
      <p className="text-[10px] uppercase tracking-wide text-default-500 font-semibold">
        {label}
      </p>
      <div className="text-sm">{children}</div>
    </div>
  );
}
