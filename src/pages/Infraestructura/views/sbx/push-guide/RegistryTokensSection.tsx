import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, KeyRound, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  deleteRegistryToken,
  getRegistryTokens,
  postRegistryToken,
} from "../../../../../api/managementClient";
import type {
  RegistryToken,
  RegistryTokenMintResponse,
} from "../../../../../api/types";
import { ApiErrorMessage } from "../../../../../components/ApiErrorMessage";
import { CopyButton } from "../../../../../components/CopyButton";

export interface RegistryTokensSectionProps {
  /** Email del user autenticado para prellenar el docker login command
   *  de la respuesta del mint. */
  userEmail: string;
  registryHost: string;
  /** Si `true`, arranca colapsada (default `false` — abierta en la guía
   *  cuando el user no tiene tokens). */
  defaultCollapsed?: boolean;
}

type ModalView =
  | null
  | { kind: "mint" }
  | { kind: "reveal"; response: RegistryTokenMintResponse }
  | { kind: "revoke"; token: RegistryToken };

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

/** Sub-sección "Gestioná tus tokens" del `FeRegistryPushGuide`. Mint /
 *  list / revoke inline sin salir del modal padre. Errores inline con
 *  `ApiErrorMessage` (sin toasts). Reutiliza queryKey
 *  `["getRegistryTokens"]` — dedup con `Profile/RegistryTokensSection`. */
export function RegistryTokensSection({
  userEmail,
  registryHost,
  defaultCollapsed = false,
}: RegistryTokensSectionProps) {
  const qc = useQueryClient();
  const [modal, setModal] = useState<ModalView>(null);
  const [newLabel, setNewLabel] = useState("");
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  const listQuery = useQuery({
    queryKey: ["getRegistryTokens"],
    queryFn: async () =>
      (await getRegistryTokens()).filter((t) => !t.revoked),
    staleTime: 30_000,
  });

  const mintMutation = useMutation({
    mutationFn: async (label: string) => {
      const body = label.trim() ? { label: label.trim() } : {};
      return postRegistryToken(body);
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["getRegistryTokens"] });
      setModal({ kind: "reveal", response: data });
      setNewLabel("");
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: number) => deleteRegistryToken(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getRegistryTokens"] });
      setModal(null);
    },
  });

  const tokens = listQuery.data ?? [];
  const hasTokens = tokens.length > 0;

  return (
    <section className="space-y-2">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        aria-expanded={!collapsed}
        aria-controls="registry-tokens-body"
        className="flex items-center justify-between w-full text-left"
      >
        <div className="flex items-center gap-2">
          <KeyRound size={14} className="text-default-500" />
          <span className="text-xs font-semibold text-default-700 uppercase tracking-wide">
            Gestioná tus tokens
          </span>
          {listQuery.isSuccess && (
            <Chip size="sm" variant="flat" color={hasTokens ? "success" : "default"}>
              {tokens.length} activo{tokens.length === 1 ? "" : "s"}
            </Chip>
          )}
        </div>
        <span className="text-xs text-default-500">
          {collapsed ? "expandir" : "colapsar"}
        </span>
      </button>

      {!collapsed && (
        <div id="registry-tokens-body" className="space-y-3">
          {listQuery.isError && <ApiErrorMessage error={listQuery.error} />}

          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-default-500">
              El plano se muestra una sola vez, al generarlo. Revocá los que ya
              no uses.
            </p>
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
              Mintear token
            </Button>
          </div>

          {listQuery.isLoading ? (
            <div className="flex items-center gap-2 py-2">
              <Spinner size="sm" />
              <span className="text-xs text-default-500">Cargando tokens…</span>
            </div>
          ) : tokens.length === 0 ? (
            <div className="rounded-md border border-dashed border-divider p-3 text-center">
              <p className="text-xs text-default-500">
                Todavía no generaste ningún token. Minteá uno para hacer{" "}
                <code>docker login</code>.
              </p>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {tokens.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-2 border border-default-200 rounded-md px-3 py-2 bg-content1"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {t.label ? (
                        <span className="text-sm text-foreground truncate">
                          {t.label}
                        </span>
                      ) : (
                        <span className="text-sm text-default-400 italic">
                          Sin etiqueta
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-default-500 truncate">
                      Creado {formatDate(t.created_at)} · Último uso{" "}
                      {formatDate(t.last_used_at)}
                    </p>
                  </div>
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
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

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
        userEmail={userEmail}
        registryHost={registryHost}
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
    </section>
  );
}

function MintModal({
  isOpen,
  label,
  onLabelChange,
  isPending,
  error,
  onCancel,
  onConfirm,
}: {
  isOpen: boolean;
  label: string;
  onLabelChange: (v: string) => void;
  isPending: boolean;
  error: unknown;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      isDismissable={!isPending}
      hideCloseButton={isPending}
    >
      <ModalContent>
        <ModalHeader>Mintear nuevo token</ModalHeader>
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
            Mintear
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function RevealModal({
  isOpen,
  response,
  userEmail,
  registryHost,
  onClose,
}: {
  isOpen: boolean;
  response: RegistryTokenMintResponse | null;
  userEmail: string;
  registryHost: string;
  onClose: () => void;
}) {
  const token = response?.token ?? "";
  const loginCmd = token
    ? `docker login ${registryHost} -u ${userEmail} -p ${token}`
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
            <AlertTriangle
              size={16}
              className="text-warning shrink-0 mt-0.5"
            />
            <div className="space-y-1">
              <p className="text-sm text-warning-700 font-medium">
                Copialo ahora — el plano no se vuelve a mostrar
              </p>
              <p className="text-xs text-default-600">
                Si lo perdés, minteá otro y revocá el viejo desde la lista.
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
          </section>

          {response?.label && (
            <p className="text-xs text-default-500">
              Etiqueta: <Chip size="sm" variant="flat">{response.label}</Chip>
            </p>
          )}
        </ModalBody>
        <ModalFooter>
          <Button size="sm" color="primary" variant="flat" onPress={onClose}>
            Listo
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function RevokeModal({
  isOpen,
  token,
  isPending,
  error,
  onCancel,
  onConfirm,
}: {
  isOpen: boolean;
  token: RegistryToken | null;
  isPending: boolean;
  error: unknown;
  onCancel: () => void;
  onConfirm: () => void;
}) {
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
              <Chip size="sm" variant="flat">
                {token.label}
              </Chip>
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
