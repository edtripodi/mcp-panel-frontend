export type InfraEnv = "sandbox" | "prod";
export type InfraStack = "fe" | "be";

export interface InfraFilters {
  env: InfraEnv;
  stack: InfraStack;
  slug: string | null;
  drawer: string | null;
  q: string;
  leased: boolean;
  tab: string | null;
}

export type InfraFilterPatch = {
  env?: InfraEnv;
  stack?: InfraStack | null;
  slug?: string | null;
  drawer?: string | null;
  q?: string;
  leased?: boolean;
  tab?: string | null;
};

export const INFRA_ENV_VALUES: readonly InfraEnv[] = ["sandbox", "prod"];
export const INFRA_STACK_VALUES: readonly InfraStack[] = ["fe", "be"];
