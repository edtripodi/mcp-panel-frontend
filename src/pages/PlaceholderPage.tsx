import { Card, CardBody, CardHeader } from "@heroui/card";
import { Code } from "@heroui/code";

/** Placeholder genérico para vistas todavía no implementadas. */
export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex-shrink-0">
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
      </header>
      <Card shadow="sm" className="flex-1 min-h-0">
        <CardHeader className="font-semibold text-foreground flex-shrink-0">
          En construcción
        </CardHeader>
        <CardBody className="space-y-2 text-default-600 overflow-y-auto">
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
