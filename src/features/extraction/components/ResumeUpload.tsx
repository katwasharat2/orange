"use client";

import { useRef, useState, type DragEvent } from "react";

import { Button } from "@/components/ui/Button";
import { RESUME_ACCEPT } from "@/lib/documents/upload-validation";
import { cn } from "@/lib/utils";

export function ResumeUpload({
  file,
  disabled,
  onFiles,
  onRemove,
}: {
  file: File | null;
  disabled: boolean;
  onFiles: (files: FileList) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (!disabled && event.dataTransfer.files.length)
      onFiles(event.dataTransfer.files);
  }

  return (
    <div
      className={cn(
        "mt-4 rounded-lg border border-dashed border-border bg-background p-4",
        dragging && "border-ring bg-accent",
      )}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled && event.dataTransfer.types.includes("Files"))
          setDragging(true);
      }}
      onDragLeave={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        )
          setDragging(false);
      }}
      onDrop={drop}
    >
      <input
        ref={input}
        type="file"
        accept={RESUME_ACCEPT}
        aria-label="Resume file"
        hidden
        disabled={disabled}
        onChange={(event) => {
          if (event.currentTarget.files?.length)
            onFiles(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      {file ? (
        <div className="min-w-0" role="status">
          <p className="text-sm font-semibold break-all">{file.name}</p>
          <p className="mt-1 text-xs text-muted">
            {Math.ceil(file.size / 1000).toLocaleString("en-US")} KB
          </p>
        </div>
      ) : (
        <>
          <p className="text-sm font-medium">
            {dragging ? "Drop the resume here" : "Drag and drop a resume"}
          </p>
          <p className="mt-1 text-xs text-muted">
            One text-based PDF or DOCX, up to 3 MB. PDF limit is 15 pages.
          </p>
        </>
      )}
      {!disabled && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => input.current?.click()}>
            {file ? "Replace file" : "Browse files"}
          </Button>
          {file && (
            <Button variant="outline" onClick={onRemove}>
              Remove file
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
