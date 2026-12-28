import Link from "next/link";

import { Button } from "@/components/ui/Button";
import type { SavedTemplate } from "@/features/templates/template.schema";

export function TemplatePicker({
  templates,
  loading,
  error,
  selectedId,
  onChange,
  onRefresh,
}: {
  templates: SavedTemplate[];
  loading: boolean;
  error: string;
  selectedId?: string;
  onChange: (id: string) => void;
  onRefresh: () => void;
}) {
  return (
    <div className="mt-5 rounded-lg border border-border bg-background p-4">
      <label htmlFor="export-template" className="text-sm font-semibold">
        Export template
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select
          id="export-template"
          className="min-h-10 min-w-0 flex-1 rounded-md border border-border bg-card px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          value={selectedId ?? ""}
          onChange={(event) => onChange(event.target.value)}
          disabled={loading || Boolean(error) || templates.length === 0}
        >
          {templates.length === 0 && (
            <option value="">
              {loading ? "Loading templates…" : "No saved templates"}
            </option>
          )}
          {templates.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <Button variant="outline" onClick={onRefresh} disabled={loading}>
          Refresh
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {!loading && !error && templates.length === 0 && (
        <p className="mt-2 text-sm text-muted">
          Save a template in a new tab, then refresh this list to keep your
          current review.
        </p>
      )}
      <Link
        href="/dashboard/templates"
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-block rounded-sm text-sm font-medium text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
      >
        Manage templates (opens in a new tab)
      </Link>
    </div>
  );
}
