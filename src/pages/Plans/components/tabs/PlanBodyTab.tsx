import { CopyButton } from "../../../../components/CopyButton";
import { MarkdownView } from "../../../../components/MarkdownView";

export interface PlanBodyTabProps {
  body_md: string;
}

export function PlanBodyTab({ body_md }: PlanBodyTabProps) {
  const hasBody = !!body_md && body_md.trim() !== "";
  if (!hasBody) {
    return (
      <p className="text-default-500">
        Este plan no tiene body escrito todavía.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <CopyButton
          text={body_md}
          label="Copiar body"
          tooltip="Copiar el body markdown del plan al portapapeles"
        />
      </div>
      <MarkdownView source={body_md} />
    </div>
  );
}
