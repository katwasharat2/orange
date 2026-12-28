"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import {
  EXPORT_FILENAME,
  type ExportRequest,
} from "@/features/export/export.schema";
import { ensureApiSuccess } from "@/lib/http/api-client";

type ApprovedExport = Omit<ExportRequest, "format" | "includeHeaders">;
type ExportAction = "xlsx" | "row" | "headers";

export function ExportActions({
  approved,
}: {
  approved: ApprovedExport | null;
}) {
  const [pending, setPending] = useState<ExportAction | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function exportRows(action: ExportAction) {
    if (!approved || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(action);
    const format = action === "xlsx" ? "xlsx" : "tsv";
    const includeHeaders = action === "headers";
    setStatus("");
    setError("");
    try {
      const response = await fetch("/api/export", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...approved, format, includeHeaders }),
      });
      await ensureApiSuccess(response);
      if (format === "tsv") {
        const text = await response.text();
        if (controller.signal.aborted) return;
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          throw new Error(
            "Clipboard access is unavailable. Use Download XLSX.",
          );
        }
        setStatus(
          includeHeaders
            ? "Headers and approved row copied."
            : "Approved row copied.",
        );
      } else {
        const file = await response.blob();
        if (controller.signal.aborted) return;
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = url;
        link.download = EXPORT_FILENAME;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1_000);
        setStatus("Spreadsheet downloaded.");
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(
          error instanceof Error
            ? error.message
            : "The export could not be completed.",
        );
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending(null);
    }
  }

  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={!approved || Boolean(pending)}
          onClick={() => exportRows("xlsx")}
        >
          {pending === "xlsx" ? "Preparing…" : "Download XLSX"}
        </Button>
        <Button
          variant="outline"
          disabled={!approved || Boolean(pending)}
          onClick={() => exportRows("row")}
        >
          {pending === "row" ? "Copying…" : "Copy row only"}
        </Button>
        <Button
          variant="outline"
          disabled={!approved || Boolean(pending)}
          onClick={() => exportRows("headers")}
        >
          {pending === "headers" ? "Copying…" : "Copy with headers"}
        </Button>
      </div>
      {status && (
        <p role="status" className="mt-2 text-sm text-muted">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
