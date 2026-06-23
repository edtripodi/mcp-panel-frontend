import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  ModalBody, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { Boxes } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { ServiceLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { BriefView } from "./BriefView";
import { ServiceConsumersList } from "./ServiceConsumersList";

type TabKey = "overview" | "consumers" | "brief";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "consumers", label: "Consumers" },
  { key: "brief", label: "Brief" },
];

export interface ServiceDetailProps {
  slug: string;
  onClose: () => void;
  onOpenFrontend: (feSlug: string) => void;
}

export function ServiceDetail({
  slug,
  onClose,
  onOpenFrontend,
}: ServiceDetailProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarServices"],
    queryFn: async () => (
      await mcp.get<ServiceLite[]>("/api/management/services")
    ).data,
    staleTime: 60_000,
  });

  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const service = (data ?? []).filter(Boolean).find((s) => s.slug === slug);

  return (
    <>
      <ModalHeader className="flex flex-col gap-2 flex-shrink-0">
        <div className="flex items-start gap-3">
          <div className="bg-secondary-100 text-secondary rounded-md p-2 flex-shrink-0">
            <Boxes size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-foreground truncate">
              {service?.name ?? slug}
            </h2>
            <code className="text-xs text-default-500 break-all">{slug}</code>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {service?.stack && (
            <Chip size="sm" variant="flat" color="secondary">
              {service.stack}
            </Chip>
          )}
          {service?.domain && (
            <Chip size="sm" variant="flat" color="default" title="Dominio / área">
              {service.domain}
            </Chip>
          )}
        </div>
      </ModalHeader>

      <nav
        role="tablist"
        className="flex flex-wrap gap-1 border-b border-divider px-4 md:px-6 flex-shrink-0"
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={activeTab === t.key}
            onClick={() => setActiveTab(t.key)}
            className={
              "min-h-11 px-3 text-sm transition border-b-2 " + (
                activeTab === t.key
                  ? "border-primary text-primary font-medium"
                  : "border-transparent text-default-500 hover:text-foreground"
              )
            }
          >
            {t.label}
          </button>
        ))}
      </nav>

      <ModalBody className="space-y-4 overflow-y-auto">
        {isLoading ? (
          <Spinner size="sm" label="Cargando service…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : !service ? (
          <p className="text-default-500 text-sm">
            El service <code>{slug}</code> no está en el catálogo.
          </p>
        ) : activeTab === "overview" ? (
          <ServiceOverview service={service} />
        ) : activeTab === "consumers" ? (
          <ServiceConsumersList
            slug={service.slug}
            onOpenFrontend={onOpenFrontend}
          />
        ) : (
          <BriefView kind="service" slug={service.slug} />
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

function ServiceOverview({ service }: { service: ServiceLite }) {
  return (
    <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Field label="Slug">
        <code className="text-xs text-foreground">{service.slug}</code>
      </Field>
      <Field label="Nombre">
        <span className="text-sm text-foreground">
          {service.name ?? "Service sin nombre"}
        </span>
      </Field>
      <Field label="Stack">
        {service.stack ? (
          <span className="text-sm text-foreground">{service.stack}</span>
        ) : (
          <span className="text-default-500 text-sm">Stack no declarado</span>
        )}
      </Field>
      <Field label="Dominio / área">
        {service.domain ? (
          <span className="text-sm text-foreground">{service.domain}</span>
        ) : (
          <span className="text-default-500 text-sm">
            Dominio no declarado
          </span>
        )}
      </Field>
    </dl>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs font-semibold text-default-500 uppercase tracking-wide">
        {label}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}
