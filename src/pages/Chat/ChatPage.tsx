import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { ChevronLeft } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ConversationsList } from "./ConversationsList";
import { ConversationThread } from "./ConversationThread";

interface PageState {
  includeObfuscated: boolean;
  /** Draft mode: el user tocó "Nueva conversación" pero todavía no envió
   *  el primer mensaje. En este estado `cid == null` pero el thread se
   *  renderea con el input listo. Sale del draft cuando `ConversationThread`
   *  reporta el nuevo cid via `onConversationCreated`. */
  draft: boolean;
}

export function ChatPage() {
  // URL es el single source of truth del cid activo (regla 6 + alineado al
  // pattern de PlansPage/NotesPage). El resto del estado UI vive en un
  // único objeto useState.
  const [sp, setSp] = useSearchParams();
  const activeCid = useMemo<number | null>(() => {
    const raw = sp.get("cid");
    if (!raw) return null;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) ? n : null;
  }, [sp]);

  const [state, setState] = useState<PageState>({
    includeObfuscated: true,
    draft: false,
  });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  const handleSelect = useCallback(
    (cid: number) => {
      const next = new URLSearchParams(sp);
      next.set("cid", String(cid));
      setSp(next, { replace: true });
      setState((prev) => ({ ...prev, draft: false }));
    },
    [sp, setSp],
  );

  const handleStartNew = useCallback(() => {
    const next = new URLSearchParams(sp);
    next.delete("cid");
    setSp(next, { replace: true });
    setState((prev) => ({ ...prev, draft: true }));
  }, [sp, setSp]);

  const handleClearCid = useCallback(() => {
    const next = new URLSearchParams(sp);
    next.delete("cid");
    setSp(next, { replace: true });
    setState((prev) => ({ ...prev, draft: false }));
  }, [sp, setSp]);

  const showThread = activeCid != null || state.draft;

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-foreground">
            Chat IA
          </h1>
          <p className="text-sm text-default-500 mt-1">
            Conversación con tu agente Claude. El historial es self-scoped —
            sólo ves las conversaciones del dev autenticado.
          </p>
        </div>
      </header>

      {/* Mobile: una sola columna que alterna lista ↔ thread según haya cid.
          md+: grid 2 columnas con ambos visibles. */}
      <div className="md:hidden flex-1 min-h-0">
        {!showThread ? (
          <Card shadow="sm" className="h-full min-h-0">
            <CardBody className="h-full overflow-hidden">
              <ConversationsList
                activeCid={null}
                onSelect={handleSelect}
                onStartNew={handleStartNew}
                includeObfuscated={state.includeObfuscated}
                onChangeIncludeObfuscated={(v) =>
                  setKey("includeObfuscated", v)}
              />
            </CardBody>
          </Card>
        ) : (
          <div className="flex flex-col gap-2 h-full min-h-0">
            <Button
              size="sm"
              variant="light"
              startContent={<ChevronLeft size={16} />}
              onPress={handleClearCid}
              className="self-start"
            >
              Volver al listado
            </Button>
            <Card shadow="sm" className="flex-1 min-h-0">
              <CardBody className="h-full overflow-hidden p-0">
                <ConversationThread
                  cid={activeCid}
                  isDraft={state.draft}
                  onConversationCreated={handleSelect}
                />
              </CardBody>
            </Card>
          </div>
        )}
      </div>

      <div className="hidden md:grid grid-cols-8 xl:grid-cols-12 gap-5 xl:gap-6 flex-1 min-h-0">
        <Card
          shadow="sm"
          className="md:col-span-3 xl:col-span-3 min-h-0"
        >
          <CardBody className="h-full overflow-hidden">
            <ConversationsList
              activeCid={activeCid}
              onSelect={handleSelect}
              onStartNew={handleStartNew}
              includeObfuscated={state.includeObfuscated}
              onChangeIncludeObfuscated={(v) =>
                setKey("includeObfuscated", v)}
            />
          </CardBody>
        </Card>

        <Card
          shadow="sm"
          className="md:col-span-5 xl:col-span-9 min-h-0"
        >
          <CardBody className="h-full overflow-hidden p-0">
            <ConversationThread
              cid={activeCid}
              isDraft={state.draft}
              onConversationCreated={handleSelect}
            />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
