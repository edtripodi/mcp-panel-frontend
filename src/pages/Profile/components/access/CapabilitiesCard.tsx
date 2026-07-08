import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { Boxes, Filter, Search, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { scopeTypeLabel } from "../../../../api/labels";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";

interface ScopeGroup {
  scopeKey: string;
  scopeType: string;
  scopeId: string;
  capabilities: string[];
}

export function CapabilitiesCard() {
  const { workspace, isAdmin } = useWorkspace();
  const map = workspace.effective_capabilities ?? {};

  const groups: ScopeGroup[] = useMemo(() => {
    const out: ScopeGroup[] = [];
    for (const [scopeKey, caps] of Object.entries(map)) {
      if (!Array.isArray(caps)) continue;
      const [scopeType, ...rest] = scopeKey.split(":");
      out.push({
        scopeKey,
        scopeType,
        scopeId: rest.join(":") || "*",
        capabilities: [...caps].sort(),
      });
    }
    out.sort((a, b) => {
      if (a.scopeType === "global" && b.scopeType !== "global") return -1;
      if (b.scopeType === "global" && a.scopeType !== "global") return 1;
      return a.scopeKey.localeCompare(b.scopeKey);
    });
    return out;
  }, [map]);

  const scopeTypeOptions = useMemo(() => {
    const set = new Set(groups.map((g) => g.scopeType));
    return Array.from(set);
  }, [groups]);

  const [scopeFilter, setScopeFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const [searchCommit, setSearchCommit] = useState("");

  const filtered = useMemo(() => {
    const q = searchCommit.trim().toLowerCase();
    return groups
      .filter((g) => scopeFilter === "all" || g.scopeType === scopeFilter)
      .map((g) => ({
        ...g,
        capabilities: q
          ? g.capabilities.filter((c) => c.toLowerCase().includes(q))
          : g.capabilities,
      }))
      .filter((g) => g.capabilities.length > 0);
  }, [groups, scopeFilter, searchCommit]);

  const totalCaps = groups.reduce((acc, g) => acc + g.capabilities.length, 0);
  const shownCaps = filtered.reduce((acc, g) => acc + g.capabilities.length, 0);

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-2 w-full">
        <div className="flex items-center gap-2 w-full">
          <ShieldAlert size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Capabilities efectivas
          </h2>
          <Chip size="sm" variant="flat" className="ml-auto">
            {shownCaps} / {totalCaps}
          </Chip>
        </div>
        <p className="text-xs text-default-500">
          Agrupadas por scope. Cada capability viene de un team_default, un
          grant, o el sentinel de admin.
        </p>
        {isAdmin && (
          <div className="flex items-center gap-2 rounded-md bg-warning-50 border border-warning-200 p-2 w-full">
            <Boxes size={14} className="text-warning-600" />
            <p className="text-xs text-warning-700">
              Sos <span className="font-medium">admin</span> — el back devuelve
              el sentinel {`"*"`} en cada scope, por eso ves todo.
            </p>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 w-full">
          <Select
            aria-label="Filtrar por scope_type"
            size="sm"
            variant="bordered"
            startContent={<Filter size={14} />}
            selectedKeys={new Set([scopeFilter])}
            onSelectionChange={(keys) => {
              const first = Array.from(keys as Set<string>)[0];
              if (first) setScopeFilter(first);
            }}
          >
            {[
              <SelectItem key="all">Todos los scopes</SelectItem>,
              ...scopeTypeOptions.map((s) => (
                <SelectItem key={s}>
                  {scopeTypeLabel(s)} ({s})
                </SelectItem>
              )),
            ]}
          </Select>
          <Input
            aria-label="Buscar capability"
            size="sm"
            variant="bordered"
            startContent={<Search size={14} />}
            placeholder="capability… (Enter para buscar)"
            value={searchInput}
            onValueChange={setSearchInput}
            onKeyDown={(e) => {
              if (e.key === "Enter") setSearchCommit(searchInput);
            }}
            onBlur={() => setSearchCommit(searchInput)}
            isClearable
            onClear={() => {
              setSearchInput("");
              setSearchCommit("");
            }}
          />
        </div>
      </CardHeader>
      <CardBody className="gap-3">
        {filtered.length === 0 && (
          <p className="text-sm text-default-500">
            No hay capabilities que matcheen los filtros.
          </p>
        )}
        {filtered.map((g) => (
          <ScopeGroupBlock key={g.scopeKey} group={g} />
        ))}
      </CardBody>
    </Card>
  );
}

function ScopeGroupBlock({ group }: { group: ScopeGroup }) {
  const isGlobal = group.scopeType === "global";
  return (
    <section className="rounded-md border border-divider p-3">
      <header className="flex items-center gap-2 mb-2">
        <Chip
          size="sm"
          variant="flat"
          color={isGlobal ? "primary" : "default"}
        >
          {scopeTypeLabel(group.scopeType)}
        </Chip>
        <span className="text-sm font-medium text-foreground truncate">
          {group.scopeId}
        </span>
        <Chip size="sm" variant="flat" className="ml-auto">
          {group.capabilities.length}
        </Chip>
      </header>
      <div className="flex flex-wrap gap-1.5">
        {group.capabilities.map((cap) => (
          <code
            key={cap}
            className="text-[11px] px-1.5 py-0.5 rounded bg-default-100 text-default-700"
          >
            {cap}
          </code>
        ))}
      </div>
    </section>
  );
}
