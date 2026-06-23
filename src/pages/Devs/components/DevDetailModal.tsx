import { Button } from "@heroui/button";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import type { LocalDev } from "../../../api/types";
import { DevDetail } from "./DevDetail";

export interface DevDetailModalProps {
  dev: LocalDev | null;
  onClose: () => void;
}

export function DevDetailModal({ dev, onClose }: DevDetailModalProps) {
  return (
    <Modal
      isOpen={dev !== null}
      onClose={onClose}
      size="4xl"
      scrollBehavior="inside"
      classNames={{
        base: "max-h-[90vh]",
      }}
    >
      <ModalContent className="max-h-[90vh] flex flex-col overflow-hidden">
        <ModalHeader className="flex flex-col gap-1 flex-shrink-0">
          <span>Detalle del dev</span>
          <span className="text-xs text-default-500 font-normal">
            Identidad, workload, memberships, capabilities y grants.
          </span>
        </ModalHeader>
        <ModalBody className="overflow-y-auto">
          {dev && <DevDetail dev={dev} />}
        </ModalBody>
        <ModalFooter className="flex-shrink-0">
          <Button size="sm" variant="light" onPress={onClose}>
            Cerrar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
