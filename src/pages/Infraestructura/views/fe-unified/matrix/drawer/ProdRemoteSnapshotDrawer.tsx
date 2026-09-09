import { Chip } from "@heroui/chip";
import { useState } from "react";
import type { ProdStatusItem, RemoteMount } from "../../../../../../api/types";
import { AppTooltip } from "../../../../../../components/ChartTooltipCard";
import { formatDateTime } from "../../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../../Sandbox/utils/formatRelative";

type Tab = "current" | "last-mount";

interface Props {
  remote: ProdStatusItem["remote"];
}

/** Contenido del drawer `remote-snapshot` — extraído de `ProdFeDetailPanel`
 *  (`RemoteSnapshotSection` original). Sirve como body de `InfraDetailDrawer`
 *  cuando `filters.drawer === "remote-snapshot"`. */
export function ProdRemoteSnapshotDrawer({ remote }: Props) {
  const lastMount = remote?.last_mount ?? null;
  const [tab, setTab] = useState<Tab>("current");

  if (!remote) {
    return (
      <div className="p-4">
        <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
          El host de producción no respondió — sin datos en vivo del container.
        </div>
      </div>
    );
  }

  const activeTab: Tab = tab === "last-mount" && !lastMount ? "current" : tab;

  return (
    <div className="p-4 space-y-3">
      <nav
        role="tablist"
        aria-label="Snapshot de producción"
        className="flex gap-1"
      >
        <MiniTab
          active={activeTab === "current"}
          onClick={() => setTab("current")}
        >
          Tag corriendo ahora
        </MiniTab>
        {lastMount && (
          <MiniTab
            active={activeTab === "last-mount"}
            onClick={() => setTab("last-mount")}
          >
            Último mount
          </MiniTab>
        )}
      </nav>
      {activeTab === "current" ? (
        <CurrentTagPanel remote={remote} />
      ) : (
        lastMount && <LastMountPanel mount={lastMount} />
      )}
    </div>
  );
}

function MiniTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={[
        "px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wide transition-colors",
        active
          ? "bg-success-100 text-success-700"
          : "text-default-500 hover:text-foreground hover:bg-default-100",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function CurrentTagPanel({
  remote,
}: {
  remote: NonNullable<ProdStatusItem["remote"]>;
}) {
  return (
    <div className="border border-default-200 rounded-md p-3 grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 text-xs">
      <Field label="Tag">
        <Chip size="sm" color="success" variant="flat" className="font-mono">
          {remote.current_tag}
        </Chip>
      </Field>
      <Field label="Container">
        <code className="text-default-700">{remote.container_name}</code>
      </Field>
      <Field label="Image ref" className="md:col-span-2">
        <code className="text-default-700 break-all">
          {remote.current_image}
        </code>
      </Field>
      <Field label="Domain">
        <code className="text-default-700">
          {remote.domain}:{remote.host_port}
        </code>
      </Field>
      <Field label="Started at">
        <TimestampWithTooltip iso={remote.started_at} />
      </Field>
      <Field label="Health">
        <span className="text-default-700">{remote.health ?? "—"}</span>
      </Field>
    </div>
  );
}

function LastMountPanel({ mount }: { mount: RemoteMount }) {
  const statusColor: "success" | "danger" | "primary" | "default" =
    mount.status === "success"
      ? "success"
      : mount.status === "failed"
        ? "danger"
        : mount.status === "running"
          ? "primary"
          : "default";
  return (
    <div className="border border-default-200 rounded-md p-3 grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 text-xs">
      <Field label="Status">
        <Chip size="sm" color={statusColor} variant="flat">
          {mount.status}
        </Chip>
      </Field>
      <Field label="Requested by">
        <code className="text-default-700">{mount.requested_by}</code>
      </Field>
      <Field label="Finished at">
        <TimestampWithTooltip iso={mount.finished_at} />
      </Field>
      <Field label="Source IP">
        <code className="text-default-700">{mount.source_ip}</code>
      </Field>
      {mount.error_message && (
        <Field label="Error" className="md:col-span-2">
          <span className="text-danger-700">{mount.error_message}</span>
        </Field>
      )}
    </div>
  );
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-0.5 ${className}`}>
      <span className="text-[10px] uppercase tracking-wide text-default-500">
        {label}
      </span>
      <div>{children}</div>
    </div>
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
