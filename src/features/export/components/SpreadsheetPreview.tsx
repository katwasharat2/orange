import type { SpreadsheetCell } from "@/features/export/spreadsheet-safety";
import type { TemplateColumn } from "@/features/templates/template.schema";

export function SpreadsheetPreview({
  columns,
  row,
  label,
}: {
  columns: TemplateColumn[];
  row: SpreadsheetCell[];
  label: string;
}) {
  if (!columns.length) return null;
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="mt-3 overflow-x-auto rounded-lg border border-border focus-visible:ring-2 focus-visible:ring-ring"
    >
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{label}</caption>
        <thead className="bg-background">
          <tr>
            {columns.map(({ header, required }, index) => (
              <th
                key={index}
                scope="col"
                className="border-r border-b border-border px-3 py-2 font-semibold whitespace-nowrap"
              >
                {header || "Untitled column"}
                {required && <span className="sr-only"> (required)</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {row.map((value, index) => (
              <td
                key={index}
                className="min-w-24 border-r border-border px-3 py-2 whitespace-nowrap"
              >
                {value ?? (
                  <span className="text-muted" aria-label="Blank cell">
                    —
                  </span>
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
