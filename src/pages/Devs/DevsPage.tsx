import React, { useEffect, useState } from "react";
import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Input, Textarea } from "@heroui/input";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { Switch } from "@heroui/switch";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Power, PowerOff, Server, UserPlus } from "lucide-react";
import { mcp } from "../../api/managementClient";
import { HostAccount, LocalDev } from "../../api/types";
import { AppTooltip } from "../../components/ChartTooltipCard";
import { SSOUsersPicker } from "../../components/SSOUsersPicker";
import { TableColumnsMenu } from "../../components/TableColumnsMenu";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../lib/tableColumns";
import { DevDetailModal } from "./components/DevDetailModal";

type DevsColumnKey =
  | "name"
  | "email"
  | "provider"
  | "status"
  | "host"
  | "action";

const DEVS_COLUMNS: ReadonlyArray<TableColumnSpec<DevsColumnKey>> = [
  { key: "name", label: "Nombre", alwaysVisible: true },
  { key: "email", label: "Email", alwaysVisible: true },
  { key: "provider", label: "Provider" },
  { key: "status", label: "Estado" },
  { key: "host", label: "Host (.19)" },
  { key: "action", label: "Acción", alwaysVisible: true },
];

const DEVS_TABLE_ID = "devs-table";

const DEFAULT_HOST = "sbx19";

function suggestDevName(email: string, name: string): string {
  const local = (email || "").split("@")[0] || name || "";
  let s = local.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  if (!/^[a-z]/.test(s)) s = "d" + s;
  return s || "dev";
}

const DEV_NAME_RE = /^[a-z][a-z0-9_-]*$/;

function hostChip(ha: HostAccount | null | undefined): {
  label: string; color: "default" | "success" | "warning" | "danger";
} {
  if (!ha) return { label: "sin cuenta", color: "default" };
  const map: Record<HostAccount["applied_state"],
    { label: string; color: "default" | "success" | "warning" | "danger" }> = {
    absent: { label: "pendiente", color: "warning" },
    active: { label: "activo", color: "success" },
    active_nokey: { label: "activo · sin key", color: "warning" },
    blocked: { label: "bloqueado", color: "default" },
    error: { label: "error", color: "danger" },
  };
  const base = map[ha.applied_state] ?? { label: ha.applied_state, color: "default" as const };
  const converging =
    (ha.desired_state === "active" && !["active", "active_nokey"].includes(ha.applied_state)) ||
    (ha.desired_state === "blocked" && ha.applied_state !== "blocked");
  return converging
    ? { label: `${base.label} → ${ha.desired_state}`, color: "warning" }
    : base;
}

interface PageState {
  showDisabled: boolean;
  showServiceAccounts: boolean;
  isAddOpen: boolean;
  selectedDev: LocalDev | null;
}

function isServiceAccount(d: LocalDev): boolean {
  return d.auth_provider === "legacy" && d.email?.endsWith?.("@service.local") === true;
}

const TABLE_CLASS_NAMES = {
  th: "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
      "font-semibold uppercase text-xs tracking-wide " +
      "first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3",
  tr: "border-b border-default-200 last:border-b-0 cursor-pointer " +
      "hover:bg-default-50",
};

export function DevsPage() {
  const [state, setState] = useState<PageState>({
    showDisabled: false,
    showServiceAccounts: false,
    isAddOpen: false,
    selectedDev: null,
  });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));
  const { has } = useWorkspace();
  const canManageDevs = has("manage_devs");

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex items-center justify-between flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Devs</h1>
          <p className="text-sm text-default-500 mt-1">
            Allowlist de devs del MCP. Hacé click en una fila para ver el
            detalle (capabilities, memberships, grants, workload).
          </p>
        </div>
        {canManageDevs && (
          <Button
            size="sm"
            color="primary"
            variant="flat"
            startContent={<Plus size={16} />}
            onPress={() => setKey("isAddOpen", true)}
          >
            Agregar dev
          </Button>
        )}
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <LocalDevsTable
            showDisabled={state.showDisabled}
            setShowDisabled={(v) => setKey("showDisabled", v)}
            showServiceAccounts={state.showServiceAccounts}
            setShowServiceAccounts={(v) => setKey("showServiceAccounts", v)}
            onRowClick={(d) => setKey("selectedDev", d)}
          />
        </CardBody>
      </Card>

      <AgregarDevModal
        isOpen={state.isAddOpen}
        onClose={() => setKey("isAddOpen", false)}
      />

      <DevDetailModal
        dev={state.selectedDev}
        onClose={() => setKey("selectedDev", null)}
      />
    </div>
  );
}

// ---- Tabla de devs locales -------------------------------------------

function LocalDevsTable({
  showDisabled, setShowDisabled, showServiceAccounts, setShowServiceAccounts,
  onRowClick,
}: {
  showDisabled: boolean;
  setShowDisabled: (v: boolean) => void;
  showServiceAccounts: boolean;
  setShowServiceAccounts: (v: boolean) => void;
  onRowClick: (dev: LocalDev) => void;
}) {
  const qc = useQueryClient();
  const [hostDev, setHostDev] = useState<LocalDev | null>(null);
  const { has } = useWorkspace();
  const canManageDevs = has("manage_devs");

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<DevsColumnKey>
  >(() => getStoredVisibility(DEVS_TABLE_ID, DEVS_COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(DEVS_TABLE_ID, DEVS_COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<DevsColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(DEVS_TABLE_ID, next);
  };

  const params = showDisabled ? {} : { enabled: "true" };
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarDevsLocales", showDisabled],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs", { params })
    ).data,
    staleTime: 5 * 60 * 1000,
  });

  const togglePatch = useMutation({
    mutationFn: async (args: { devId: number; enabled: boolean }) => (
      await mcp.patch<LocalDev>(`/api/management/devs/${args.devId}`,
        { is_enabled: args.enabled })
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarDevsLocales"] });
      qc.invalidateQueries({ queryKey: ["getListarSSOUsersForAdd"] });
    },
  });

  const all: LocalDev[] = (data ?? []).filter(Boolean);
  const serviceAccounts = all.filter(isServiceAccount);
  const visible = showServiceAccounts
    ? all
    : all.filter((d) => !isServiceAccount(d));

  const visibleColumns = DEVS_COLUMNS.filter((c) => columnVisibility[c.key] !== false);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <Switch
            size="sm"
            isSelected={showDisabled}
            onValueChange={setShowDisabled}
          >
            <span className="text-xs">Mostrar deshabilitados</span>
          </Switch>
          {serviceAccounts.length > 0 && (
            <AppTooltip variant="action" title="Service accounts: cuentas técnicas que usan los backends Django para correr `mcp_sync`. Por default ocultas porque no son humanos.">
              <div>
                <Switch
                  size="sm"
                  isSelected={showServiceAccounts}
                  onValueChange={setShowServiceAccounts}
                >
                  <span className="text-xs">Mostrar service accounts</span>
                </Switch>
              </div>
            </AppTooltip>
          )}
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <p className="text-xs text-default-500">
            {visible.length} dev{visible.length === 1 ? "" : "s"}
            {serviceAccounts.length > 0 && !showServiceAccounts && (
              <> · {serviceAccounts.length} service account{serviceAccounts.length === 1 ? "" : "s"} ocultos</>
            )}
          </p>
          <TableColumnsMenu
            columns={DEVS_COLUMNS}
            value={columnVisibility}
            onChange={handleColumnVisibilityChange}
          />
        </div>
      </div>

      {isLoading ? (
        <Spinner size="sm" label="Cargando devs…" />
      ) : error ? (
        <Chip size="sm" color="danger" variant="flat">
          Error: {String(error)}
        </Chip>
      ) : visible.length === 0 ? (
        <p className="text-default-500 mt-2">No hay devs en este filtro.</p>
      ) : (
        <Table
          aria-label="Devs locales"
          removeWrapper
          classNames={TABLE_CLASS_NAMES}
          selectionMode="single"
          onRowAction={(key) => {
            const d = visible.find((x) => x.id === Number(key));
            if (d) onRowClick(d);
          }}
        >
          <TableHeader columns={visibleColumns}>
            {(col) => <TableColumn key={col.key}>{col.label}</TableColumn>}
          </TableHeader>
          <TableBody items={visible}>
            {(d) => (
              <TableRow key={d.id}>
                {(columnKey) => (
                  <TableCell
                    className={
                      (columnKey as DevsColumnKey) === "email"
                        ? "text-default-600"
                        : ""
                    }
                  >
                    {renderDevsCellContent(
                      d,
                      columnKey as DevsColumnKey,
                      canManageDevs,
                      setHostDev,
                      togglePatch.isPending &&
                        togglePatch.variables?.devId === d.id,
                      () =>
                        togglePatch.mutate({ devId: d.id, enabled: !d.is_enabled }),
                    )}
                  </TableCell>
                )}
              </TableRow>
            )}
          </TableBody>
        </Table>
      )}

      <HostAccountModal dev={hostDev} onClose={() => setHostDev(null)} />
    </>
  );
}

function renderDevsCellContent(
  d: LocalDev,
  columnKey: DevsColumnKey,
  canManageDevs: boolean,
  setHostDev: (d: LocalDev) => void,
  toggleLoading: boolean,
  onToggle: () => void,
): React.ReactNode {
  // Stop propagation en los botones de acción para que no disparen el
  // row-click (apertura del DevDetailModal).
  const stopRowClick = (e: React.MouseEvent) => e.stopPropagation();
  switch (columnKey) {
    case "name":
      return (
        <div className="flex items-center gap-2">
          <span>{d.name ?? "Sin nombre"}</span>
          {d.is_admin && (
            <Chip size="sm" color="warning" variant="flat">admin</Chip>
          )}
          {isServiceAccount(d) && (
            <Chip size="sm" color="default" variant="bordered">
              service
            </Chip>
          )}
        </div>
      );
    case "email":
      return d.email ?? "Sin email";
    case "provider":
      return (
        <Chip size="sm" variant="flat" color="default">
          {d.auth_provider ?? "sin provider"}
        </Chip>
      );
    case "status":
      return (
        <Chip
          size="sm"
          color={d.is_enabled ? "success" : "warning"}
          variant="flat"
        >
          {d.is_enabled ? "habilitado" : "deshabilitado"}
        </Chip>
      );
    case "host":
      return (
        <div
          className="flex items-center gap-2"
          onClick={stopRowClick}
        >
          <Chip
            size="sm"
            variant="flat"
            color={hostChip(d.host_account).color}
          >
            {hostChip(d.host_account).label}
          </Chip>
          {canManageDevs && (
            <AppTooltip
              variant="action"
              title="Gestionar cuenta de host (.19): crear/editar dev_user + clave pública"
              placement="left"
            >
              <Button
                isIconOnly
                size="sm"
                radius="full"
                variant="light"
                onPress={() => setHostDev(d)}
                aria-label="Gestionar host"
              >
                <Server size={15} />
              </Button>
            </AppTooltip>
          )}
        </div>
      );
    case "action":
      return (
        <div onClick={stopRowClick}>
          {canManageDevs && (
            <ToggleEnableButton
              dev={d}
              isLoading={toggleLoading}
              onToggle={onToggle}
            />
          )}
        </div>
      );
  }
}

// ---- Modal: gestionar cuenta de host (.19) --------------------------

function HostAccountModal({
  dev, onClose,
}: { dev: LocalDev | null; onClose: () => void }) {
  const qc = useQueryClient();
  const ha = dev?.host_account ?? null;
  const [devName, setDevName] = useState("");
  const [pubkey, setPubkey] = useState("");
  const [touched, setTouched] = useState(false);

  const openKey = dev ? dev.id : -1;
  const [lastKey, setLastKey] = useState<number>(-1);
  if (openKey !== lastKey) {
    setLastKey(openKey);
    setDevName(ha?.dev_name ?? (dev ? suggestDevName(dev.email, dev.name) : ""));
    setPubkey("");
    setTouched(false);
  }

  const upsert = useMutation({
    mutationFn: async (args: {
      devId: number; dev_name: string; ssh_pubkey: string | null;
    }) => (
      await mcp.put<unknown>(
        `/api/management/devs/${args.devId}/host_account`,
        {
          host: DEFAULT_HOST,
          dev_name: args.dev_name,
          ssh_pubkey: args.ssh_pubkey,
          state: "active",
        },
      )
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarDevsLocales"] });
      onClose();
    },
  });

  const nameValid = DEV_NAME_RE.test(devName);

  return (
    <Modal isOpen={dev !== null} onClose={onClose} size="2xl">
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Cuenta de host · {dev?.name ?? ""}</span>
          <span className="text-xs text-default-500 font-normal">
            Provisiona <code>dev_&lt;nombre&gt;</code> en {DEFAULT_HOST} (.19). La
            clave es opcional: sin clave la cuenta se crea pero queda inaccesible
            hasta cargar una. Se aplica de forma asíncrona.
          </span>
        </ModalHeader>
        <ModalBody className="space-y-3">
          {ha && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-default-500">Estado actual:</span>
              <Chip size="sm" variant="flat" color={hostChip(ha).color}>
                {hostChip(ha).label}
              </Chip>
              <span className="text-default-400">
                {ha.has_key ? "con key" : "sin key"} · user dev_{ha.dev_name}
              </span>
            </div>
          )}
          <Input
            label="Nombre del dev (user Linux: dev_<nombre>)"
            size="sm"
            value={devName}
            onValueChange={(v) => { setDevName(v); setTouched(true); }}
            isDisabled={Boolean(ha)}
            description={ha
              ? "El nombre no se cambia una vez creada la cuenta."
              : "Solo [a-z0-9_-], empieza con letra."}
            isInvalid={touched && !nameValid}
            errorMessage={touched && !nameValid ? "Nombre inválido." : undefined}
          />
          <Textarea
            label="Clave pública SSH (opcional)"
            size="sm"
            minRows={2}
            placeholder="ssh-ed25519 AAAA... usuario@dispositivo   (vacío = cuenta inaccesible)"
            value={pubkey}
            onValueChange={setPubkey}
            description={ha?.has_key
              ? "Ya tiene una key cargada. Pegá una nueva para reemplazarla, o dejá vacío para quitarla."
              : "Pegá la pubkey del dispositivo desde el que el dev hará SSH."}
          />
          {upsert.isError && (
            <Chip size="sm" color="danger" variant="flat">
              Error: {String((upsert.error as Error)?.message ?? upsert.error)}
            </Chip>
          )}
        </ModalBody>
        <ModalFooter>
          <Button size="sm" variant="light" onPress={onClose}>Cancelar</Button>
          <Button
            size="sm"
            color="primary"
            isDisabled={!nameValid}
            isLoading={upsert.isPending}
            onPress={() => dev && upsert.mutate({
              devId: dev.id,
              dev_name: devName.trim(),
              ssh_pubkey: pubkey.trim() === "" ? null : pubkey.trim(),
            })}
          >
            {ha ? "Guardar cambios" : "Crear cuenta de host"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ---- Modal: agregar dev (lista SSO) ---------------------------------

function AgregarDevModal({
  isOpen, onClose,
}: { isOpen: boolean; onClose: () => void }) {
  const qc = useQueryClient();

  const preprov = useMutation({
    mutationFn: async (args: {
      sso_subject: string; email: string; name: string; is_enabled?: boolean;
    }) => (
      await mcp.post<LocalDev>("/api/management/devs", args)
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarDevsLocales"] });
      qc.invalidateQueries({ queryKey: ["getListarSSOUsers"] });
    },
  });

  const enable = useMutation({
    mutationFn: async (devId: number) => (
      await mcp.patch<LocalDev>(`/api/management/devs/${devId}`,
        { is_enabled: true })
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarDevsLocales"] });
      qc.invalidateQueries({ queryKey: ["getListarSSOUsers"] });
    },
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="3xl"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Agregar dev</span>
          <span className="text-xs text-default-500 font-normal">
            Lista de users del SSO. Pickeá uno y queda habilitado en el MCP — al próximo login entra directo.
          </span>
        </ModalHeader>
        <ModalBody className="space-y-3">
          <SSOUsersPicker
            queryScope="add-dev"
            renderAction={(u) => {
              const local = u.local_dev;
              const isPendingThis = Boolean(
                (preprov.isPending && preprov.variables?.sso_subject === u.sso_subject) ||
                (enable.isPending && local && enable.variables === local.id)
              );
              if (!local) {
                return (
                  <AppTooltip
                    variant="action"
                    title="Crear el dev local con is_enabled=true. Al próximo login SSO entra al MCP."
                    placement="left"
                  >
                    <Button
                      size="sm"
                      color="primary"
                      variant="flat"
                      startContent={<UserPlus size={14} />}
                      isDisabled={!u.email}
                      isLoading={isPendingThis}
                      onPress={() =>
                        preprov.mutate({
                          sso_subject: u.sso_subject,
                          email: u.email,
                          name: u.name,
                          is_enabled: true,
                        })
                      }
                    >
                      Agregar
                    </Button>
                  </AppTooltip>
                );
              }
              if (!local.is_enabled) {
                return (
                  <Button
                    size="sm"
                    color="success"
                    variant="flat"
                    startContent={<Power size={14} />}
                    isLoading={isPendingThis}
                    onPress={() => enable.mutate(local.id)}
                  >
                    Habilitar
                  </Button>
                );
              }
              return <span className="text-xs text-default-400">ya en MCP</span>;
            }}
          />
          {(preprov.isError || enable.isError) && (
            <Chip size="sm" color="danger" variant="flat">
              Error: {String(
                (preprov.error as Error)?.message
                ?? (enable.error as Error)?.message
                ?? preprov.error
                ?? enable.error,
              )}
            </Chip>
          )}
        </ModalBody>
        <ModalFooter>
          <Button size="sm" variant="light" onPress={onClose}>
            Cerrar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ---- Componente local: botón con tooltip para flip is_enabled --------

function ToggleEnableButton({
  dev, isLoading, onToggle,
}: {
  dev: LocalDev;
  isLoading: boolean;
  onToggle: () => void;
}) {
  const tooltip = dev.is_enabled
    ? `Deshabilitar — el bearer del dev ${dev.name} dejará de pasar el gate del SSO.`
    : `Habilitar — autorizar el acceso al MCP a ${dev.name}.`;
  return (
    <AppTooltip variant="action" title={tooltip} placement="left">
      <Button
        isIconOnly
        size="sm"
        radius="full"
        variant="flat"
        color={dev.is_enabled ? "danger" : "success"}
        isLoading={isLoading}
        onPress={onToggle}
        aria-label={dev.is_enabled ? "Deshabilitar dev" : "Habilitar dev"}
      >
        {dev.is_enabled ? <PowerOff size={16} /> : <Power size={16} />}
      </Button>
    </AppTooltip>
  );
}
