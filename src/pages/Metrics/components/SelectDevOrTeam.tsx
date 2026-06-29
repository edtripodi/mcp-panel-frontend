import { Autocomplete, AutocompleteItem } from "@heroui/autocomplete";
import { Button } from "@heroui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { LocalDev, Team } from "../../../api/types";
import type { ActivityHeatmapDevOrTeam } from "./ActivityHeatmapFilters";

const MODE_LABEL: Record<ActivityHeatmapDevOrTeam["mode"], string> = {
  dev: "Dev",
  team: "Team",
};

interface ItemShape {
  key: string;
  primary: string;
  secondary: string;
}

export interface SelectDevOrTeamProps {
  devOrTeam: ActivityHeatmapDevOrTeam;
  onChange: (next: ActivityHeatmapDevOrTeam) => void;
}

/** Selector unificado dev/team con dropdown de modo como `startContent`.
 *
 *  Sustituye el patrón Switch+Select por un único Autocomplete cuya
 *  altura matchea los DatePickers y el SelectScope. El dropdown del modo
 *  (Dev / Team) vive como Popover dentro del input. Al cambiar modo se
 *  limpia el valor seleccionado (decisión congelada #4 — XOR). */
export function SelectDevOrTeam({ devOrTeam, onChange }: SelectDevOrTeamProps) {
  const [modeOpen, setModeOpen] = useState(false);
  const mode = devOrTeam.mode;
  const currentValue = mode === "dev" ? devOrTeam.devEmail : devOrTeam.teamSlug;

  const devsQ = useQuery({
    queryKey: ["getListarLocalDevsAutocomplete", false, "", false],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs", {
        params: { enabled: "true" },
      })
    ).data,
    staleTime: 60_000,
    enabled: mode === "dev",
  });

  const teamsQ = useQuery({
    queryKey: ["getListarTeamsPicker"],
    queryFn: async () => (
      await mcp.get<Team[]>("/api/management/teams")
    ).data,
    staleTime: 60_000,
    enabled: mode === "team",
  });

  const items: ItemShape[] = mode === "dev"
    ? (devsQ.data ?? [])
      .filter(Boolean)
      .filter((d) => d.auth_provider !== "legacy")
      .map((d) => ({
        key: d.email,
        primary: d.name?.trim() || "Dev sin nombre cargado",
        secondary: d.email,
      }))
    : (teamsQ.data ?? [])
      .filter(Boolean)
      .map((t) => ({
        key: t.slug,
        primary: t.name?.trim() || t.slug,
        secondary: t.slug,
      }));

  const isLoading = mode === "dev" ? devsQ.isLoading : teamsQ.isLoading;

  const handleModeChange = (nextMode: ActivityHeatmapDevOrTeam["mode"]) => {
    setModeOpen(false);
    if (nextMode === mode) return;
    if (nextMode === "dev") onChange({ mode: "dev", devEmail: "" });
    else onChange({ mode: "team", teamSlug: "" });
  };

  const handleSelectionChange = (rawKey: string) => {
    if (mode === "dev") onChange({ mode: "dev", devEmail: rawKey });
    else onChange({ mode: "team", teamSlug: rawKey });
  };

  const modeTrigger = (
    <Popover
      isOpen={modeOpen}
      onOpenChange={setModeOpen}
      placement="bottom-start"
    >
      <PopoverTrigger>
        <Button
          type="button"
          size="sm"
          variant="light"
          className="min-w-0 h-7 px-2 -ml-1 text-xs font-medium"
          endContent={<ChevronDown size={12} />}
          aria-label="Cambiar entre filtro por dev o por team"
        >
          {MODE_LABEL[mode]}
        </Button>
      </PopoverTrigger>
      <PopoverContent>
        <div className="py-1 min-w-[120px]">
          {(["dev", "team"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => handleModeChange(m)}
              className={
                "block w-full text-left text-sm px-3 py-1.5 rounded-md transition "
                + (m === mode
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-foreground hover:bg-default-100")
              }
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );

  const placeholder = mode === "dev"
    ? "Buscar dev por nombre o email…"
    : "Buscar team…";

  return (
    <Autocomplete
      size="sm"
      variant="bordered"
      label="Filtrar por"
      placeholder={placeholder}
      startContent={modeTrigger}
      isLoading={isLoading}
      isVirtualized={false}
      items={items}
      selectedKey={currentValue || null}
      onSelectionChange={(key) =>
        handleSelectionChange(key ? String(key) : "")
      }
      aria-label={`Filtrar heatmap por ${MODE_LABEL[mode]}`}
    >
      {(it) => (
        <AutocompleteItem
          key={it.key}
          textValue={`${it.primary} ${it.secondary}`}
        >
          <div className="flex flex-col">
            <span className="text-sm">{it.primary}</span>
            <span className="text-xs text-default-500">{it.secondary}</span>
          </div>
        </AutocompleteItem>
      )}
    </Autocomplete>
  );
}
