import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  ModalBody, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { Layout as LayoutIcon } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { FrontendProjectLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { BriefView } from "./BriefView";

type TabKey = "overview" | "brief";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "brief", label: "Brief" },
];

export interface FrontendProjectDetailProps {
  slug: string;
  onClose: () => void;
  onOpenService: (serviceSlug: string) => void;
}

export function FrontendProjectDetail({
  slug,
  onClose,
  onOpenService,
}: FrontendProjectDetailProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarFrontendProjects"],
    queryFn: async () => (
      await mcp.get<FrontendProjectLite[]>("/api/management/frontend_projects")
    ).data,
    staleTime: 60_000,
  });

  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const fe = (data ?? []).filter(Boolean).find((f) => f.slug === slug);

  return (
    <>
      <ModalHeader className="flex flex-col gap-2 flex-shrink-0">
        <div className="flex items-start gap-3">
          <div className="bg-primary-100 text-primary rounded-md p-2 flex-shrink-0">
            <LayoutIcon size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-foreground truncate">
              {fe?.name ?? slug}
            </h2>
            <code className="text-xs text-default-500 break-all">{slug}</code>
          </div>
        </div>
        {fe?.stack && (
          <Chip size="sm" variant="flat" color="secondary">
            {fe.stack}
          </Chip>
        )}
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
          <Spinner size="sm" label="Cargando frontend project…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : !fe ? (
          <p className="text-default-500 text-sm">
            El frontend project <code>{slug}</code> no está en el catálogo.
          </p>
        ) : activeTab === "overview" ? (
          <FrontendOverview fe={fe} onOpenService={onOpenService} />
        ) : (
          <BriefView kind="frontend_project" slug={fe.slug} />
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

function FrontendOverview({
  fe,
  onOpenService,
}: {
  fe: FrontendProjectLite;
  onOpenService: (slug: string) => void;
}) {
  const consumes = (fe.consumes ?? []).filter(Boolean);
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Slug">
          <code className="text-xs text-foreground">{fe.slug}</code>
        </Field>
        <Field label="Nombre">
          <span className="text-sm text-foreground">
            {fe.name ?? "Frontend sin nombre"}
          </span>
        </Field>
        <Field label="Stack">
          {fe.stack ? (
            <span className="text-sm text-foreground">{fe.stack}</span>
          ) : (
            <span className="text-default-500 text-sm">Stack no declarado</span>
          )}
        </Field>
      </dl>
      <section className="flex flex-col gap-2">
        <p className="text-xs font-semibold text-default-500 uppercase tracking-wide">
          Services consumidos
        </p>
        {consumes.length === 0 ? (
          <p className="text-default-500 text-sm">
            Este frontend no declara backends consumidos.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {consumes.map((serviceSlug) => (
              <li key={serviceSlug}>
                <button
                  type="button"
                  onClick={() => onOpenService(serviceSlug)}
                  className="w-full text-left flex items-center gap-3 px-3 py-2 rounded-md border border-divider hover:bg-default-50 transition min-h-11"
                >
                  <code className="text-xs text-foreground">{serviceSlug}</code>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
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
