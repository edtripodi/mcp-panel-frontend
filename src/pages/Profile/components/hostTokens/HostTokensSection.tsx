import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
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
import { AxiosError } from "axios";
import { Laptop, Plus, Terminal, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  deleteHostToken,
  getHostTokens,
  postHostToken,
} from "../../../../api/managementClient";
import type {
  HostToken,
  HostTokenMintRequest,
  HostTokenMintResponse,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { CopyButton } from "../../../../components/CopyButton";
import {
  expiryLabel,
  formatDate,
  isUnused,
  liveTokenCount,
} from "./formatHostToken";
import { MintHostTokenModal } from "./MintHostTokenModal";
import { RevealHostTokenModal } from "./RevealHostTokenModal";
import {
  RevokeHostTokenModal,
  type RevokeTarget,
} from "./RevokeHostTokenModal";

/** Estado del modal — discriminated union con un solo `<Modal>` por rol.
 *  Mismo pattern que `RegistryTokensSection`. El `revoke.token` es
 *  `RevokeTarget` (sólo `id + name`), así admite tanto una fila de la
 *  tabla como la `suggestion` del 409 `too_many_tokens` (Fase 5). */
type ModalView =
  | null
  | { kind: "mint" }
  | { kind: "reveal"; response: HostTokenMintResponse }
  | { kind: "revoke"; token: RevokeTarget };

/** Tab "Hosts" del `/profile`. Gestión self-service de host tokens: cada
 *  dev administra las credenciales de sus máquinas (Claude Code + hooks)
 *  contra el MCP. Reemplaza al login OAuth por sesión — un token por
 *  máquina, pegado con `mcp_login --token <T>`, TTL 180d, cap 5 por dev.
 *
 *  Modales (Mint / Reveal / Revoke) llegan en Fase 3-6 del plan #3435;
 *  esta fase deja el listado + estados en pie con los botones inertes.
 *  Sin `useAlert` — errores inline con `ApiErrorMessage` (peculiaridad §1
 *  del CLAUDE.md del repo). */
export function HostTokensSection() {
  const qc = useQueryClient();
  const [modal, setModal] = useState<ModalView>(null);

  const listQuery = useQuery({
    queryKey: ["getHostTokens"],
    queryFn: getHostTokens,
    staleTime: 30_000,
  });

  const tokens: HostToken[] = listQuery.data?.tokens ?? [];
  const maxPerDev = listQuery.data?.max_per_dev ?? 5;
  const defaultTtlDays = listQuery.data?.default_ttl_days ?? 180;
  const maxTtlDays = listQuery.data?.max_ttl_days ?? 180;
  const liveCount = liveTokenCount(tokens);
  const capReached = liveCount >= maxPerDev;

  const mintMutation = useMutation({
    mutationFn: (body: HostTokenMintRequest) => postHostToken(body),
    onSuccess: (data) => {
      // Invalidamos primero para que cuando el user cierre el Reveal la
      // tabla ya tenga el nuevo row — sin flash de "lista vieja".
      qc.invalidateQueries({ queryKey: ["getHostTokens"] });
      setModal({ kind: "reveal", response: data });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async (id: number) => {
      try {
        await deleteHostToken(id);
      } catch (e) {
        // 404 = ya estaba revocado (idempotencia hacia afuera del BE, ver
        // docstring del endpoint 3401). Un reintento del user tras un
        // timeout entra acá — no queremos mostrar un error espurio.
        if (e instanceof AxiosError && e.response?.status === 404) return;
        throw e;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getHostTokens"] });
      setModal(null);
    },
  });

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-1">
        <div className="flex items-center gap-2">
          <Laptop size={18} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Tokens de host
          </h2>
        </div>
        <p className="text-xs text-default-500">
          Credenciales de las máquinas donde corrés Claude Code y los hooks
          del MCP. Reemplazan al login por sesión: un token por máquina,
          pegado una vez con{" "}
          <code className="text-foreground">mcp_login --token &lt;T&gt;</code>
          .
        </p>
      </CardHeader>
      <CardBody className="gap-4">
        <UsageHelp />

        <Divider />

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="text-sm font-medium text-foreground">Mis hosts</h3>
            <p className="text-xs text-default-500">
              {listQuery.data
                ? `${liveCount} de ${maxPerDev} vivos. `
                : ""}
              El plano se muestra una sola vez, al emitir el token.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {capReached && (
              <Chip size="sm" color="warning" variant="flat">
                Llegaste al tope
              </Chip>
            )}
            <Button
              size="sm"
              color="primary"
              variant="flat"
              startContent={<Plus size={14} />}
              isDisabled={capReached || listQuery.isLoading}
              onPress={() => {
                mintMutation.reset();
                setModal({ kind: "mint" });
              }}
            >
              Emitir token
            </Button>
          </div>
        </div>

        {listQuery.isLoading ? (
          <Spinner size="sm" label="Cargando hosts…" />
        ) : listQuery.isError ? (
          <ApiErrorMessage error={listQuery.error} />
        ) : tokens.length === 0 ? (
          <EmptyState />
        ) : (
          <Table
            aria-label="Tokens de host"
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
              <TableColumn>Nombre</TableColumn>
              <TableColumn>Estado</TableColumn>
              <TableColumn>Creado</TableColumn>
              <TableColumn>Último uso</TableColumn>
              <TableColumn>Vence</TableColumn>
              <TableColumn aria-label="Acciones">{""}</TableColumn>
            </TableHeader>
            <TableBody items={tokens.filter(Boolean)}>
              {(t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <span className="text-sm font-medium text-foreground">
                      {t.name}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <StatusChip token={t} />
                      {isUnused(t) && !t.expired && (
                        <Chip size="sm" variant="flat" color="default">
                          Sin usar
                        </Chip>
                      )}
                    </div>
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
                    <span className="text-xs text-default-600">
                      {formatDate(t.expires_at)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="light"
                      color="danger"
                      isIconOnly
                      aria-label={`Revocar token ${t.name}`}
                      onPress={() => {
                        revokeMutation.reset();
                        setModal({
                          kind: "revoke",
                          token: { id: t.id, name: t.name },
                        });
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

      <MintHostTokenModal
        isOpen={modal?.kind === "mint"}
        defaultTtlDays={defaultTtlDays}
        maxTtlDays={maxTtlDays}
        maxPerDev={maxPerDev}
        isPending={mintMutation.isPending}
        error={mintMutation.error}
        onCancel={() => setModal(null)}
        onConfirm={(body) => mintMutation.mutate(body)}
        onRevokeSuggestion={(target) => {
          // El user aceptó la sugerencia del 409: cerramos Mint y abrimos
          // Revoke con el target de la suggestion. Al confirmar el Revoke
          // el user vuelve a la tabla — si quiere reintentar el mint,
          // abre de nuevo. Resetamos la mutation del mint para que no
          // arrastre el 409 anterior al próximo intento.
          mintMutation.reset();
          revokeMutation.reset();
          setModal({ kind: "revoke", token: target });
        }}
      />

      <RevealHostTokenModal
        isOpen={modal?.kind === "reveal"}
        response={modal?.kind === "reveal" ? modal.response : null}
        onClose={() => setModal(null)}
      />

      <RevokeHostTokenModal
        isOpen={modal?.kind === "revoke"}
        token={modal?.kind === "revoke" ? modal.token : null}
        isPending={revokeMutation.isPending}
        error={revokeMutation.error}
        onCancel={() => setModal(null)}
        onConfirm={() => {
          if (modal?.kind === "revoke") {
            revokeMutation.mutate(modal.token.id);
          }
        }}
      />
    </Card>
  );
}

function StatusChip({ token }: { token: HostToken }) {
  const label = expiryLabel(token);
  return (
    <Chip
      size="sm"
      color={label.color}
      variant={label.emphasize ? "flat" : "bordered"}
    >
      {label.text}
    </Chip>
  );
}

function UsageHelp() {
  const loginCmd = "mcp_login --token <T>";
  return (
    <section className="rounded-md border border-divider bg-default-50 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <Terminal size={14} className="text-default-500" />
        <p className="text-sm font-medium text-foreground">Cómo usarlo</p>
      </div>
      <ol className="text-xs text-default-600 space-y-1 list-decimal pl-5">
        <li>Emití un token con el nombre de la máquina (ej. "laptop").</li>
        <li>Copiá el plano (una sola vez) y pegalo en esa máquina:</li>
      </ol>
      <div className="mt-1 flex items-center gap-2 rounded bg-content1 border border-divider px-2 py-1.5">
        <code className="text-xs text-foreground flex-1 truncate">
          {loginCmd}
        </code>
        <CopyButton
          text={loginCmd}
          ariaLabel="Copiar comando"
          variant="light"
        />
      </div>
      <p className="text-xs text-default-400 border-l-2 border-default-200 pl-2 leading-relaxed">
        Ese comando deja el credencial en{" "}
        <code className="text-foreground">~/.claude.json</code> y{" "}
        <code className="text-foreground">credentials.json</code>: Claude Code
        y los hooks del host lo comparten. Dura 180 días. Cuando perdés la
        máquina o llegás al tope, revocalo desde acá.
      </p>
    </section>
  );
}

function EmptyState() {
  return (
    <div className="rounded-md border border-dashed border-divider p-4 text-center">
      <p className="text-sm text-default-500">
        Todavía no emitiste ningún token de host.
      </p>
      <p className="text-xs text-default-400 mt-1">
        Emití uno para dejar una máquina conectada al MCP.
      </p>
    </div>
  );
}
