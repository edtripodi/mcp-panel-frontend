import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { useState } from "react";
import type { BeProdStatusItem } from "../../../../../../api/types";
import { ApiErrorMessage } from "../../../../../../components/ApiErrorMessage";
import { useServiceMigrations } from "../hooks/useServiceMigrations";
import { MigrationsPendingList } from "./MigrationsPendingList";

interface Props {
  item: BeProdStatusItem;
  onMigrate: (item: BeProdStatusItem) => void;
}

/** Tab "live" del `BackendOpsModal`. Muestra drift EN VIVO del backend
 *  seleccionado — endpoint CARO (~4s), no auto-fetch al montar. El user
 *  opta explícitamente con "Cargar drift en vivo". */
export function MigrationsLiveTab({ item, onMigrate }: Props) {
  const [enabled, setEnabled] = useState(false);
  const { query, refetchFresh } = useServiceMigrations(
    item.service_slug,
    enabled,
  );

  const project = query.data?.projects[0] ?? null;
  const remote = item.remote;

  // Header con auto_migrate + mode + timestamp del último check (viene
  // del bloque `.remote` del /prod-status, no del /migrations).
  const header = (
    <div className="flex flex-wrap items-center gap-2 text-xs text-default-600">
      <span>
        <strong>auto_migrate:</strong>{" "}
        {remote?.auto_migrate ? (
          <Chip
            size="sm"
            variant="flat"
            color="primary"
            className="text-[10px] h-5"
          >
            on · {remote.migrate_mode}
          </Chip>
        ) : (
          <Chip size="sm" variant="flat" color="default" className="text-[10px] h-5">
            off
          </Chip>
        )}
      </span>
      {remote?.last_migration?.at && (
        <span>
          último apply: <code className="font-mono">{formatDateShort(remote.last_migration.at)}</code>
        </span>
      )}
    </div>
  );

  if (!enabled) {
    return (
      <div className="space-y-3">
        {header}
        <div className="rounded-md border border-default-200 bg-default-50 p-4 text-center space-y-2">
          <p className="text-sm text-default-600">
            Sin lectura reciente de drift en vivo.
          </p>
          <Button
            size="sm"
            variant="flat"
            color="primary"
            startContent={<RefreshCw size={14} />}
            onPress={() => setEnabled(true)}
          >
            Cargar drift en vivo (~4s, hasta 15s)
          </Button>
        </div>
      </div>
    );
  }

  if (query.isLoading || query.isFetching) {
    return (
      <div className="space-y-3">
        {header}
        <div className="rounded-md border border-default-200 bg-default-50 p-4 text-center">
          <Spinner size="sm" label="Consultando drift… (puede tardar hasta 15s)" />
        </div>
      </div>
    );
  }

  if (query.error) {
    return (
      <div className="space-y-3">
        {header}
        <ApiErrorMessage error={query.error} />
        <Button
          size="sm"
          variant="flat"
          startContent={<RefreshCw size={14} />}
          onPress={refetchFresh}
        >
          Reintentar (ignora cache)
        </Button>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="space-y-3">
        {header}
        <p className="text-sm text-default-500 italic">
          El endpoint devolvió sin proyectos.
        </p>
      </div>
    );
  }

  // ok=false = la sonda no pudo dar veredicto (no "hay drift"). Pintar
  // como error del proyecto, distinto de "sí hay pendientes".
  if (!project.ok) {
    return (
      <div className="space-y-3">
        {header}
        <div className="rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-800">
          <p className="font-semibold flex items-center gap-1">
            <AlertTriangle size={14} /> La sonda no pudo dar veredicto.
          </p>
          {project.error && (
            <p className="mt-1 text-xs font-mono opacity-80">{project.error}</p>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="flat"
            startContent={<RefreshCw size={14} />}
            onPress={refetchFresh}
          >
            Reintentar (ignora cache)
          </Button>
        </div>
      </div>
    );
  }

  const conflictEntries = Object.entries(project.conflicts).filter(
    ([, files]) => files.length > 0,
  );
  const hasPending = project.dirty_apps.length > 0;

  return (
    <div className="space-y-4">
      {header}
      {project.cached && (
        <Chip size="sm" variant="flat" color="default" className="text-[10px]">
          respuesta desde cache (60s)
        </Chip>
      )}

      {conflictEntries.length > 0 && (
        <div className="rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-800 space-y-1">
          <p className="font-semibold flex items-center gap-1">
            <AlertTriangle size={14} /> Conflicto de migraciones — requiere merge en el repo.
          </p>
          <ul className="text-xs font-mono space-y-0.5">
            {conflictEntries.map(([app, files]) => (
              <li key={app}>
                <strong>{app}:</strong> {files.join(", ")}
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasPending ? (
        <div className="space-y-3">
          <MigrationsPendingList pending={project.pending} />
          <div className="flex gap-2 pt-1">
            <Button
              size="sm"
              color="primary"
              onPress={() => onMigrate(item)}
              isDisabled={item.remote === null}
            >
              Migrar ahora
            </Button>
            <Button
              size="sm"
              variant="flat"
              startContent={<RefreshCw size={14} />}
              onPress={refetchFresh}
            >
              Refrescar (ignora cache)
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-md border border-success-200 bg-success-50 p-3 text-sm text-success-800 flex items-center gap-2">
          <CheckCircle2 size={14} /> Sin drift para v{project.version}.
        </div>
      )}

      {project.unknown_apps.length > 0 && (
        <div className="rounded-md border border-warning-200 bg-warning-50 p-2 text-xs text-warning-800">
          <strong>MIGRATE_APPS con typos:</strong>{" "}
          {project.unknown_apps.join(", ")}
        </div>
      )}

      {Object.keys(project.out_of_scope_pending).length > 0 && (
        <details className="text-xs text-default-500">
          <summary className="cursor-pointer select-none">
            Fuera de scope ({countOutOfScope(project.out_of_scope_pending)} migraciones) — no requiere acción
          </summary>
          <div className="mt-2 pl-3 border-l border-default-200">
            <MigrationsPendingList
              pending={project.out_of_scope_pending}
              compact
            />
          </div>
        </details>
      )}
    </div>
  );
}

function countOutOfScope(x: Record<string, string[]>): number {
  return Object.values(x).reduce((n, v) => n + v.length, 0);
}

function formatDateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
