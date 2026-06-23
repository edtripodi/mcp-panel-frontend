import { Button } from "@heroui/button";
import { Divider } from "@heroui/divider";
import {
  ModalBody, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type { SprintLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { MarkdownView } from "../../../components/MarkdownView";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { SprintCloseSection } from "./SprintCloseSection";
import { SprintDetailHeader } from "./SprintDetailHeader";
import { SprintEditSection } from "./SprintEditSection";
import { SprintEventsSection } from "./SprintEventsSection";
import { SprintLinkedPlansSection } from "./SprintLinkedPlansSection";

export interface SprintDetailProps {
  sprintId: number;
  onClose: () => void;
}

/** Composición agnóstica al contenedor (regla 18). El Modal wrappa esto;
 *  las sub-secciones manejan su propia data flow. */
export function SprintDetail({ sprintId, onClose }: SprintDetailProps) {
  const {
    data: sprint, isLoading, error,
  } = useQuery({
    queryKey: ["getSprint", sprintId],
    queryFn: async () => (
      await mcp.get<SprintLite>(`/api/management/sprints/${sprintId}`)
    ).data,
    enabled: sprintId > 0,
  });

  return (
    <>
      <ModalHeader className="flex flex-col gap-1 flex-shrink-0">
        <SprintDetailHeader sprint={sprint} sprintId={sprintId} />
      </ModalHeader>
      <ModalBody className="space-y-4 overflow-y-auto">
        {isLoading ? (
          <Spinner size="sm" label="Cargando sprint…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : !sprint ? (
          <p className="text-default-500 text-sm">Sprint no encontrado.</p>
        ) : (
          <>
            <section className="space-y-1">
              <p className="text-xs font-semibold text-default-500 uppercase">
                Período
              </p>
              <p className="text-xs text-default-600">
                Inicio: {formatDateTime(sprint.starts_at)}
              </p>
              <p className="text-xs text-default-600">
                Fin: {formatDateTime(sprint.ends_at)}
              </p>
            </section>

            {sprint.goal_md && (
              <section className="space-y-1">
                <p className="text-xs font-semibold text-default-500 uppercase">
                  Objetivo
                </p>
                <MarkdownView source={sprint.goal_md} />
              </section>
            )}

            {sprint.closed_reason_md && (
              <section className="space-y-1">
                <p className="text-xs font-semibold text-default-500 uppercase">
                  Motivo de cierre / cancelación
                </p>
                <MarkdownView source={sprint.closed_reason_md} />
              </section>
            )}

            <Divider />

            <section>
              <p className="text-xs font-semibold text-default-500 uppercase mb-2">
                Plans linkeados
              </p>
              <SprintLinkedPlansSection sprintId={sprintId} />
            </section>

            <Divider />

            <section>
              <p className="text-xs font-semibold text-default-500 uppercase mb-2">
                Events
              </p>
              <SprintEventsSection sprintId={sprintId} />
            </section>

            <Divider />

            <SprintEditSection sprint={sprint} />

            <Divider />

            <SprintCloseSection sprint={sprint} />
          </>
        )}
      </ModalBody>
      <ModalFooter className="flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>
          Cerrar
        </Button>
      </ModalFooter>
    </>
  );
}
