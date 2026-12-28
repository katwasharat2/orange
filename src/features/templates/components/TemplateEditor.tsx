"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { SpreadsheetPreview } from "@/features/export/components/SpreadsheetPreview";
import { spreadsheetRow } from "@/features/export/spreadsheet-safety";
import { candidateFields } from "@/features/extraction/candidate-fields";
import {
  candidateFieldKeySchema,
  type CandidateValues,
} from "@/features/extraction/extraction.schema";
import {
  importTemplateHeaders,
  removeTemplate,
  saveTemplate,
} from "@/features/templates/template.api";
import {
  MAX_TEMPLATE_COLUMNS,
  MAX_TEMPLATE_FILE_BYTES,
  MAX_TEMPLATE_HEADER_LENGTH,
  MAX_TEMPLATE_NAME_LENGTH,
  templateDraftSchema,
  type SavedTemplate,
  type TemplateColumn,
  type TemplateDraft,
} from "@/features/templates/template.schema";

type EditorColumn = TemplateColumn & { key: string };

const sampleValues: CandidateValues = {
  fullName: "River Example",
  email: "river@example.test",
  phone: null,
  location: "Pune",
  totalExperienceYears: 3.5,
  skills: ["TypeScript", "React"],
  currentCompany: "Sample Studio",
  currentDesignation: "Frontend engineer",
  currentCtcLpa: 12,
  expectedCtcLpa: 16,
  noticePeriodDays: 60,
  earliestJoiningDays: null,
  lastWorkingDate: null,
  preferredLocation: null,
  remarks: null,
};

const inputStyle =
  "min-h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

function withKeys(columns: TemplateColumn[]) {
  return columns.map((column, index) => ({
    ...column,
    key: `initial-${index}`,
  }));
}

export function TemplateEditor({
  initial,
  onSaved,
  onDeleted,
}: {
  initial: TemplateDraft | SavedTemplate;
  onSaved: (template: SavedTemplate) => void;
  onDeleted: (id: string) => void;
}) {
  const [name, setName] = useState(initial.name);
  const [columns, setColumns] = useState<EditorColumn[]>(() =>
    withKeys(initial.columns),
  );
  const [busy, setBusy] = useState<"save" | "import" | "delete" | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const id = "id" in initial ? initial.id : undefined;

  function updateColumn(index: number, patch: Partial<TemplateColumn>) {
    setColumns((items) =>
      items.map((column, position) =>
        position === index ? { ...column, ...patch } : column,
      ),
    );
  }

  function move(index: number, step: -1 | 1) {
    setColumns((items) => {
      const next = [...items];
      const destination = index + step;
      [next[index], next[destination]] = [next[destination], next[index]];
      return next;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = templateDraftSchema.safeParse({
      name,
      columns: columns.map(({ header, field, required }) => ({
        header,
        field,
        required,
      })),
    });
    setStatus("");
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the template fields.");
      return;
    }
    setError("");
    setBusy("save");
    try {
      const saved = await saveTemplate(parsed.data, id);
      onSaved(saved);
      setStatus("Template saved.");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "The template could not be saved.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    setStatus("");
    if (!/\.xlsx$/i.test(file.name) || file.size > MAX_TEMPLATE_FILE_BYTES) {
      setError("Choose an XLSX file no larger than 3 MB.");
      return;
    }
    setBusy("import");
    setError("");
    try {
      const headers = await importTemplateHeaders(file);
      setColumns(
        withKeys(
          headers.map((header) => ({ header, field: null, required: false })),
        ),
      );
      setStatus(
        "Headers imported. Choose which candidate field fills each column.",
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "The workbook headers could not be read.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function deleteTemplate() {
    if (!id || !window.confirm(`Delete the saved template “${initial.name}”?`))
      return;
    setBusy("delete");
    setError("");
    setStatus("");
    try {
      await removeTemplate(id);
      onDeleted(id);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "The template could not be deleted.",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-6"
    >
      <fieldset disabled={Boolean(busy)} className="min-w-0">
        <legend className="text-lg font-semibold">
          {id ? "Edit template" : "New template"}
        </legend>
        <label
          htmlFor="template-name"
          className="mt-4 block text-sm font-semibold"
        >
          Template name
        </label>
        <input
          id="template-name"
          value={name}
          maxLength={MAX_TEMPLATE_NAME_LENGTH}
          required
          onChange={(event) => setName(event.target.value)}
          className={`mt-1 max-w-sm ${inputStyle}`}
        />
        <div className="mt-5 rounded-lg border border-border p-3">
          <label
            htmlFor="template-file"
            className="block text-sm font-semibold"
          >
            Import XLSX headers
          </label>
          <p id="template-file-help" className="mt-1 text-xs text-muted">
            Importing replaces the draft columns with the first row of the first
            worksheet.
          </p>
          <input
            id="template-file"
            type="file"
            accept=".xlsx"
            aria-describedby="template-file-help"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              void importFile(file);
            }}
            className="mt-2 max-w-full rounded text-sm file:mr-2 file:rounded-md file:border-0 file:bg-accent file:px-3 file:py-2 file:font-medium file:text-primary focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <ol className="mt-5 space-y-3">
          {columns.map(({ key, header, field, required }, index) => (
            <li
              key={key}
              className="grid items-end gap-2 rounded-lg border border-border p-3 sm:grid-cols-2"
            >
              <label className="text-sm font-medium">
                Header {index + 1}
                <input
                  value={header}
                  maxLength={MAX_TEMPLATE_HEADER_LENGTH}
                  required
                  onChange={(event) =>
                    updateColumn(index, { header: event.target.value })
                  }
                  className={`mt-1 ${inputStyle}`}
                />
              </label>
              <label className="text-sm font-medium">
                Candidate field {index + 1}
                <select
                  value={field ?? ""}
                  onChange={(event) => {
                    const mapped = candidateFieldKeySchema.safeParse(
                      event.target.value,
                    );
                    updateColumn(
                      index,
                      mapped.success
                        ? { field: mapped.data }
                        : { field: null, required: false },
                    );
                  }}
                  className={`mt-1 ${inputStyle}`}
                >
                  <option value="">Leave blank</option>
                  {candidateFieldKeySchema.options.map((key) => (
                    <option key={key} value={key}>
                      {candidateFields[key].label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={required}
                    disabled={field === null}
                    aria-label={`Required column ${index + 1}`}
                    onChange={(event) =>
                      updateColumn(index, { required: event.target.checked })
                    }
                  />
                  Required
                </label>
                <div className="flex flex-wrap gap-1">
                  <Button
                    variant="outline"
                    aria-label={`Move column ${index + 1} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    ↑
                  </Button>
                  <Button
                    variant="outline"
                    aria-label={`Move column ${index + 1} down`}
                    disabled={index === columns.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    ↓
                  </Button>
                  <Button
                    variant="outline"
                    aria-label={`Remove column ${index + 1}`}
                    onClick={() =>
                      setColumns((items) =>
                        items.filter((column) => column.key !== key),
                      )
                    }
                  >
                    Remove
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ol>
        <Button
          variant="outline"
          className="mt-3"
          disabled={columns.length >= MAX_TEMPLATE_COLUMNS}
          onClick={() =>
            setColumns((items) => [
              ...items,
              {
                key: crypto.randomUUID(),
                header: "",
                field: null,
                required: false,
              },
            ])
          }
        >
          Add column
        </Button>

        {columns.length > 0 && (
          <div className="mt-6">
            <h3 className="text-sm font-semibold">
              Sample spreadsheet preview
            </h3>
            <SpreadsheetPreview
              label="Sample spreadsheet preview"
              columns={columns}
              row={spreadsheetRow(columns, sampleValues)}
            />
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          <Button type="submit" disabled={!columns.length}>
            {busy === "save" ? "Saving…" : "Save template"}
          </Button>
          {id && (
            <Button variant="outline" onClick={deleteTemplate}>
              {busy === "delete" ? "Deleting…" : "Delete template"}
            </Button>
          )}
        </div>
      </fieldset>
      {busy === "import" && (
        <p role="status" className="mt-3 text-sm text-muted">
          Reading workbook headers…
        </p>
      )}
      {status && (
        <p role="status" className="mt-3 text-sm text-muted">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
