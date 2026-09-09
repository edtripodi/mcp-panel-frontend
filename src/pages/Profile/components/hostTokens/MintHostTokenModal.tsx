import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { AxiosError } from "axios";
import { AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  HostTokenMintRequest,
  TooManyTokensPayload,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import type { RevokeTarget } from "./RevokeHostTokenModal";

export interface MintHostTokenModalProps {
  isOpen: boolean;
  /** Default para el input de TTL. Viene del `GET /host_tokens`
   *  (`default_ttl_days`). */
  defaultTtlDays: number;
  /** Tope duro del input de TTL. El server recorta sin avisar, así que
   *  capamos client-side para no sorprender. */
  maxTtlDays: number;
  /** Cap de tokens vivos por dev. Sólo se usa en el copy del bloque 409
   *  ("ya tenés {maxPerDev} tokens vivos"). */
  maxPerDev: number;
  isPending: boolean;
  /** Error crudo de la mutation. El 409 `too_many_tokens` se parsea acá
   *  con `parseTooManyTokens` (guard local con type predicate) para
   *  renderizar un bloque con `suggestion` accionable, en lugar del
   *  `<ApiErrorMessage>` genérico. */
  error: unknown;
  onCancel: () => void;
  onConfirm: (body: HostTokenMintRequest) => void;
  /** Callback del bloque 409: el modal Mint cierra y el padre abre el
   *  Revoke con este target. Al confirmar el Revoke, el user tiene que
   *  reabrir Mint (no volvemos automático — el reset del name/TTL sería
   *  molesto si el user quería reintentar con el mismo). */
  onRevokeSuggestion: (target: RevokeTarget) => void;
}

/** Modal de emisión de host token. Form controlado local (`name` + TTL),
 *  clamp del TTL al máximo del env, ApiErrorMessage inline para el 400
 *  `name_required`. Fase 3 del plan #3435 — el manejo del 409 llega en
 *  Fase 5 (patch aditivo sobre este mismo archivo). */
export function MintHostTokenModal({
  isOpen,
  defaultTtlDays,
  maxTtlDays,
  maxPerDev,
  isPending,
  error,
  onCancel,
  onConfirm,
  onRevokeSuggestion,
}: MintHostTokenModalProps) {
  const tooMany = parseTooManyTokens(error);
  const [name, setName] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<string>(
    String(defaultTtlDays),
  );

  // Reset al abrir. El padre `HostTokensSection` no re-monta el modal
  // (isOpen alterna sin destruirlo) — sin este efecto el form conservaría
  // el `name` del intento anterior, y en el flujo del 409 + revoke +
  // reabrir eso confunde ("¿por qué está pre-lleno?").
  useEffect(() => {
    if (isOpen) {
      setName("");
      setExpiresInDays(String(defaultTtlDays));
    }
  }, [isOpen, defaultTtlDays]);

  const canSubmit = name.trim().length > 0 && !isPending;

  const handleConfirm = () => {
    if (!canSubmit) return;
    const body: HostTokenMintRequest = { name: name.trim() };
    const ttl = parseTtl(expiresInDays, maxTtlDays);
    if (ttl != null) body.expires_in_days = ttl;
    onConfirm(body);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      isDismissable={!isPending}
      hideCloseButton={isPending}
    >
      <ModalContent>
        <ModalHeader>Emitir token de host</ModalHeader>
        <ModalBody className="gap-3">
          <p className="text-sm text-default-600">
            Poné el nombre de la máquina donde vas a usar el token (ej.{" "}
            <code className="text-foreground">laptop</code>,{" "}
            <code className="text-foreground">sandbox-master</code>). Es lo
            único con lo que después vas a poder distinguirlo en la lista.
          </p>
          <Input
            size="sm"
            variant="bordered"
            label="Nombre"
            placeholder="laptop"
            value={name}
            onValueChange={setName}
            isDisabled={isPending}
            autoFocus
            isRequired
          />
          <Input
            size="sm"
            variant="bordered"
            type="number"
            label={`TTL en días (máx. ${maxTtlDays})`}
            min={1}
            max={maxTtlDays}
            value={expiresInDays}
            onValueChange={setExpiresInDays}
            isDisabled={isPending}
            description={`Default: ${defaultTtlDays}. Dejalo así salvo que sepas por qué cambiarlo.`}
          />
          {tooMany ? (
            <TooManyTokensNotice
              payload={tooMany}
              maxPerDev={maxPerDev}
              onRevokeSuggestion={onRevokeSuggestion}
            />
          ) : (
            !!error && <ApiErrorMessage error={error} />
          )}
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
            isDisabled={!canSubmit}
            onPress={handleConfirm}
          >
            Emitir
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** Parsea el input de TTL y lo clampa contra el máximo del env. Devuelve
 *  `undefined` cuando el input está vacío o es inválido — el server aplica
 *  el default en ese caso y no queremos sobreescribirlo con un 1 mágico.
 *  Cualquier positivo por arriba de `max` se capa a `max` para no depender
 *  del recorte silencioso del BE. */
function parseTtl(raw: string, max: number): number | undefined {
  const t = raw.trim();
  if (!t) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 1) return undefined;
  return Math.min(Math.floor(n), max);
}

/** Guard con type predicate para el 409 `too_many_tokens`. NO delegamos a
 *  `extractApiError` porque ese helper colapsa el payload en `message +
 *  hint` y se pierde la `suggestion` estructurada. Cada campo se chequea
 *  antes de tocarlo — el server podría cambiar el shape y no queremos
 *  crashear el modal si eso pasa. */
function parseTooManyTokens(err: unknown): TooManyTokensPayload | null {
  if (!(err instanceof AxiosError)) return null;
  if (err.response?.status !== 409) return null;
  const data = err.response.data;
  if (!data || typeof data !== "object") return null;
  const o = data as Record<string, unknown>;
  if (o.error !== "too_many_tokens") return null;
  if (!Array.isArray(o.live)) return null;
  if (!o.suggestion || typeof o.suggestion !== "object") return null;
  const s = o.suggestion as Record<string, unknown>;
  if (typeof s.id !== "number" || typeof s.name !== "string") return null;
  return {
    error: "too_many_tokens",
    live: o.live as TooManyTokensPayload["live"],
    suggestion: { id: s.id, name: s.name },
  };
}

interface TooManyTokensNoticeProps {
  payload: TooManyTokensPayload;
  maxPerDev: number;
  onRevokeSuggestion: (target: RevokeTarget) => void;
}

/** Bloque especializado para el 409. Reemplaza al `ApiErrorMessage`
 *  genérico cuando el server devuelve `too_many_tokens`: explica el
 *  contexto (cuántos vivos, cuál es el cap) y ofrece revocar la
 *  `suggestion` en un click. Detalle no obvio #2 del plan #3432. */
function TooManyTokensNotice({
  payload,
  maxPerDev,
  onRevokeSuggestion,
}: TooManyTokensNoticeProps) {
  const { live, suggestion } = payload;
  return (
    <div className="rounded-md border border-warning-200 bg-warning-50 p-3 space-y-2">
      <div className="flex gap-2">
        <AlertTriangle
          size={16}
          className="text-warning shrink-0 mt-0.5"
        />
        <div className="space-y-1">
          <p className="text-sm text-warning-700 font-medium">
            Llegaste al tope de {maxPerDev} tokens vivos
          </p>
          <p className="text-xs text-default-600">
            Ya tenés {live.length}. El que hace más que no usás es{" "}
            <Chip name={suggestion.name} /> — revocá ese para hacer lugar y
            probá emitir otra vez.
          </p>
        </div>
      </div>
      <div className="flex justify-end">
        <Button
          size="sm"
          color="danger"
          variant="flat"
          onPress={() => onRevokeSuggestion(suggestion)}
        >
          Revocar {suggestion.name} ahora
        </Button>
      </div>
    </div>
  );
}

/** Chip mínimo inline para el nombre de la sugerencia. Se separa como
 *  componente sólo por legibilidad del JSX de arriba. */
function Chip({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-default-100 border border-divider px-1.5 py-0.5 text-xs font-medium text-foreground">
      {name}
    </span>
  );
}
