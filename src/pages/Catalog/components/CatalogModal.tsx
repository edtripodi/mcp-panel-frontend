import { Modal, ModalContent } from "@heroui/modal";
import type { CatalogModalView } from "../types/modalView";
import { FrontendProjectDetail } from "./FrontendProjectDetail";
import { ServiceDetail } from "./ServiceDetail";

export interface CatalogModalProps {
  view: CatalogModalView;
  onClose: () => void;
  onOpenService: (slug: string) => void;
  onOpenFrontend: (slug: string) => void;
}

export function CatalogModal({
  view,
  onClose,
  onOpenService,
  onOpenFrontend,
}: CatalogModalProps) {
  return (
    <Modal
      isOpen={view !== null}
      onClose={onClose}
      size="3xl"
      scrollBehavior="inside"
    >
      <ModalContent className="max-h-[90vh] flex flex-col overflow-hidden">
        {view?.kind === "service" && (
          <ServiceDetail
            slug={view.slug}
            onClose={onClose}
            onOpenFrontend={onOpenFrontend}
          />
        )}
        {view?.kind === "frontend_project" && (
          <FrontendProjectDetail
            slug={view.slug}
            onClose={onClose}
            onOpenService={onOpenService}
          />
        )}
      </ModalContent>
    </Modal>
  );
}
