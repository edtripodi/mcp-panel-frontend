export type CatalogModalView =
  | { kind: "service"; slug: string }
  | { kind: "frontend_project"; slug: string }
  | null;
