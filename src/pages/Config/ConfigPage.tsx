import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Plus } from "lucide-react";
import { useState } from "react";
import { ConfigModal } from "./components/ConfigModal";
import { TeamKindsTable } from "./components/TeamKindsTable";
import type { ConfigModalView } from "./types/modalView";

interface PageState {
  modalView: ConfigModalView;
}

export function ConfigPage() {
  const [state, setState] = useState<PageState>({ modalView: null });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex-shrink-0">
        <h1 className="text-2xl font-bold text-foreground">Configuración</h1>
        <p className="text-sm text-default-500 mt-1">
          Configuración del MCP server. Por ahora: catálogo de team kinds
          (builtins + customs).
        </p>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardHeader className="flex items-center justify-between flex-shrink-0">
          <div>
            <p className="text-sm font-semibold text-foreground">Team kinds</p>
            <p className="text-xs text-default-500">
              Cambiar las caps de un kind recalcula las effective caps de
              todos los devs miembros de teams con ese kind.
            </p>
          </div>
          <Button
            size="sm"
            color="primary"
            variant="flat"
            startContent={<Plus size={16} />}
            onPress={() => setKey("modalView", { kind: "create-team-kind" })}
          >
            Crear team kind
          </Button>
        </CardHeader>
        <CardBody className="overflow-y-auto">
          <TeamKindsTable
            onEdit={(k) =>
              setKey("modalView", { kind: "edit-team-kind", teamKind: k })}
            onDelete={(k) =>
              setKey("modalView", { kind: "delete-team-kind", teamKind: k })}
          />
        </CardBody>
      </Card>

      <ConfigModal
        view={state.modalView}
        onClose={() => setKey("modalView", null)}
      />
    </div>
  );
}
