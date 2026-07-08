import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Boxes } from "lucide-react";
import { Link } from "react-router-dom";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";

export function ServicesAccessCard() {
  const { workspace } = useWorkspace();
  const services = workspace.services ?? [];

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-1">
        <div className="flex items-center gap-2">
          <Boxes size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Services y FEs alcanzables
          </h2>
        </div>
        <p className="text-xs text-default-500">
          Backends y FEs sobre los que tenés lectura o consumo declarado.
        </p>
      </CardHeader>
      <CardBody className="gap-2">
        {services.length === 0 ? (
          <p className="text-sm text-default-500">
            No tenés services asociados. Los FEs consumidores se auto-conceden
            lectura sobre los backends que consumen.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {services.map((s) => (
              <li
                key={s.slug}
                className="rounded-md border border-divider p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      to={`/catalog?service=${encodeURIComponent(s.slug)}`}
                      className="text-sm font-medium text-primary hover:underline truncate block"
                    >
                      {s.slug}
                    </Link>
                    <p className="text-xs text-default-500 mt-0.5">
                      {s.consumers.length === 0
                        ? "Sin FEs consumidores registrados"
                        : `Consumido por ${s.consumers.length} FE${s.consumers.length === 1 ? "" : "s"}`}
                    </p>
                  </div>
                </div>
                {s.consumers.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {s.consumers.map((c) => (
                      <Chip key={c} size="sm" variant="flat">
                        {c}
                      </Chip>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
