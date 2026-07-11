// Keys de la métrica que el ResourcesTab renderiza. Aisladas en su propio
// módulo para que el line chart, las stat cards y el toggle compartan tipo
// sin ciclos de import.
export type ResourceMetric = "mem" | "cpu" | "netIn" | "netOut" | "blockRead";

export const METRIC_LABEL: Record<ResourceMetric, string> = {
  mem: "Memoria",
  cpu: "CPU %",
  netIn: "Red ↓",
  netOut: "Red ↑",
  blockRead: "Disco lectura",
};

export const METRIC_ORDER: ResourceMetric[] = [
  "mem", "cpu", "netIn", "netOut", "blockRead",
];
