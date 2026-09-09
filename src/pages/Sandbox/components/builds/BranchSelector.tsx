import { Autocomplete, AutocompleteItem, AutocompleteSection } from "@heroui/autocomplete";
import { Chip } from "@heroui/chip";
import {
  AlertTriangle, ArrowDownLeft, ArrowUpRight, GitBranch,
} from "lucide-react";
import { useMemo } from "react";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import type { ServiceBranch, ServiceBranchesTotals } from "../../../../api/types";

export interface BranchSelectorProps {
  branches: ServiceBranch[];
  totals: ServiceBranchesTotals | null;
  value: string | null;
  onChange: (name: string) => void;
  isLoading?: boolean;
  isDisabled?: boolean;
  /** Error de la query `/branches` — se renderiza inline debajo del selector
   *  usando `ApiErrorMessage` (mismo componente que el resto del modal). */
  error?: unknown;
}

/** Selector de rama del REPO (no del worktree). Consume el shape de
 *  `/branches` (contrato v2 mount-server, directive #2436). Chips derivados
 *  del enrich:
 *  - `is_current` → chip primario "actual".
 *  - `head.in_remote === false` → chip warning "sin pushear" (el build lo
 *    va a rechazar aunque el HEAD exista localmente).
 *  - `upstream_gone` → chip warning "upstream perdido".
 *  - `checked_out_in` → chip default "en <label>" (informativo — git no
 *    deja checkoutear la misma rama en dos worktrees).
 *  Ahead/behind del upstream inline como flechas mini.
 *
 *  Locales primero, remotas después. El `Autocomplete` filtra client-side
 *  por el `name` — cuando `totals.truncated=true` mostramos un aviso porque
 *  el filtro sólo ve las devueltas por el BE. */
export function BranchSelector({
  branches, totals, value, onChange,
  isLoading = false, isDisabled = false, error,
}: BranchSelectorProps) {
  const { local, remote } = useMemo(() => ({
    local: branches.filter((b) => b.kind === "local"),
    remote: branches.filter((b) => b.kind === "remote"),
  }), [branches]);

  const truncated = !!totals?.truncated;
  const localHeader =
    truncated ? `Locales (${local.length} de ${totals.local})` : "Locales";
  const remoteHeader =
    truncated ? `Remotas (${remote.length} de ${totals.remote})` : "Remotas";

  return (
    <div className="flex flex-col gap-1">
      <Autocomplete
        size="sm"
        variant="bordered"
        label="Rama"
        placeholder="Elegí una rama del repo"
        selectedKey={value}
        onSelectionChange={(key) => { if (key) onChange(String(key)); }}
        isLoading={isLoading}
        isDisabled={isDisabled}
        isVirtualized={false}
        startContent={<GitBranch size={14} className="text-default-400" />}
        aria-label="Rama del repo para elegir commits"
      >
        <AutocompleteSection title={localHeader}>
          {local.map((b) => renderBranchItem(b))}
        </AutocompleteSection>
        <AutocompleteSection title={remoteHeader}>
          {remote.map((b) => renderBranchItem(b))}
        </AutocompleteSection>
      </Autocomplete>

      {truncated && (
        <p className="text-[11px] text-warning-700 flex items-center gap-1 px-1">
          <AlertTriangle size={11} />
          Listado recortado por límite del server — el filtro sólo ve las
          {" "}{totals.returned} devueltas.
        </p>
      )}

      {error != null && (
        <ApiErrorMessage error={error} />
      )}
    </div>
  );
}

function renderBranchItem(b: ServiceBranch) {
  const headLocalOnly = b.head.in_remote === false;
  return (
    <AutocompleteItem key={b.name} textValue={b.name}>
      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
        <code className="text-sm font-mono truncate min-w-0">{b.name}</code>
        {b.is_current && (
          <Chip size="sm" variant="flat" color="primary">actual</Chip>
        )}
        {headLocalOnly && (
          <Chip
            size="sm"
            variant="flat"
            color="warning"
            startContent={<AlertTriangle size={11} className="ml-1" />}
          >
            sin pushear
          </Chip>
        )}
        {b.upstream_gone && (
          <Chip size="sm" variant="flat" color="warning">
            upstream perdido
          </Chip>
        )}
        {b.checked_out_in && !b.is_current && (
          <Chip size="sm" variant="flat">
            en {b.checked_out_in}
          </Chip>
        )}
        {b.ahead != null && b.ahead > 0 && (
          <span
            className="text-[11px] text-default-500 flex items-center gap-0.5"
            title={`${b.ahead} commits ahead del upstream`}
          >
            <ArrowUpRight size={11} />{b.ahead}
          </span>
        )}
        {b.behind != null && b.behind > 0 && (
          <span
            className="text-[11px] text-default-500 flex items-center gap-0.5"
            title={`${b.behind} commits behind del upstream`}
          >
            <ArrowDownLeft size={11} />{b.behind}
          </span>
        )}
        {b.commits != null && (
          <span className="text-[11px] text-default-400 ml-auto">
            {b.commits} commits
          </span>
        )}
      </div>
    </AutocompleteItem>
  );
}
