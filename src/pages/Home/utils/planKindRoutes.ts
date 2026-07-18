import type { PlanKind } from "../../../api/types";

/** Path canónico donde vive cada kind. Los 4 pages consumen la misma
 *  `PlansModal` con `{ kind: "detail", planId }` — el switch es sólo de
 *  URL. `?detail=<id>` es la señal que cada page lee en mount para
 *  auto-abrir el modal (ver `useOpenPlanDetailFromUrl`). */
export function pathForPlanKind(kind: PlanKind, id: number): string {
  switch (kind) {
    case "bug":
      return `/bugs?detail=${id}`;
    case "feature_request":
      return `/feature-requests?detail=${id}`;
    case "directive":
      return `/directives?detail=${id}`;
    case "plan":
    case "task":
    default:
      return `/plans?detail=${id}`;
  }
}
