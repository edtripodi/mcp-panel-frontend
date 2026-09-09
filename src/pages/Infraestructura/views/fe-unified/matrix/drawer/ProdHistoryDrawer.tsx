import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { useEffect, useState } from "react";
import type { Promotion } from "../../../../../../api/types";
import { AppTooltip } from "../../../../../../components/ChartTooltipCard";
import { TableColumnsMenu } from "../../../../../../components/TableColumnsMenu";
import {
  getStoredVisibility,
  setStoredVisibility,
  type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../../../../lib/tableColumns";
import { ConfirmationChip } from "../../../../../Deployments/components/ProdFpTable";
import { formatDateTime } from "../../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../../Sandbox/utils/formatRelative";
import { RowStatusBadges } from "../../../../components/RowStatusBadge";

type ColKey = "tag" | "status" | "dev" | "when" | "webhook" | "actions";

const COLUMNS: ReadonlyArray<TableColumnSpec<ColKey>> = [
  { key: "tag", label: "Tag", alwaysVisible: true },
  { key: "status", label: "Status" },
  { key: "dev", label: "Dev" },
  { key: "when", label: "Cuándo" },
  { key: "webhook", label: "Webhook" },
  { key: "actions", label: "Acción", alwaysVisible: true },
];

// TABLE_ID nuevo (no reusa `infra-fe-prod-history`) para no arrastrar
// preferencias del panel viejo — quien tenía columnas ocultas en el modal
// legacy arranca con default en el drawer.
const TABLE_ID = "infra-fe-prod-history-drawer";

interface Props {
  history: readonly Promotion[];
  currentTag: string | null;
  canRollback: boolean;
  onRollback: (targetTag: string) => void;
}

/** Contenido del drawer `history` — extraído de `ProdFeDetailPanel`
 *  (`HistorySection` original) con el TABLE_ID nuevo. Sirve como body de
 *  `InfraDetailDrawer` cuando `filters.drawer === "history"`. */
export function ProdHistoryDrawer({
  history,
  currentTag,
  canRollback,
  onRollback,
}: Props) {
  const [cols, setCols] = useColumnVisibility(TABLE_ID, COLUMNS);

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-default-700 uppercase tracking-wide">
          Historial de promociones ({history.length})
        </h3>
        <TableColumnsMenu columns={COLUMNS} value={cols} onChange={setCols} />
      </div>
      {history.length === 0 ? (
        <p className="text-xs text-default-500">Sin promociones registradas.</p>
      ) : (
        <div className="border border-default-200 rounded-md">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-default-700 uppercase tracking-wide">
                {cols.tag && <ThSticky>Tag</ThSticky>}
                {cols.status && <ThSticky>Status</ThSticky>}
                {cols.dev && <ThSticky>Dev</ThSticky>}
                {cols.when && <ThSticky>Cuándo</ThSticky>}
                {cols.webhook && <ThSticky>Webhook</ThSticky>}
                {cols.actions && <ThSticky align="right">Acción</ThSticky>}
              </tr>
            </thead>
            <tbody>
              {history.map((p) => {
                const isCurrent = p.tag === currentTag;
                const color: "success" | "danger" | "primary" | "default" =
                  p.status === "success"
                    ? "success"
                    : p.status === "failed" || p.status === "request_failed"
                      ? "danger"
                      : p.status === "requested"
                        ? "primary"
                        : "default";
                return (
                  <tr
                    key={p.id}
                    className={[
                      "relative border-t border-default-200",
                      isCurrent
                        ? "bg-success-50/60"
                        : "hover:bg-default-50",
                    ].join(" ")}
                  >
                    {cols.tag && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <RowStatusBadges
                          badges={
                            isCurrent
                              ? [
                                  {
                                    icon: "prod",
                                    title: "Corre en Producción (tag actual)",
                                  },
                                ]
                              : []
                          }
                        />
                        <code className="font-mono text-default-700">
                          {p.tag}
                        </code>
                      </td>
                    )}
                    {cols.status && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <Chip size="sm" color={color} variant="flat">
                          {p.status}
                        </Chip>
                      </td>
                    )}
                    {cols.dev && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <span className="text-default-700">
                          {p.requested_by.name}
                        </span>
                      </td>
                    )}
                    {cols.when && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <TimestampWithTooltip iso={p.created_at} />
                      </td>
                    )}
                    {cols.webhook && (
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <ConfirmationChip lastEventId={p.last_event_id} />
                      </td>
                    )}
                    {cols.actions && (
                      <td className="px-3 py-2 align-middle text-right whitespace-nowrap">
                        {isCurrent ? (
                          <span className="text-default-400">—</span>
                        ) : (
                          <AppTooltip
                            variant="dense"
                            title={`Volver a ${p.tag}`}
                            footer={
                              canRollback
                                ? "Vuelve a apuntar el tag corriendo a esta version"
                                : "Requiere capability promote_prod (y remote alcanzable)"
                            }
                          >
                            <span className="inline-flex">
                              <Button
                                size="sm"
                                variant="light"
                                color="success"
                                isDisabled={!canRollback}
                                onPress={() => onRollback(p.tag)}
                              >
                                volver a {p.tag}
                              </Button>
                            </span>
                          </AppTooltip>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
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
        "sticky top-0 z-10 bg-default-100 px-3 py-2 font-semibold whitespace-nowrap",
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
    <AppTooltip variant="action" title={formatDateTime(iso)} placement="top">
      <span className="text-default-700 cursor-help">{formatRelative(iso)}</span>
    </AppTooltip>
  );
}

function useColumnVisibility<K extends string>(
  tableId: string,
  columns: ReadonlyArray<TableColumnSpec<K>>,
) {
  const [visibility, setVisibility] = useState<TableColumnVisibility<K>>(() =>
    getStoredVisibility(tableId, columns),
  );
  useEffect(() => {
    setVisibility(getStoredVisibility(tableId, columns));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableId]);
  const handleChange = (next: TableColumnVisibility<K>) => {
    setVisibility(next);
    setStoredVisibility(tableId, next);
  };
  return [visibility, handleChange] as const;
}
