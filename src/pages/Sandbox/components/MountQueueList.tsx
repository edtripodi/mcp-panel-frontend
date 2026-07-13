import { Chip } from "@heroui/chip";
import { Timer } from "lucide-react";
import type { LocalDev, MountQueueItem } from "../../../api/types";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { DevName } from "../../../components/DevName";
import { mountPriorityLabel } from "../../../api/labels";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { formatRelative } from "../utils/formatRelative";

export interface MountQueueListProps {
  queue: MountQueueItem[];
  devsById: Map<number, LocalDev>;
}

export function MountQueueList({ queue, devsById }: MountQueueListProps) {
  if (queue.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        La cola está vacía. Nadie esperando el lease.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {queue.map((item, i) => (
        <li
          key={`${item.dev_id}-${item.position ?? i}`}
          className="flex items-center gap-3 p-2 rounded-md bg-default-50 border border-divider"
        >
          <span className="text-xs text-default-500 w-8 text-center">
            #{item.position ?? i + 1}
          </span>
          <div className="flex-1 min-w-0">
            <DevName devId={item.dev_id} devsById={devsById} />
            {item.label && (
              <code className="ml-2 text-xs text-default-500">
                {item.label}
              </code>
            )}
          </div>
          {item.requested_at && (
            <AppTooltip
              variant="action"
              title={`Encolado: ${formatDateTime(item.requested_at)}`}
            >
              <span className="inline-flex items-center gap-1 text-[11px] text-default-500 tabular-nums">
                <Timer size={12} />
                {formatRelative(item.requested_at)}
              </span>
            </AppTooltip>
          )}
          <PriorityChip item={item} />
        </li>
      ))}
    </ul>
  );
}

function PriorityChip({ item }: { item: MountQueueItem }) {
  const slug = priorityValueToSlug(item.priority);
  const color =
    item.priority >= 30 ? "danger"
    : item.priority >= 20 ? "warning"
    : item.priority >= 10 ? "primary"
    : "default";
  return (
    <Chip size="sm" variant="flat" color={color}>
      {mountPriorityLabel(slug)}
    </Chip>
  );
}

function priorityValueToSlug(value: number): string {
  if (value >= 30) return "critical";
  if (value >= 20) return "high";
  if (value >= 10) return "med";
  return "low";
}
