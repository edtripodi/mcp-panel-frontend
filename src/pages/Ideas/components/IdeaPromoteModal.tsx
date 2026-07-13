import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Checkbox } from "@heroui/checkbox";
import { Chip } from "@heroui/chip";
import { Input, Textarea } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  FrontendProjectLite, IdeaFull, IdeaPromotePayload, PromoteFeaturePayload,
  ScopeType, ServiceLite,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { Selector } from "../../../components/Selector";
import type { IdeaModalView } from "../types/modalView";

interface FeatureDraft {
  /** UUID efímero — key React + resolver deps entre features del draft.
   *  No se serializa al server (usa índices posicionales). */
  id: string;
  scope_type: ScopeType | "";
  scope_id: string;
  title: string;
  problem_value: string;
  /** Un string por criterio. Vacíos se filtran en submit. */
  acceptance_criteria: string[];
  /** IDs locales de otras FeatureDraft (kind service) de las que depende. */
  depends_on: string[];
  /** Solo aplica si el draft mixto (BE+FE). El server acepta esta flag para
   *  saltear el requisito de `depends_on≥1` en la feature FE. */
  no_depende_de_be: boolean;
}

const SCOPE_TYPES_ALLOWED: readonly ScopeType[] = ["service", "frontend_project"];

function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function emptyFeature(scope_type: ScopeType | "" = ""): FeatureDraft {
  return {
    id: newId(),
    scope_type,
    scope_id: "",
    title: "",
    problem_value: "",
    acceptance_criteria: [""],
    depends_on: [],
    no_depende_de_be: false,
  };
}

export interface IdeaPromoteModalProps {
  ideaId: number;
  onClose: () => void;
  onSwitchView: (next: IdeaModalView) => void;
}

export function IdeaPromoteModal({
  ideaId, onClose, onSwitchView,
}: IdeaPromoteModalProps) {
  const qc = useQueryClient();

  const ideaQuery = useQuery({
    queryKey: ["getIdeaDetalle", ideaId],
    queryFn: async () => (
      await mcp.get<IdeaFull>(`/api/management/ideas/${ideaId}`)
    ).data,
  });

  const [features, setFeatures] = useState<FeatureDraft[]>(() => [
    emptyFeature("service"),
  ]);

  const addFeature = (scope_type: ScopeType | "" = "") =>
    setFeatures((prev) => [...prev, emptyFeature(scope_type)]);

  const removeFeature = (id: string) =>
    setFeatures((prev) =>
      prev
        .filter((f) => f.id !== id)
        .map((f) => ({
          ...f,
          depends_on: f.depends_on.filter((d) => d !== id),
        })),
    );

  const patchFeature = (id: string, patch: Partial<FeatureDraft>) =>
    setFeatures((prev) =>
      prev.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    );

  // Preview derivado — pura función sobre `features`, sin useEffect.
  const hasService = features.some((f) => f.scope_type === "service");
  const hasFrontend = features.some((f) => f.scope_type === "frontend_project");
  const isMixed = hasService && hasFrontend;

  // Validación por-feature.
  const featureValidation = features.map((f) => {
    const errors: string[] = [];
    if (!f.scope_type) errors.push("scope_type");
    if (!f.scope_id) errors.push("scope_id");
    if (!f.title.trim()) errors.push("title");
    if (!f.problem_value.trim()) errors.push("problem_value");
    const criteria = f.acceptance_criteria.map((c) => c.trim()).filter(Boolean);
    if (criteria.length === 0) errors.push("acceptance_criteria");
    // Regla FE⇒deps: si el draft es mixto y esta feature es FE, exigimos
    // depends_on ≥1 o no_depende_de_be=true.
    if (isMixed && f.scope_type === "frontend_project"
      && f.depends_on.length === 0 && !f.no_depende_de_be) {
      errors.push("fe_deps_missing");
    }
    return { id: f.id, errors };
  });
  const anyInvalid = featureValidation.some((v) => v.errors.length > 0);

  // Serialización al server: ids locales → índices posicionales 0-based.
  const serializeFeatures = (): PromoteFeaturePayload[] => {
    const indexById = new Map(features.map((f, i) => [f.id, i]));
    return features.map((f) => {
      const payload: PromoteFeaturePayload = {
        scope_type: f.scope_type as ScopeType,
        scope_id: f.scope_id,
        title: f.title.trim(),
        problem_value: f.problem_value.trim(),
        acceptance_criteria: f.acceptance_criteria
          .map((c) => c.trim()).filter(Boolean),
      };
      if (f.depends_on.length > 0) {
        payload.depends_on = f.depends_on
          .map((d) => indexById.get(d))
          .filter((i): i is number => i !== undefined);
      }
      if (f.no_depende_de_be) payload.no_depende_de_be = true;
      return payload;
    });
  };

  const promote = useMutation({
    mutationFn: async () => {
      const body: IdeaPromotePayload = { features: serializeFeatures() };
      return (
        await mcp.post(`/api/management/ideas/${ideaId}/promote`, body)
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarIdeas"] });
      qc.invalidateQueries({ queryKey: ["getIdeaDetalle", ideaId] });
      qc.invalidateQueries({ queryKey: ["getIdeasCountByStatus"] });
      qc.invalidateQueries({ queryKey: ["getListarPlans"] });
      onSwitchView({ kind: "detail", ideaId });
    },
  });

  const canSubmit = !anyInvalid && features.length > 0 && !promote.isPending;

  // Preview: qué arranca open/blocked.
  const previewRows = features.map((f, idx) => {
    const initialStatus: "open" | "blocked" =
      f.scope_type === "frontend_project" && f.depends_on.length > 0
        ? "blocked" : "open";
    return { idx, feature: f, initialStatus };
  });

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Promover idea #{ideaId}
        </h2>
        {ideaQuery.data && (
          <p className="text-sm text-default-500 mt-1 truncate">
            "{ideaQuery.data.title}"
          </p>
        )}
        <p className="text-xs text-default-500 mt-1">
          Definí el grupo de features (FE + BE) que resuelve la idea. Las FE
          con dependencia de un BE nacen bloqueadas; el server las libera al
          cerrar el BE upstream.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        {ideaQuery.isLoading && <Spinner size="sm" label="Cargando idea…" />}

        {features.map((f, idx) => (
          <FeatureCard
            key={f.id}
            feature={f}
            idx={idx}
            allFeatures={features}
            errors={featureValidation[idx].errors}
            isMixed={isMixed}
            onPatch={(patch) => patchFeature(f.id, patch)}
            onRemove={() => removeFeature(f.id)}
          />
        ))}

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="flat"
            startContent={<Plus size={14} />}
            onPress={() => addFeature("service")}
          >
            Agregar feature backend
          </Button>
          <Button
            size="sm"
            variant="flat"
            startContent={<Plus size={14} />}
            onPress={() => addFeature("frontend_project")}
          >
            Agregar feature frontend
          </Button>
        </div>

        <Card shadow="sm" className="bg-default-50">
          <CardBody className="space-y-2">
            <p className="text-[10px] font-semibold text-default-500 uppercase tracking-wide">
              Preview — release secuenciado
            </p>
            {previewRows.length === 0 ? (
              <p className="text-xs text-default-500">
                Agregá al menos una feature para ver el preview.
              </p>
            ) : (
              <ul className="text-xs space-y-1">
                {previewRows.map(({ idx, feature: f, initialStatus }) => (
                  <li
                    key={f.id}
                    className="flex items-center gap-2 flex-wrap"
                  >
                    <code className="text-default-600">F{idx + 1}</code>
                    <Chip size="sm" variant="flat">
                      {f.scope_type === "service" ? "BE" : "FE"}
                      {f.scope_id && ` · ${f.scope_id}`}
                    </Chip>
                    <span className="text-default-600 truncate">
                      {f.title || "(sin título)"}
                    </span>
                    <span className="ml-auto">
                      <Chip
                        size="sm"
                        variant="flat"
                        color={initialStatus === "open" ? "success" : "warning"}
                      >
                        {initialStatus}
                      </Chip>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {promote.isError && <ApiErrorMessage error={promote.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cancelar</Button>
        <Button
          size="sm"
          color="primary"
          isDisabled={!canSubmit}
          isLoading={promote.isPending}
          onPress={() => promote.mutate()}
        >
          Promover y generar features
        </Button>
      </footer>
    </div>
  );
}

interface FeatureCardProps {
  feature: FeatureDraft;
  idx: number;
  allFeatures: FeatureDraft[];
  errors: string[];
  isMixed: boolean;
  onPatch: (patch: Partial<FeatureDraft>) => void;
  onRemove: () => void;
}

function FeatureCard({
  feature: f, idx, allFeatures, errors, isMixed, onPatch, onRemove,
}: FeatureCardProps) {
  // Candidatos para `depends_on`: solo features service DEL MISMO DRAFT
  // que no sean esta misma feature.
  const depsCandidates = useMemo(
    () =>
      allFeatures.filter(
        (o) => o.scope_type === "service" && o.id !== f.id,
      ),
    [allFeatures, f.id],
  );

  const errorSet = new Set(errors);

  const handleAddCriterion = () =>
    onPatch({ acceptance_criteria: [...f.acceptance_criteria, ""] });
  const handleRemoveCriterion = (i: number) =>
    onPatch({
      acceptance_criteria: f.acceptance_criteria.filter((_, ix) => ix !== i),
    });
  const handlePatchCriterion = (i: number, v: string) =>
    onPatch({
      acceptance_criteria: f.acceptance_criteria.map((c, ix) =>
        ix === i ? v : c,
      ),
    });

  return (
    <Card shadow="sm" className="border border-divider">
      <CardBody className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <code className="text-xs text-default-600">F{idx + 1}</code>
            {f.scope_type && (
              <Chip size="sm" variant="flat">
                {f.scope_type === "service" ? "Backend" : "Frontend"}
              </Chip>
            )}
          </div>
          <Button
            size="sm"
            variant="light"
            color="danger"
            isIconOnly
            aria-label={`Quitar feature ${idx + 1}`}
            onPress={onRemove}
          >
            <Trash2 size={14} />
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Select
            size="sm"
            variant="bordered"
            label="Scope"
            isRequired
            labelPlacement="outside"
            selectedKeys={f.scope_type ? new Set([f.scope_type]) : new Set()}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as ScopeType | undefined;
              onPatch({
                scope_type: k ?? "",
                scope_id: "",
                // Cambiar de FE a BE limpia deps + flag (ya no aplican).
                depends_on: k === "frontend_project" ? f.depends_on : [],
                no_depende_de_be: k === "frontend_project" ? f.no_depende_de_be : false,
              });
            }}
            isInvalid={errorSet.has("scope_type")}
            aria-label="Tipo de scope"
          >
            {SCOPE_TYPES_ALLOWED.map((s) => (
              <SelectItem key={s}>
                {s === "service" ? "Backend (service)" : "Frontend project"}
              </SelectItem>
            ))}
          </Select>

          {f.scope_type === "service" && (
            <Selector<ServiceLite>
              query={{
                key: ["getListarServicesPicker"],
                fn: async () => (
                  await mcp.get<ServiceLite[]>("/api/management/services")
                ).data,
                staleTime: 60_000,
              }}
              getKey={(s) => s.slug}
              getPrimary={(s) => s.name}
              getSecondary={(s) => s.slug}
              getSearchText={(s) => `${s.name} (${s.slug})`}
              value={f.scope_id}
              onChange={(v) => onPatch({ scope_id: v })}
              label="Backend"
              isRequired
              ariaLabel="Elegir backend"
            />
          )}
          {f.scope_type === "frontend_project" && (
            <Selector<FrontendProjectLite>
              query={{
                key: ["getListarFrontendProjectsPicker"],
                fn: async () => (
                  await mcp.get<FrontendProjectLite[]>(
                    "/api/management/frontend_projects",
                  )
                ).data,
                staleTime: 60_000,
              }}
              getKey={(p) => p.slug}
              getPrimary={(p) => p.name}
              getSecondary={(p) => p.slug}
              getSearchText={(p) => `${p.name} (${p.slug})`}
              value={f.scope_id}
              onChange={(v) => onPatch({ scope_id: v })}
              label="Frontend"
              isRequired
              ariaLabel="Elegir frontend project"
            />
          )}
        </div>

        <Input
          size="sm"
          variant="bordered"
          label="Título"
          isRequired
          value={f.title}
          onValueChange={(v) => onPatch({ title: v })}
          isInvalid={errorSet.has("title")}
          placeholder={f.scope_type === "service"
            ? "ej. POST /ventas + modelo Venta"
            : "ej. Pantalla registrar venta"}
        />

        <Textarea
          size="sm"
          variant="bordered"
          label="Problem value"
          isRequired
          minRows={2}
          value={f.problem_value}
          onValueChange={(v) => onPatch({ problem_value: v })}
          isInvalid={errorSet.has("problem_value")}
          description="Qué resuelve esta feature (una línea)."
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-default-700">
              Criterios de aceptación
              {errorSet.has("acceptance_criteria") && (
                <span className="text-danger ml-1">*</span>
              )}
            </label>
            <Button
              size="sm"
              variant="flat"
              startContent={<Plus size={12} />}
              onPress={handleAddCriterion}
              className="h-7"
            >
              Agregar
            </Button>
          </div>
          <div className="space-y-2">
            {f.acceptance_criteria.map((c, i) => (
              <div key={i} className="flex gap-2 items-center">
                <Input
                  size="sm"
                  variant="bordered"
                  value={c}
                  onValueChange={(v) => handlePatchCriterion(i, v)}
                  placeholder={`Criterio ${i + 1}`}
                  aria-label={`Criterio ${i + 1}`}
                />
                <Button
                  size="sm"
                  variant="light"
                  isIconOnly
                  aria-label={`Quitar criterio ${i + 1}`}
                  onPress={() => handleRemoveCriterion(i)}
                  isDisabled={f.acceptance_criteria.length <= 1}
                >
                  <X size={12} />
                </Button>
              </div>
            ))}
          </div>
        </div>

        {f.scope_type === "frontend_project" && isMixed && (
          <div className="space-y-2 border-t border-divider pt-3">
            <label className="text-xs font-medium text-default-700">
              Depende de (features backend del mismo grupo)
              {errorSet.has("fe_deps_missing") && (
                <span className="text-danger ml-1">
                  · requerido en drafts mixtos
                </span>
              )}
            </label>
            {depsCandidates.length === 0 ? (
              <p className="text-xs text-default-500">
                Agregá una feature backend en el mismo draft para vincular deps.
              </p>
            ) : (
              <Select
                size="sm"
                variant="bordered"
                selectionMode="multiple"
                labelPlacement="outside"
                aria-label="Dependencias backend"
                selectedKeys={new Set(f.depends_on)}
                onSelectionChange={(keys) =>
                  onPatch({
                    depends_on: Array.from(keys as Set<string>),
                    no_depende_de_be: false,
                  })
                }
                isDisabled={f.no_depende_de_be}
              >
                {depsCandidates.map((c, i) => (
                  <SelectItem key={c.id} textValue={c.title || `F${i + 1}`}>
                    {c.scope_id || "(sin backend)"}: {c.title || "(sin título)"}
                  </SelectItem>
                ))}
              </Select>
            )}
            <Checkbox
              size="sm"
              isSelected={f.no_depende_de_be}
              onValueChange={(v) =>
                onPatch({
                  no_depende_de_be: v,
                  depends_on: v ? [] : f.depends_on,
                })
              }
            >
              <span className="text-xs">
                Esta feature FE no depende de ningún BE del grupo
              </span>
            </Checkbox>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
