import { useState } from "react";
import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import { Input } from "@heroui/input";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { Switch } from "@heroui/switch";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import {
  useMutation, useQuery, useQueryClient,
} from "@tanstack/react-query";
import { Plus, Trash2, UserMinus, UserPlus2 } from "lucide-react";
import { mcp } from "../api/managementClient";
import { useCapabilities } from "../api/capabilities";
import { SCOPE_TYPE_LABELS } from "../api/labels";
import { teamKindLabel, useTeamKinds } from "../api/teamKinds";
import {
  Membership, ScopeType, Team, TeamKind, VALID_SCOPE_TYPES,
} from "../api/types";
import { LocalDevAutocomplete } from "../components/LocalDevAutocomplete";
import { ScopeIdPicker } from "../components/ScopeIdPicker";

// ---- State + classNames ---------------------------------------------

type ModalView = "create" | "detail" | null;

interface PageState {
  modalView: ModalView;
  selectedSlug: string | null;
  filterKind: string;  // "" = sin filtro
}

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3",
  tr: "border-b border-default-200 last:border-b-0",
};

// ---- Página principal -----------------------------------------------

export function TeamsPage() {
  // Regla 6: filtros + modales en un único useState.
  const [state, setState] = useState<PageState>({
    modalView: null, selectedSlug: null, filterKind: "",
  });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  // Catálogo data-driven de kinds (Fase 4 plan_teams_kinds_dinamicos).
  const { data: kinds } = useTeamKinds();

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex items-center justify-between flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Teams</h1>
          <p className="text-sm text-default-500 mt-1">
            Roles del equipo + members por scope. Los tipos se administran
            en Configuración.
          </p>
        </div>
        <Button
          size="sm"
          color="primary"
          variant="flat"
          startContent={<Plus size={16} />}
          onPress={() => setKey("modalView", "create")}
        >
          Crear team
        </Button>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <Select
            size="sm"
            variant="bordered"
            label="Filtrar por tipo"
            className="max-w-xs flex-shrink-0"
            selectedKeys={new Set([state.filterKind])}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as string | undefined;
              setKey("filterKind", k ?? "");
            }}
            aria-label="Filtro de tipo del team"
          >
            <>
              <SelectItem key="">Todos los tipos</SelectItem>
              {(kinds ?? []).map((k) => (
                <SelectItem key={k.slug}>{k.name}</SelectItem>
              ))}
            </>
          </Select>

          <div className="flex-1 min-h-0 overflow-y-auto">
            <TeamsTable
              kind={state.filterKind}
              kinds={kinds}
              onSelectSlug={(slug) =>
                setState((p) => ({ ...p, modalView: "detail", selectedSlug: slug }))}
            />
          </div>
        </CardBody>
      </Card>

      <CreateTeamModal
        isOpen={state.modalView === "create"}
        onClose={() => setKey("modalView", null)}
      />

      <TeamDetailModal
        slug={state.modalView === "detail" ? state.selectedSlug : null}
        onClose={() => setState((p) => ({ ...p, modalView: null, selectedSlug: null }))}
      />
    </div>
  );
}

// ---- Tabla de teams -------------------------------------------------

function TeamsTable({
  kind, kinds, onSelectSlug,
}: {
  kind: string;
  kinds: TeamKind[] | undefined;
  onSelectSlug: (slug: string) => void;
}) {
  // Regla 5: useQuery inline.
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarTeams", kind || "all"],
    queryFn: async () => (
      await mcp.get<Team[]>("/api/management/teams", {
        params: kind ? { kind } : undefined,
      })
    ).data,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando teams…" />;
  if (error) {
    return (
      <Chip size="sm" color="danger" variant="flat">
        Error: {String(error)}
      </Chip>
    );
  }

  // Regla 13: defensa.
  const teams: Team[] = (data ?? []).filter(Boolean);
  if (teams.length === 0) {
    return (
      <p className="text-default-500 mt-2">
        No hay teams registrados para este filtro.
      </p>
    );
  }

  return (
    <Table
      aria-label="Teams"
      removeWrapper
      classNames={TABLE_CLASS_NAMES}
      selectionMode="single"
      onRowAction={(key) => onSelectSlug(String(key))}
    >
      <TableHeader>
        <TableColumn>Slug</TableColumn>
        <TableColumn>Nombre</TableColumn>
        <TableColumn>Tipo</TableColumn>
        <TableColumn>Members</TableColumn>
        <TableColumn>Default capabilities</TableColumn>
      </TableHeader>
      <TableBody>
        {teams.map((t) => (
          <TableRow key={t.slug} className="cursor-pointer">
            <TableCell>
              <code className="text-xs text-foreground">{t.slug}</code>
            </TableCell>
            <TableCell>{t.name ?? "—"}</TableCell>
            <TableCell>
              <Tooltip content={`slug: ${t.kind}`} placement="top">
                <Chip size="sm" variant="flat" color="default">
                  {teamKindLabel(kinds, t.kind)}
                </Chip>
              </Tooltip>
            </TableCell>
            <TableCell>
              <Chip size="sm" variant="flat" color="primary">
                {t.member_count ?? 0}
              </Chip>
            </TableCell>
            <TableCell>
              {(t.default_capabilities ?? []).length === 0 ? (
                <span className="text-default-400 text-xs">—</span>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {(t.default_capabilities ?? []).filter(Boolean).map((c) => (
                    <Chip key={c} size="sm" variant="flat">{c}</Chip>
                  ))}
                </div>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

// ---- Modal: crear team ----------------------------------------------

interface CreateTeamForm {
  kind: string;
  name: string;
  extra_capabilities: Set<string>;
}

const EMPTY_FORM: CreateTeamForm = {
  kind: "", name: "", extra_capabilities: new Set(),
};

/** Convierte un display-name en un slug seguro (kebab-case ASCII).
 *  El slug es PK del team_role; se autoderiva del nombre para no obligar
 *  al admin a pensar en identificadores internos. */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")  // quitar diacríticos
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function CreateTeamModal({
  isOpen, onClose,
}: { isOpen: boolean; onClose: () => void }) {
  const [form, setForm] = useState<CreateTeamForm>(EMPTY_FORM);
  const setField = <K extends keyof CreateTeamForm>(k: K, v: CreateTeamForm[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  const qc = useQueryClient();
  const { data: kinds } = useTeamKinds();
  const { data: capabilities } = useCapabilities();

  const selectedKind: TeamKind | undefined =
    (kinds ?? []).find((k) => k.slug === form.kind);
  const inheritedCapsSet = new Set(selectedKind?.default_capabilities ?? []);
  const derivedSlug = slugify(form.name);

  const create = useMutation({
    mutationFn: async (body: {
      slug: string; kind: string; name: string;
      default_capabilities: string[] | null;
    }) => (await mcp.post<Team>("/api/management/teams", body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarTeams"] });
      setForm(EMPTY_FORM);
      onClose();
    },
  });

  const submit = () => {
    const extras = Array.from(form.extra_capabilities);
    create.mutate({
      slug: derivedSlug,
      kind: form.kind,
      name: form.name.trim(),
      default_capabilities: extras.length > 0 ? extras : null,
    });
  };

  const canSubmit = derivedSlug.length > 0 && form.kind && !create.isPending;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => { setForm(EMPTY_FORM); onClose(); }}
      size="lg"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader>Crear team</ModalHeader>
        <ModalBody className="space-y-3">
          <Input
            size="sm"
            variant="bordered"
            label="Nombre"
            description={
              derivedSlug
                ? `ID interno autoderivado: ${derivedSlug}`
                : "Display name del team. El ID interno se genera automáticamente."
            }
            value={form.name}
            onValueChange={(v) => setField("name", v)}
            isRequired
          />
          <Select
            size="sm"
            variant="bordered"
            label="Tipo"
            description="Determina las capabilities heredadas por cada miembro. Se administra en Configuración."
            selectedKeys={form.kind ? new Set([form.kind]) : new Set()}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as string | undefined;
              if (k) setField("kind", k);
            }}
            isRequired
          >
            {(kinds ?? []).map((k) => (
              <SelectItem key={k.slug} textValue={k.name}>
                <div className="flex flex-col">
                  <span>{k.name}</span>
                  <span className="text-xs text-default-400">{k.slug}</span>
                </div>
              </SelectItem>
            ))}
          </Select>
          {selectedKind && (
            <div className="bg-default-50 dark:bg-default-100 rounded-md p-3 space-y-2">
              {selectedKind.description_md && (
                <p className="text-xs text-default-600">
                  {selectedKind.description_md}
                </p>
              )}
              <div>
                <p className="text-xs text-default-500 mb-1">
                  Capabilities heredadas del tipo ({selectedKind.default_capabilities.length})
                </p>
                {selectedKind.default_capabilities.length === 0 ? (
                  <span className="text-xs text-default-400">
                    Ninguna — sólo capabilities adicionales o grants directos.
                  </span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {selectedKind.default_capabilities.map((c) => (
                      <Chip key={c} size="sm" variant="flat">{c}</Chip>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          <Select
            size="sm"
            variant="bordered"
            label="Capabilities adicionales"
            description="Capabilities extra que tendrán los miembros de este team específico, además de las heredadas del tipo. Opcional."
            selectionMode="multiple"
            selectedKeys={form.extra_capabilities}
            onSelectionChange={(keys) => {
              const next = new Set<string>();
              for (const k of keys as Iterable<string>) {
                if (!inheritedCapsSet.has(k)) next.add(k);
              }
              setField("extra_capabilities", next);
            }}
            renderValue={(items) => (
              <div className="flex flex-wrap gap-1">
                {items.map((it) => (
                  <Chip key={String(it.key)} size="sm" variant="flat">
                    {String(it.key)}
                  </Chip>
                ))}
              </div>
            )}
          >
            {(capabilities ?? []).map((c) => {
              const inherited = inheritedCapsSet.has(c.slug);
              return (
                <SelectItem
                  key={c.slug}
                  textValue={c.slug}
                  isReadOnly={inherited}
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span>{c.slug}</span>
                      {inherited && (
                        <Chip size="sm" variant="flat" color="default">
                          ya heredada
                        </Chip>
                      )}
                    </div>
                    <span className="text-xs text-default-400">{c.description}</span>
                  </div>
                </SelectItem>
              );
            })}
          </Select>
          {create.isError && (
            <Chip size="sm" color="danger" variant="flat">
              Error: {String((create.error as Error)?.message || create.error)}
            </Chip>
          )}
        </ModalBody>
        <ModalFooter>
          <Button size="sm" variant="light" onPress={onClose}>
            Cancelar
          </Button>
          <Button
            size="sm"
            color="primary"
            isDisabled={!canSubmit}
            isLoading={create.isPending}
            onPress={submit}
          >
            Crear
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ---- Modal: detail + members ----------------------------------------

interface AddMemberForm {
  dev_email: string;
  scope_type: string;
  /** Multi: una membership se crea por cada scope_id elegido. Para
   *  scope_type=global queda fijo `["*"]`; para cross queda 0 o 1. */
  scope_ids: string[];
}

const EMPTY_MEMBER: AddMemberForm = {
  dev_email: "", scope_type: "service", scope_ids: [],
};

function TeamDetailModal({
  slug, onClose,
}: { slug: string | null; onClose: () => void }) {
  const isOpen = slug !== null;
  const qc = useQueryClient();
  const { data: kinds } = useTeamKinds();

  const { data: team } = useQuery({
    queryKey: ["getTeam", slug],
    queryFn: async () => (
      await mcp.get<Team>(`/api/management/teams/${slug}`)
    ).data,
    enabled: !!slug,
  });
  const { data: members, isLoading: loadingMembers } = useQuery({
    queryKey: ["getListarTeamMembers", slug],
    queryFn: async () => (
      await mcp.get<Membership[]>(`/api/management/teams/${slug}/members`)
    ).data,
    enabled: !!slug,
  });

  const [memberForm, setMemberForm] = useState<AddMemberForm>(EMPTY_MEMBER);
  const setMField = <K extends keyof AddMemberForm>(k: K, v: AddMemberForm[K]) =>
    setMemberForm((p) => ({ ...p, [k]: v }));
  const [forceDelete, setForceDelete] = useState(false);

  // Fan-out: 1 dev × N scopes = N memberships paralelas. El backend
  // hace dedup por la UNIQUE constraint, así que los duplicados ya
  // existentes vuelven con conflict y el FE los mostraría —
  // promise.allSettled separa éxitos y duplicados sin abortar.
  // Fan-out: 1 dev × N scopes = N memberships paralelas. El backend
  // hace dedup por la UNIQUE constraint, así que los duplicados ya
  // existentes vuelven con conflict y el FE los mostraría —
  // promise.allSettled separa éxitos y fallos sin abortar el batch.
  const addMember = useMutation({
    mutationFn: async (body: AddMemberForm) => {
      type CallResult = { scope_id: string; ok: boolean; error?: unknown };
      const results = await Promise.allSettled(
        body.scope_ids.map((scope_id): Promise<CallResult> =>
          mcp.post(`/api/management/teams/${slug}/members`, {
            dev_email: body.dev_email,
            scope_type: body.scope_type,
            scope_id,
          }).then(() => ({ scope_id, ok: true }))
            .catch((err: unknown) => ({ scope_id, ok: false, error: err })),
        ),
      );
      const flat: CallResult[] = results.map((r) =>
        r.status === "fulfilled" ? r.value : { scope_id: "?", ok: false, error: r.reason },
      );
      const failed = flat.filter((x) => !x.ok);
      if (failed.length === flat.length && flat.length > 0) {
        throw failed[0].error ?? new Error("add_member_failed");
      }
      return { added: flat.filter((x) => x.ok).length, total: flat.length };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarTeamMembers", slug] });
      qc.invalidateQueries({ queryKey: ["getListarTeams"] });
      setMemberForm(EMPTY_MEMBER);
    },
  });

  const removeMember = useMutation({
    mutationFn: async (m: Membership) => (
      await mcp.delete(
        `/api/management/teams/${slug}/members/${m.dev.id}`,
        { params: { scope_type: m.scope_type, scope_id: m.scope_id } },
      )
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarTeamMembers", slug] });
      qc.invalidateQueries({ queryKey: ["getListarTeams"] });
    },
  });

  const deleteTeam = useMutation({
    mutationFn: async () => (
      await mcp.delete(`/api/management/teams/${slug}`, {
        params: forceDelete ? { force: "true" } : undefined,
      })
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarTeams"] });
      onClose();
    },
  });

  const memberRows: Membership[] = (members ?? []).filter(Boolean);
  const memberCount = memberRows.length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => { setMemberForm(EMPTY_MEMBER); setForceDelete(false); onClose(); }}
      size="3xl"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>{team?.name ?? slug ?? "—"}</span>
          <div className="flex items-center gap-2">
            <Tooltip content={`slug: ${team?.kind ?? "—"}`} placement="top">
              <Chip size="sm" variant="flat">
                {teamKindLabel(kinds, team?.kind ?? "")}
              </Chip>
            </Tooltip>
            <code className="text-xs text-default-500">{slug}</code>
            <Chip size="sm" color="primary" variant="flat">
              {memberCount} member{memberCount === 1 ? "" : "s"}
            </Chip>
          </div>
        </ModalHeader>
        <ModalBody className="space-y-4">

          {/* Default capabilities */}
          {team?.default_capabilities && team.default_capabilities.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-default-500 uppercase mb-1">
                Default capabilities
              </p>
              <div className="flex flex-wrap gap-1">
                {team.default_capabilities.filter(Boolean).map((c) => (
                  <Chip key={c} size="sm" variant="flat">{c}</Chip>
                ))}
              </div>
            </div>
          )}

          <Divider />

          {/* Members table */}
          <div>
            <p className="text-xs font-semibold text-default-500 uppercase mb-2">
              Members
            </p>
            {loadingMembers ? (
              <Spinner size="sm" label="Cargando members…" />
            ) : memberRows.length === 0 ? (
              <p className="text-default-500 text-sm">
                No hay members en este team todavía.
              </p>
            ) : (
              <Table
                aria-label="Members del team"
                removeWrapper
                classNames={TABLE_CLASS_NAMES}
              >
                <TableHeader>
                  <TableColumn>Dev</TableColumn>
                  <TableColumn>Scope</TableColumn>
                  <TableColumn>Acción</TableColumn>
                </TableHeader>
                <TableBody>
                  {memberRows.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>
                        <div>
                          <p className="text-sm font-medium">{m.dev?.name ?? "—"}</p>
                          <p className="text-xs text-default-500">{m.dev?.email ?? "—"}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <code className="text-xs">
                          {m.scope_type}:{m.scope_id}
                        </code>
                      </TableCell>
                      <TableCell>
                        <Tooltip content="Quitar del team en este scope" placement="left">
                          <Button
                            isIconOnly
                            size="sm"
                            radius="full"
                            variant="flat"
                            color="danger"
                            isLoading={
                              removeMember.isPending &&
                              removeMember.variables?.id === m.id
                            }
                            aria-label="Quitar member"
                            onPress={() => removeMember.mutate(m)}
                          >
                            <UserMinus size={16} />
                          </Button>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>

          <Divider />

          {/* Add member form */}
          <div className="space-y-3">
            <p className="text-xs font-semibold text-default-500 uppercase">
              Agregar member
            </p>
            <p className="text-xs text-default-500">
              El member debe ser un dev habilitado del MCP. Si no aparece en el listado,
              primero pre-aprobalo en la sección Devs.
            </p>
            <LocalDevAutocomplete
              value={memberForm.dev_email}
              onChange={(email) => setMField("dev_email", email)}
              isRequired
            />
            <Select
              size="sm"
              variant="bordered"
              label="Tipo de scope"
              description={
                SCOPE_TYPE_LABELS[memberForm.scope_type as ScopeType]?.description
                ?? "Sobre qué tipo de recurso opera el miembro."
              }
              selectedKeys={new Set([memberForm.scope_type])}
              onSelectionChange={(keys) => {
                const k = Array.from(keys)[0] as string | undefined;
                if (k) {
                  setMField("scope_type", k);
                  // Reset scope_ids al cambiar de tipo (catálogos no se cruzan).
                  setMField("scope_ids", k === "global" ? ["*"] : []);
                }
              }}
            >
              {VALID_SCOPE_TYPES.map((s) => (
                <SelectItem key={s} textValue={SCOPE_TYPE_LABELS[s].label}>
                  <div className="flex flex-col">
                    <span>{SCOPE_TYPE_LABELS[s].label}</span>
                    <span className="text-xs text-default-400">{s}</span>
                  </div>
                </SelectItem>
              ))}
            </Select>
            <ScopeIdPicker
              scopeType={memberForm.scope_type}
              value={memberForm.scope_ids}
              onChange={(ids) => setMField("scope_ids", ids)}
            />
            <div className="flex items-center justify-between">
              <p className="text-xs text-default-500">
                {memberForm.scope_ids.length > 1
                  ? `Se crearán ${memberForm.scope_ids.length} memberships (una por scope).`
                  : memberForm.scope_ids.length === 1
                    ? "Se creará 1 membership."
                    : ""}
              </p>
              <Button
                size="sm"
                color="primary"
                variant="flat"
                startContent={<UserPlus2 size={16} />}
                isDisabled={
                  !memberForm.dev_email ||
                  memberForm.scope_ids.length === 0 ||
                  addMember.isPending
                }
                isLoading={addMember.isPending}
                onPress={() => addMember.mutate(memberForm)}
              >
                Agregar
              </Button>
            </div>
            {addMember.isError && (
              <Chip size="sm" color="danger" variant="flat">
                Error: {String((addMember.error as Error)?.message || addMember.error)}
              </Chip>
            )}
          </div>

          <Divider />

          {/* Delete team */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Tooltip
                content={memberCount > 0
                  ? `force=true es obligatorio porque hay ${memberCount} member(s). Sin force, el server rechaza la deleción.`
                  : "force no es necesario si el team no tiene members."}
              >
                <div>
                  <Switch
                    size="sm"
                    isSelected={forceDelete}
                    onValueChange={setForceDelete}
                  >
                    <span className="text-xs">force=true</span>
                  </Switch>
                </div>
              </Tooltip>
            </div>
            <Button
              size="sm"
              color="danger"
              variant="flat"
              startContent={<Trash2 size={16} />}
              isLoading={deleteTeam.isPending}
              onPress={() => deleteTeam.mutate()}
            >
              Eliminar team
            </Button>
          </div>
          {deleteTeam.isError && (
            <Chip size="sm" color="danger" variant="flat">
              Error: {String((deleteTeam.error as Error)?.message || deleteTeam.error)}
            </Chip>
          )}
        </ModalBody>
        <ModalFooter>
          <Button size="sm" variant="light" onPress={onClose}>
            Cerrar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

