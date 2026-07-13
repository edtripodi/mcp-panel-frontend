import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "@heroui/table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Monitor, ShieldCheck, Smartphone, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuthApi } from "../../../../auth/useAuthApi";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { TableColumnsMenu } from "../../../../components/TableColumnsMenu";
import {
  getStoredVisibility,
  setStoredVisibility,
  type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../../lib/tableColumns";

interface SessionRow {
  id: number;
  issued_at?: string;
  last_used_at?: string;
  expires_at?: string;
  is_revoked?: boolean;
  is_current_session?: boolean;
  is_current_fsid?: boolean;
  valid_now?: boolean;
  fs?: {
    fsid?: string;
    session_assurance?: string;
    security_level?: number;
    hard_expires_at?: string;
  };
  security?: {
    session_label?: string;
    session_source?: string;
    effective_level?: number;
  };
  device?: {
    id?: number;
    plataforma?: string;
    friendly_name?: string;
    estado?: string;
    ultimo_uso?: string;
  };
}

interface SesionesResponse {
  count?: number;
  current_fsid?: string;
  current_dsid?: number;
  sessions?: SessionRow[];
}

const SESSIONS_QK = ["auth", "getListarSesionesDelUsuario"] as const;

type ColumnKey =
  | "device"
  | "platform"
  | "level"
  | "issued"
  | "lastUsed"
  | "expires"
  | "actions";

const COLUMNS: ReadonlyArray<TableColumnSpec<ColumnKey>> = [
  { key: "device", label: "Dispositivo", alwaysVisible: true },
  { key: "platform", label: "Plataforma" },
  { key: "level", label: "Nivel" },
  { key: "issued", label: "Emitida" },
  { key: "lastUsed", label: "Último uso", defaultVisible: true },
  { key: "expires", label: "Expira" },
  { key: "actions", label: "Acciones", alwaysVisible: true },
];

const TABLE_ID = "profile-sessions";

const TABLE_CLASS_NAMES = {
  th:
    "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
    "font-semibold uppercase text-xs tracking-wide " +
    "first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

export function SessionsCard() {
  const authApi = useAuthApi();
  const qc = useQueryClient();

  const [visibility, setVisibility] = useState<TableColumnVisibility<ColumnKey>>(
    () => getStoredVisibility(TABLE_ID, COLUMNS),
  );
  useEffect(() => {
    setVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);
  const handleVisibility = (next: TableColumnVisibility<ColumnKey>) => {
    setVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  const sesionesQ = useQuery({
    queryKey: SESSIONS_QK,
    queryFn: () => authApi.getListarSesionesDelUsuario() as Promise<SesionesResponse>,
    staleTime: 30_000,
  });

  const revokeM = useMutation({
    mutationFn: (id: number) => authApi.postRevocarDispositivoSesion(String(id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: SESSIONS_QK }),
  });

  const revokeAllOthers = async (others: SessionRow[]) => {
    for (const s of others) {
      await revokeM.mutateAsync(s.id);
    }
  };

  const data = sesionesQ.data;
  const sessions = (data?.sessions ?? []).filter(Boolean);
  const currentDsid = data?.current_dsid;
  const currentFsid = data?.current_fsid;

  const others = sessions.filter(
    (s) => !s.is_current_session && !s.is_current_fsid && !s.is_revoked,
  );

  const visibleColumns = COLUMNS.filter((c) => visibility[c.key] !== false);

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-2">
        <div className="flex items-center justify-between w-full gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-default-500" />
            <h2 className="text-base font-semibold text-foreground">
              Sesiones activas
            </h2>
            {typeof data?.count === "number" && (
              <Chip size="sm" variant="flat">
                {data.count}
              </Chip>
            )}
          </div>
          <div className="flex items-center gap-2">
            <TableColumnsMenu
              columns={COLUMNS}
              value={visibility}
              onChange={handleVisibility}
            />
            <AppTooltip
              variant="action"
              title={
                others.length === 0
                  ? "No hay otras sesiones para cerrar."
                  : `Cierra ${others.length} sesión${others.length === 1 ? "" : "es"}.`
              }
            >
              <span>
                <Button
                  size="sm"
                  variant="flat"
                  color="danger"
                  startContent={<LogOut size={14} />}
                  isDisabled={others.length === 0 || revokeM.isPending}
                  onPress={() => revokeAllOthers(others)}
                >
                  Cerrar otras
                </Button>
              </span>
            </AppTooltip>
          </div>
        </div>
        <p className="text-xs text-default-500">
          Dispositivos y sesiones que tienen tu cuenta abierta. Revocá los que
          no reconozcas.
        </p>
      </CardHeader>
      <CardBody className="gap-3">
        {sesionesQ.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-sm">Cargando sesiones…</span>
          </div>
        )}
        {sesionesQ.error && <ApiErrorMessage error={sesionesQ.error} />}
        {revokeM.error && <ApiErrorMessage error={revokeM.error} />}

        {data && sessions.length === 0 && (
          <p className="text-sm text-default-500">
            No hay sesiones activas.
          </p>
        )}

        {data && sessions.length > 0 && (
          <div className="overflow-x-auto">
            <Table
              aria-label="Sesiones activas"
              removeWrapper
              classNames={TABLE_CLASS_NAMES}
            >
              <TableHeader columns={visibleColumns}>
                {(col) => (
                  <TableColumn
                    key={col.key}
                    aria-label={col.key === "actions" ? "Acciones" : undefined}
                  >
                    {col.key === "actions" ? "" : col.label}
                  </TableColumn>
                )}
              </TableHeader>
              <TableBody items={sessions}>
                {(s) => (
                  <TableRow key={s.id}>
                    {(columnKey) => (
                      <TableCell>
                        {renderCell(
                          s,
                          columnKey as ColumnKey,
                          currentDsid,
                          currentFsid,
                          revokeM.isPending,
                          () => revokeM.mutate(s.id),
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function renderCell(
  s: SessionRow,
  key: ColumnKey,
  currentDsid: number | undefined,
  currentFsid: string | undefined,
  revokePending: boolean,
  onRevoke: () => void,
): React.ReactNode {
  const isCurrent =
    s.is_current_session ||
    s.is_current_fsid ||
    (currentDsid && s.device?.id === currentDsid) ||
    (currentFsid && s.fs?.fsid === currentFsid);

  switch (key) {
    case "device":
      return (
        <div className="flex items-start gap-2 min-w-0">
          <span className="text-default-500 mt-0.5">
            {devIcon(s.device?.plataforma)}
          </span>
          <div className="min-w-0">
            <p className="text-sm text-foreground truncate">
              {s.device?.friendly_name ?? `Sesión #${s.id}`}
            </p>
            <div className="flex items-center gap-1 mt-0.5">
              {isCurrent && (
                <Chip size="sm" color="primary" variant="flat">
                  actual
                </Chip>
              )}
              {s.is_revoked && (
                <Chip size="sm" color="danger" variant="flat">
                  revocada
                </Chip>
              )}
              {s.valid_now === false && !s.is_revoked && (
                <Chip size="sm" color="warning" variant="flat">
                  expirada
                </Chip>
              )}
            </div>
          </div>
        </div>
      );
    case "platform":
      return (
        <span className="text-sm text-default-600">
          {s.device?.plataforma ?? "—"}
        </span>
      );
    case "level":
      return (
        <div className="flex flex-col gap-0.5">
          <span className="text-sm text-foreground">
            {s.security?.session_label ?? "—"}
          </span>
          {s.security?.effective_level !== undefined && (
            <span className="text-[11px] text-default-400">
              eff. {s.security.effective_level}
            </span>
          )}
        </div>
      );
    case "issued":
      return (
        <span className="text-sm text-default-600">
          {formatDT(s.issued_at)}
        </span>
      );
    case "lastUsed":
      return (
        <span className="text-sm text-default-600">
          {formatDT(s.last_used_at ?? s.device?.ultimo_uso)}
        </span>
      );
    case "expires":
      return (
        <span className="text-sm text-default-600">
          {formatDT(s.expires_at ?? s.fs?.hard_expires_at)}
        </span>
      );
    case "actions":
      if (isCurrent) {
        return (
          <span className="text-xs text-default-400">— tu sesión —</span>
        );
      }
      if (s.is_revoked) return null;
      return (
        <Button
          size="sm"
          variant="light"
          color="danger"
          isLoading={revokePending}
          startContent={<Trash2 size={14} />}
          onPress={onRevoke}
        >
          Revocar
        </Button>
      );
  }
}

function devIcon(plataforma: string | undefined) {
  const p = (plataforma ?? "").toLowerCase();
  if (p.includes("android") || p.includes("ios") || p.includes("mobile")) {
    return <Smartphone size={16} />;
  }
  return <Monitor size={16} />;
}

function formatDT(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Argentina/Buenos_Aires",
  });
}
