import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  BeProdStatusItem,
  MigrationSnapshot,
} from "../../../../../../api/types";
import { ApiErrorMessage } from "../../../../../../components/ApiErrorMessage";
import {
  MIGRATIONS_HISTORY_PAGE_SIZE,
  useServiceMigrationsHistory,
} from "../hooks/useServiceMigrationsHistory";

interface Props {
  item: BeProdStatusItem;
}

/** Tab "history" del `BackendOpsModal`. Timeline paginado de fotos
 *  detect/apply. El par se cruza por `deploy_id` — para renderizar "qué
 *  migró el deploy N" hay que ir al `detect` del mismo id (que trae los
 *  nombres concretos en `pending`).
 *
 *  `deploy_id: null` = lectura suelta de `/migrations` que cambió el
 *  estado, no un deploy. Se renderiza igual pero sin badge de deploy id. */
export function MigrationsHistoryTab({ item }: Props) {
  const [page, setPage] = useState(0);
  const query = useServiceMigrationsHistory(item.service_slug, page, true);

  const snapshots = query.data?.snapshots ?? [];

  // Cruce detect/apply por deploy_id: cuando renderizamos un `apply`,
  // buscamos su `detect` par para mostrar QUÉ migraciones aplicó (los
  // nombres viven en el `pending` del detect, el apply sólo trae apps).
  const detectByDeployId = useMemo(() => {
    const m = new Map<number, MigrationSnapshot>();
    for (const s of snapshots) {
      if (s.phase === "detect" && s.deploy_id != null) {
        m.set(s.deploy_id, s);
      }
    }
    return m;
  }, [snapshots]);

  const nothing = query.isSuccess && snapshots.length === 0 && page === 0;

  return (
    <div className="space-y-3">
      {query.error && <ApiErrorMessage error={query.error} />}
      {query.isLoading && (
        <div className="p-4">
          <Spinner size="sm" label="Cargando historial…" />
        </div>
      )}
      {nothing && (
        <p className="text-sm text-default-500 italic">
          Sin historial de migraciones registrado para{" "}
          <code>{item.service_slug}</code>.
        </p>
      )}
      {snapshots.length > 0 && (
        <ul className="space-y-2">
          {snapshots.map((s) => (
            <HistoryRow
              key={s.id}
              snapshot={s}
              detectPair={
                s.phase === "apply" && s.deploy_id != null
                  ? detectByDeployId.get(s.deploy_id) ?? null
                  : null
              }
            />
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2 justify-end pt-1 border-t border-divider">
        <span className="text-xs text-default-500 mr-auto">
          Página {page + 1}
        </span>
        <Button
          size="sm"
          variant="flat"
          isIconOnly
          isDisabled={page === 0 || query.isFetching}
          onPress={() => setPage((p) => Math.max(0, p - 1))}
          aria-label="Página anterior"
        >
          <ChevronLeft size={14} />
        </Button>
        <Button
          size="sm"
          variant="flat"
          isIconOnly
          isDisabled={
            snapshots.length < MIGRATIONS_HISTORY_PAGE_SIZE || query.isFetching
          }
          onPress={() => setPage((p) => p + 1)}
          aria-label="Página siguiente"
        >
          <ChevronRight size={14} />
        </Button>
      </div>
    </div>
  );
}

interface RowProps {
  snapshot: MigrationSnapshot;
  detectPair: MigrationSnapshot | null;
}

function HistoryRow({ snapshot, detectPair }: RowProps) {
  return (
    <li
      className={[
        "rounded-md border p-2.5 space-y-1.5",
        snapshot.ok
          ? "border-default-200 bg-content1"
          : "border-danger-200 bg-danger-50",
      ].join(" ")}
    >
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <Chip
          size="sm"
          variant="flat"
          color={snapshot.phase === "apply" ? "primary" : "default"}
          className="text-[10px] h-5"
        >
          {snapshot.phase}
        </Chip>
        {snapshot.deploy_id != null && (
          <span className="text-default-500">
            deploy #{snapshot.deploy_id}
          </span>
        )}
        {snapshot.version && (
          <code className="font-mono text-[11px] text-default-700">
            {snapshot.version}
          </code>
        )}
        <span className="text-default-500">
          {formatDate(snapshot.created_at)}
        </span>
        {snapshot.ok ? (
          <CheckCircle2 size={12} className="text-success-600 ml-auto" />
        ) : (
          <AlertTriangle size={12} className="text-danger-600 ml-auto" />
        )}
      </div>
      {snapshot.error && (
        <p className="text-xs font-mono text-danger-700 opacity-80">
          {snapshot.error}
        </p>
      )}
      {snapshot.phase === "apply" && snapshot.applied_now.length > 0 && (
        <div className="text-xs">
          <span className="text-default-500">apps aplicadas: </span>
          <span className="font-mono">{snapshot.applied_now.join(", ")}</span>
        </div>
      )}
      {snapshot.phase === "apply" && detectPair && (
        <details className="text-xs">
          <summary className="cursor-pointer select-none text-default-500">
            migraciones concretas (del par detect #{detectPair.id})
          </summary>
          <ul className="mt-1 pl-3 border-l border-default-200 space-y-0.5 font-mono">
            {Object.entries(detectPair.pending).flatMap(([app, migs]) =>
              migs.map((m) => (
                <li key={`${app}:${m}`}>
                  <span className="text-default-500">{app}·</span>
                  {m}
                </li>
              )),
            )}
          </ul>
        </details>
      )}
      {snapshot.phase === "detect" && snapshot.dirty_apps.length > 0 && (
        <div className="text-xs">
          <span className="text-default-500">apps con drift: </span>
          <span className="font-mono">{snapshot.dirty_apps.join(", ")}</span>
        </div>
      )}
    </li>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
