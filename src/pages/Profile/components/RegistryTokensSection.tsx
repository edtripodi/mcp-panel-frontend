import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import { Input } from "@heroui/input";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "@heroui/table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, KeyRound, Plus, Terminal, Trash2 } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  RegistryToken,
  RegistryTokenMintResponse,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { CopyButton } from "../../../components/CopyButton";
import { useWorkspace } from "../../../contexts/WorkspaceContext";

const REGISTRY_HOST = "registry.indetec.com.ar";

type ModalView =
  | null
  | { kind: "mint" }
  | { kind: "reveal"; response: RegistryTokenMintResponse }
  | { kind: "revoke"; token: RegistryToken };

function normalizeList(raw: unknown): RegistryToken[] {
  if (Array.isArray(raw)) return raw as RegistryToken[];
  const obj = raw as { items?: unknown; tokens?: unknown } | null;
  if (obj) {
    if (Array.isArray(obj.items)) return obj.items as RegistryToken[];
    if (Array.isArray(obj.tokens)) return obj.tokens as RegistryToken[];
  }
  return [];
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Nunca";
  try {
    return new Date(iso).toLocaleString("es-AR", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return "Fecha no disponible";
  }
}

export function RegistryTokensSection() {
  const qc = useQueryClient();
  const { me } = useWorkspace();
  const [modal, setModal] = useState<ModalView>(null);
  const [newLabel, setNewLabel] = useState("");

  const listQuery = useQuery({
    queryKey: ["getRegistryTokens"],
    queryFn: async () => {
      const resp = await mcp.get("/api/management/registry/token");
      return normalizeList(resp.data).filter((t) => !t.revoked);
    },
    staleTime: 30_000,
  });

  const mintMutation = useMutation({
    mutationFn: async (label: string) => {
      const body = label.trim() ? { label: label.trim() } : {};
      const resp = await mcp.post<RegistryTokenMintResponse>(
        "/api/management/registry/token",
        body,
      );
      return resp.data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["getRegistryTokens"] });
      setModal({ kind: "reveal", response: data });
      setNewLabel("");
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async (id: number) => {
      await mcp.delete(`/api/management/registry/token/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getRegistryTokens"] });
      setModal(null);
    },
  });

  const tokens = listQuery.data ?? [];

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-1">
        <div className="flex items-center gap-2">
          <KeyRound size={18} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Tokens de registry
          </h2>
        </div>
        <p className="text-xs text-default-500">
          Credenciales long-lived que usás como password del{" "}
          <code className="text-foreground">docker login</code> contra{" "}
          <code className="text-foreground">{REGISTRY_HOST}</code>. El bearer
          SSO no sirve para eso (expira en horas).
        </p>
      </CardHeader>
      <CardBody className="gap-4">
        <UsageHelp email={me.email ?? "<tu-email>"} />

        <Divider />

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="text-sm font-medium text-foreground">Mis tokens</h3>
            <p className="text-xs text-default-500">
              Cada token es tuyo y revocable individualmente. El plano se
              muestra una sola vez, al generarlo.
            </p>
          </div>
          <Button
            size="sm"
            color="primary"
            variant="flat"
            startContent={<Plus size={14} />}
            onPress={() => {
              setNewLabel("");
              mintMutation.reset();
              setModal({ kind: "mint" });
            }}
          >
            Generar token
          </Button>
        </div>

        {listQuery.isLoading ? (
          <Spinner size="sm" label="Cargando tokens…" />
        ) : listQuery.isError ? (
          <ApiErrorMessage error={listQuery.error} />
        ) : tokens.length === 0 ? (
          <EmptyState />
        ) : (
          <Table
            aria-label="Tokens de registry"
            removeWrapper
            classNames={{
              th:
                "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
                "font-semibold uppercase text-xs tracking-wide",
              td: "text-left py-2",
              tr: "border-b border-default-200 last:border-b-0",
            }}
          >
            <TableHeader>
              <TableColumn>Label</TableColumn>
              <TableColumn>Creado</TableColumn>
              <TableColumn>Último uso</TableColumn>
              <TableColumn aria-label="Acciones">{""}</TableColumn>
            </TableHeader>
            <TableBody items={tokens.filter(Boolean)}>
              {(t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    {t.label ? (
                      <span className="text-sm text-foreground">{t.label}</span>
                    ) : (
                      <span className="text-sm text-default-400 italic">
                        Sin etiqueta
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-default-600">
                      {formatDate(t.created_at)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-default-600">
                      {formatDate(t.last_used_at)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="light"
                      color="danger"
                      isIconOnly
                      aria-label={`Revocar token ${t.label ?? t.id}`}
                      onPress={() => {
                        revokeMutation.reset();
                        setModal({ kind: "revoke", token: t });
                      }}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </CardBody>

      <MintModal
        isOpen={modal?.kind === "mint"}
        label={newLabel}
        onLabelChange={setNewLabel}
        isPending={mintMutation.isPending}
        error={mintMutation.error}
        onCancel={() => setModal(null)}
        onConfirm={() => mintMutation.mutate(newLabel)}
      />

      <RevealModal
        isOpen={modal?.kind === "reveal"}
        response={modal?.kind === "reveal" ? modal.response : null}
        email={me.email ?? "<tu-email>"}
        onClose={() => setModal(null)}
      />

      <RevokeModal
        isOpen={modal?.kind === "revoke"}
        token={modal?.kind === "revoke" ? modal.token : null}
        isPending={revokeMutation.isPending}
        error={revokeMutation.error}
        onCancel={() => setModal(null)}
        onConfirm={() => {
          if (modal?.kind === "revoke") revokeMutation.mutate(modal.token.id);
        }}
      />
    </Card>
  );
}

function UsageHelp({ email }: { email: string }) {
  const loginCmd =
    `docker login ${REGISTRY_HOST} -u ${email} -p <token>`;
  const pushCmd =
    `docker push ${REGISTRY_HOST}/<fp_slug>_<componente>:<ver>`;
  return (
    <section className="rounded-md border border-divider bg-default-50 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <Terminal size={14} className="text-default-500" />
        <p className="text-sm font-medium text-foreground">
          Cómo usarlo
        </p>
      </div>
      <ol className="text-xs text-default-600 space-y-1 list-decimal pl-5">
        <li>Generá un token y guardá el plano (se muestra una sola vez).</li>
        <li>
          Login desde tu máquina:
          <CmdBlock cmd={loginCmd} />
        </li>
        <li>
          Tag + push de la imagen (el prefijo debe ser el slug real de tu
          <code className="mx-1 text-foreground">frontend_project</code>, ej.{" "}
          <code className="text-foreground">mcp_admin_panel</code>):
          <CmdBlock cmd={pushCmd} />
        </li>
      </ol>
      <p className="text-xs text-default-400 border-l-2 border-default-200 pl-2 leading-relaxed">
        El push requiere ser miembro del <code>frontend_project</code>. Se
        conservan los 5 tags más nuevos por repo — los viejos se limpian
        automáticamente.
      </p>
    </section>
  );
}

function CmdBlock({ cmd }: { cmd: string }) {
  return (
    <div className="mt-1 flex items-center gap-2 rounded bg-content1 border border-divider px-2 py-1.5">
      <code className="text-xs text-foreground flex-1 truncate">{cmd}</code>
      <CopyButton
        text={cmd}
        ariaLabel="Copiar comando"
        variant="light"
      />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-md border border-dashed border-divider p-4 text-center">
      <p className="text-sm text-default-500">
        Todavía no generaste ningún token.
      </p>
      <p className="text-xs text-default-400 mt-1">
        Generá uno para hacer <code>docker login</code> contra el registry.
      </p>
    </div>
  );
}

interface MintModalProps {
  isOpen: boolean;
  label: string;
  onLabelChange: (v: string) => void;
  isPending: boolean;
  error: unknown;
  onCancel: () => void;
  onConfirm: () => void;
}

function MintModal({
  isOpen,
  label,
  onLabelChange,
  isPending,
  error,
  onCancel,
  onConfirm,
}: MintModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      isDismissable={!isPending}
      hideCloseButton={isPending}
    >
      <ModalContent>
        <ModalHeader>Generar nuevo token</ModalHeader>
        <ModalBody className="gap-3">
          <p className="text-sm text-default-600">
            Poné una etiqueta que te ayude a identificar de dónde lo vas a usar
            (ej. "laptop", "torre-casa"). Es opcional.
          </p>
          <Input
            size="sm"
            variant="bordered"
            label="Etiqueta"
            placeholder="laptop"
            value={label}
            onValueChange={onLabelChange}
            isDisabled={isPending}
            autoFocus
          />
          {!!error && <ApiErrorMessage error={error} />}
        </ModalBody>
        <ModalFooter>
          <Button
            size="sm"
            variant="light"
            onPress={onCancel}
            isDisabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            color="primary"
            variant="flat"
            isLoading={isPending}
            onPress={onConfirm}
          >
            Generar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

interface RevealModalProps {
  isOpen: boolean;
  response: RegistryTokenMintResponse | null;
  email: string;
  onClose: () => void;
}

function RevealModal({
  isOpen,
  response,
  email,
  onClose,
}: RevealModalProps) {
  const token = response?.token ?? "";
  const loginCmd = token
    ? `docker login ${REGISTRY_HOST} -u ${email} -p ${token}`
    : "";
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      isDismissable={false}
      hideCloseButton
    >
      <ModalContent>
        <ModalHeader className="flex items-center gap-2">
          <KeyRound size={18} />
          Token generado
        </ModalHeader>
        <ModalBody className="gap-3">
          <div className="rounded-md border border-warning-200 bg-warning-50 p-3 flex gap-2">
            <AlertTriangle size={16} className="text-warning shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm text-warning-700 font-medium">
                Copialo ahora — el plano no se vuelve a mostrar
              </p>
              <p className="text-xs text-default-600">
                Si lo perdés, generá otro y revocá el viejo desde la tabla.
              </p>
            </div>
          </div>

          <section className="space-y-1">
            <p className="text-xs text-default-500">Token</p>
            <div className="flex items-center gap-2 rounded bg-content1 border border-divider px-2 py-1.5">
              <code className="text-xs text-foreground flex-1 break-all">
                {token || "Token no disponible"}
              </code>
              <CopyButton
                text={token}
                ariaLabel="Copiar token"
                variant="light"
              />
            </div>
          </section>

          <section className="space-y-1">
            <p className="text-xs text-default-500">Docker login listo</p>
            <div className="flex items-center gap-2 rounded bg-content1 border border-divider px-2 py-1.5">
              <code className="text-xs text-foreground flex-1 break-all">
                {loginCmd || "Comando no disponible"}
              </code>
              <CopyButton
                text={loginCmd}
                ariaLabel="Copiar comando de login"
                variant="light"
              />
            </div>
            {response?.usage && response.usage !== loginCmd && (
              <p className="text-xs text-default-400 mt-1">
                Sugerencia del servidor:{" "}
                <code className="text-foreground">{response.usage}</code>
              </p>
            )}
          </section>

          {response?.label && (
            <p className="text-xs text-default-500">
              Etiqueta: <Chip size="sm" variant="flat">{response.label}</Chip>
            </p>
          )}
        </ModalBody>
        <ModalFooter>
          <Button
            size="sm"
            color="primary"
            variant="flat"
            onPress={onClose}
          >
            Listo
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

interface RevokeModalProps {
  isOpen: boolean;
  token: RegistryToken | null;
  isPending: boolean;
  error: unknown;
  onCancel: () => void;
  onConfirm: () => void;
}

function RevokeModal({
  isOpen,
  token,
  isPending,
  error,
  onCancel,
  onConfirm,
}: RevokeModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      isDismissable={!isPending}
      hideCloseButton={isPending}
    >
      <ModalContent>
        <ModalHeader>Revocar token</ModalHeader>
        <ModalBody className="gap-3">
          <p className="text-sm text-default-600">
            Vas a revocar el token{" "}
            {token?.label ? (
              <Chip size="sm" variant="flat">{token.label}</Chip>
            ) : (
              <span className="italic text-default-400">sin etiqueta</span>
            )}
            . Cualquier máquina que lo haya usado va a perder el login.
          </p>
          {!!error && <ApiErrorMessage error={error} />}
        </ModalBody>
        <ModalFooter>
          <Button
            size="sm"
            variant="light"
            onPress={onCancel}
            isDisabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            color="danger"
            variant="flat"
            isLoading={isPending}
            onPress={onConfirm}
          >
            Revocar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
