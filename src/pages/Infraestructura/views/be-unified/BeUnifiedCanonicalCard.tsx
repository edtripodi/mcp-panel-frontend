import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { ChevronDown, ChevronRight, GitBranch } from "lucide-react";
import { useState } from "react";
import { CANONICAL_WORKTREE_LABEL, type PlanKind } from "../../../../api/types";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../Sandbox/utils/formatRelative";
import { CommitDetailAccordion } from "../../components/CommitDetailAccordion";
import type { CanonicalCard } from "../../types/beBranchModel";

interface Props {
  serviceSlug: string;
  canonical: CanonicalCard;
  onOpenDrawer: (key: string) => void;
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
}

/** Card destacada del canonical branch en el layout BE-2. Vive al pie de la
 *  columna Sandbox (debajo de ramas + registry). Cuando un worktree la pisa
 *  sumamos chip "pisado por wt:<label>" (además de mantener chip "aplicado
 *  ahora" oculto).
 *
 *  Reusa `CommitDetailAccordion` (plan #2164) — el accordion apunta al
 *  worktree `canonical` para traer los últimos 10 commits del HEAD. */
export function BeUnifiedCanonicalCard({
  serviceSlug,
  canonical,
  onOpenDrawer,
  onOpenPlan,
}: Props) {
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      aria-labelledby="be-canonical-heading"
      className="rounded-md border border-primary-200 bg-primary-50/40 p-4 space-y-2"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <GitBranch size={14} className="text-primary flex-shrink-0" />
            <h3
              id="be-canonical-heading"
              className="text-[11px] font-semibold text-primary uppercase tracking-wide"
            >
              Canonical
            </h3>
            {canonical.isAppliedNow && (
              <Chip size="sm" color="secondary" variant="flat">
                aplicado ahora
              </Chip>
            )}
            {canonical.overriddenByLabel && (
              <AppTooltip
                variant="action"
                title="Un worktree activo pisa al canónico en el sandbox"
              >
                <Chip
                  size="sm"
                  color="warning"
                  variant="flat"
                  className="cursor-help"
                >
                  pisado por wt:{canonical.overriddenByLabel}
                </Chip>
              </AppTooltip>
            )}
          </div>
          <div className="flex items-center gap-2 text-sm min-w-0">
            <code className="font-mono text-foreground truncate">
              {canonical.ref ?? "—"}
            </code>
            {canonical.shortSha && (
              <AppTooltip
                variant="action"
                title={canonical.sha ?? canonical.shortSha}
                placement="top"
              >
                <code className="text-xs text-default-500 cursor-help">
                  {canonical.shortSha}
                </code>
              </AppTooltip>
            )}
          </div>
          {canonical.subject && (
            <p className="text-xs text-default-700 mt-1.5 line-clamp-2">
              {canonical.subject}
            </p>
          )}
          {(canonical.authorName || canonical.committedAt) && (
            <p className="text-[11px] text-default-400 mt-1">
              {canonical.authorName ?? "?"}
              {canonical.committedAt && (
                <>
                  {" · "}
                  <AppTooltip
                    variant="action"
                    title={formatDateTime(canonical.committedAt)}
                    placement="top"
                  >
                    <span className="cursor-help">
                      {formatRelative(canonical.committedAt)}
                    </span>
                  </AppTooltip>
                </>
              )}
            </p>
          )}
          {!canonical.sha && (
            <p className="text-[11px] text-default-500 mt-1 italic">
              Host git ↯ — sin datos enriquecidos.
            </p>
          )}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <Button
            size="sm"
            variant="light"
            color="primary"
            onPress={() => onOpenDrawer(`wt:${CANONICAL_WORKTREE_LABEL}`)}
          >
            Ver diff
          </Button>
        </div>
      </div>

      {/* El commit actual (resumen de arriba) queda SIEMPRE visible; el chevron
          vive en este renglón y solo despliega el resto del historial. */}
      <div className="pt-2 border-t border-primary-200/60">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="w-full flex items-center gap-1.5 text-[10px] font-semibold text-default-500 uppercase tracking-wide hover:text-default-700 transition-colors"
        >
          {expanded ? (
            <ChevronDown size={12} className="flex-shrink-0" />
          ) : (
            <ChevronRight size={12} className="flex-shrink-0" />
          )}
          Otros commits en la rama
        </button>
        {expanded && (
          <div className="mt-2">
            <CommitDetailAccordion
              serviceSlug={serviceSlug}
              worktreeLabel={CANONICAL_WORKTREE_LABEL}
              currentSha={canonical.sha}
              refLabel={canonical.ref}
              onOpenPlan={onOpenPlan}
              hideCurrentCommit
              hideHistoryHeader
            />
          </div>
        )}
      </div>
    </section>
  );
}
