import { Chip } from "@heroui/chip";

interface Props {
  /** `{app: [nombres de migraciones]}` — el shape que devuelve tanto
   *  `MigrationsLiveResponse.projects[].pending` como cada `MigrationSnapshot.pending`
   *  del historial (detect). */
  pending: Record<string, string[]>;
  /** Compact mode: chip por app en vez de lista completa. Para modales
   *  donde el user ya tomó la decisión. */
  compact?: boolean;
}

/** Lista de migraciones pendientes agrupadas por app. Componente
 *  compartido entre `MigrationsLiveTab` (drawer) y `MigrateConfirmModal`
 *  (F4). Empty state cuando no hay nada — el caller decide si mostrarlo. */
export function MigrationsPendingList({ pending, compact = false }: Props) {
  const entries = Object.entries(pending).filter(([, m]) => m.length > 0);

  if (entries.length === 0) {
    return (
      <p className="text-sm text-default-500 italic">
        Sin migraciones pendientes.
      </p>
    );
  }

  if (compact) {
    return (
      <div className="flex flex-wrap gap-1">
        {entries.map(([app, migs]) => (
          <Chip
            key={app}
            size="sm"
            variant="flat"
            color="warning"
            className="text-[11px]"
            title={migs.join(", ")}
          >
            {app} · {migs.length}
          </Chip>
        ))}
      </div>
    );
  }

  const total = entries.reduce((n, [, m]) => n + m.length, 0);

  return (
    <div className="space-y-2">
      <p className="text-xs text-default-600">
        <strong>{total}</strong> migraci{total === 1 ? "ón" : "ones"} pendiente
        {total === 1 ? "" : "s"} en <strong>{entries.length}</strong> app
        {entries.length === 1 ? "" : "s"}
      </p>
      <ul className="space-y-1 text-sm">
        {entries.map(([app, migs]) => (
          <li key={app} className="flex items-baseline gap-2">
            <span className="text-default-700 font-semibold text-xs uppercase">
              {app}
            </span>
            <ul className="flex-1 min-w-0 space-y-0.5">
              {migs.map((m) => (
                <li
                  key={m}
                  className="font-mono text-xs text-default-600 truncate"
                >
                  · {m}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
