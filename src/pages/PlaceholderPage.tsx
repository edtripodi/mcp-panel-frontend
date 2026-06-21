import { Card, CardBody, CardHeader } from "@heroui/card";
import { Code } from "@heroui/code";

/** Placeholder genérico para vistas todavía no implementadas. */
export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold text-foreground">{title}</h1>
      <Card shadow="sm">
        <CardHeader className="font-semibold text-foreground">
          En construcción
        </CardHeader>
        <CardBody className="space-y-2 text-default-600">
          <p>
            Esta vista todavía no está implementada. Sigue el mismo patrón
            que <Code size="sm">DevsPage</Code> — TanStack Query + axios{" "}
            <Code size="sm">mcp.get/post/patch/delete</Code> contra{" "}
            <Code size="sm">/api/management/{title.toLowerCase()}</Code>.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
