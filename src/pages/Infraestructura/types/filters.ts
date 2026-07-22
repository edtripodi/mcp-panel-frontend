export type InfraStack = "fe" | "be";

export interface InfraFilters {
  stack: InfraStack;
  slug: string | null;
  drawer: string | null;
  q: string;
  leased: boolean;
  tab: string | null;
}

export type InfraFilterPatch = {
  stack?: InfraStack | null;
  slug?: string | null;
  drawer?: string | null;
  q?: string;
  leased?: boolean;
  tab?: string | null;
};

export const INFRA_STACK_VALUES: readonly InfraStack[] = ["fe", "be"];
