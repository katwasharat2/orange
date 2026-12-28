"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { TemplateEditor } from "@/features/templates/components/TemplateEditor";
import {
  recruitmentTemplate,
  type SavedTemplate,
  type TemplateDraft,
} from "@/features/templates/template.schema";
import { useTemplates } from "@/features/templates/use-templates";
import { cn } from "@/lib/utils";

export function TemplateManager() {
  const { templates, loading, error, refresh, remember, forget } =
    useTemplates();
  const [editor, setEditor] = useState<{
    key: number;
    template: TemplateDraft | SavedTemplate;
  } | null>(null);
  const [status, setStatus] = useState("");

  function open(template: TemplateDraft | SavedTemplate) {
    setStatus("");
    setEditor((current) => ({ key: (current?.key ?? 0) + 1, template }));
  }

  return (
    <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
      <section
        aria-labelledby="saved-templates"
        className="min-w-0 rounded-xl border border-border bg-card p-5"
      >
        <h2 id="saved-templates" className="text-lg font-semibold">
          Saved templates
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              open({
                name: "",
                columns: [{ header: "", field: null, required: false }],
              })
            }
          >
            New template
          </Button>
          <Button variant="outline" onClick={() => open(recruitmentTemplate)}>
            Use recruitment template
          </Button>
        </div>
        {loading && (
          <p role="status" className="mt-4 text-sm text-muted">
            Loading templates…
          </p>
        )}
        {error && (
          <div className="mt-4 space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
            <Button variant="outline" onClick={refresh}>
              Try again
            </Button>
          </div>
        )}
        {!loading && !error && !templates.length && (
          <p className="mt-4 text-sm text-muted">
            Create a template, import headers, or start with the recruitment
            template.
          </p>
        )}
        {templates.length > 0 && (
          <ul className="mt-4 grid gap-1">
            {templates.map((template) => {
              const active = Boolean(
                editor &&
                "id" in editor.template &&
                editor.template.id === template.id,
              );
              return (
                <li key={template.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => open(template)}
                    className={cn(
                      "w-full rounded-md px-3 py-2 text-left text-sm break-words hover:bg-background focus-visible:outline-2 focus-visible:outline-ring",
                      active && "bg-accent font-semibold",
                    )}
                  >
                    {template.name}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {status && (
          <p role="status" className="mt-3 text-sm text-muted">
            {status}
          </p>
        )}
      </section>
      {editor && (
        <TemplateEditor
          key={editor.key}
          initial={editor.template}
          onSaved={(template) => {
            remember(template);
            setEditor((current) =>
              current?.key === editor.key ? { ...current, template } : current,
            );
          }}
          onDeleted={(id) => {
            forget(id);
            setEditor((current) =>
              current?.key === editor.key ? null : current,
            );
            setStatus("Template deleted.");
          }}
        />
      )}
    </div>
  );
}
