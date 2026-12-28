import { ApiError } from "@/lib/http/api-error";

export const MAX_RESUME_BYTES = 3_000_000;
export const MAX_PDF_PAGES = 15;
export const MAX_DOCUMENT_TEXT_LENGTH = 30_000;

export type ResumeKind = "pdf" | "docx";

export type ValidatedResume = {
  kind: ResumeKind;
  bytes: Uint8Array;
};

const mimeTypes: Record<ResumeKind, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export const RESUME_ACCEPT = `.pdf,.docx,${mimeTypes.pdf},${mimeTypes.docx}`;

export function resumeKind(
  file: Pick<File, "name" | "type" | "size">,
): ResumeKind {
  const extension = file.name.split(".").at(-1)?.toLowerCase();
  if (
    !file.name.includes(".") ||
    (extension !== "pdf" && extension !== "docx")
  ) {
    throw new ApiError(
      415,
      "UNSUPPORTED_RESUME",
      "Choose a PDF or DOCX resume.",
    );
  }
  if (
    file.type &&
    file.type !== mimeTypes[extension] &&
    file.type !== "application/octet-stream"
  ) {
    throw new ApiError(
      415,
      "UNSUPPORTED_RESUME",
      "The uploaded file type does not match its PDF or DOCX extension.",
    );
  }
  if (file.size > MAX_RESUME_BYTES) {
    throw new ApiError(
      413,
      "PAYLOAD_TOO_LARGE",
      "Choose a resume no larger than 3 MB.",
    );
  }
  if (!file.size)
    throw new ApiError(
      422,
      "DOCUMENT_EMPTY",
      "The resume file is empty. Choose another file or paste screening notes.",
    );
  return extension;
}

export async function validateResumeUpload(
  file: File,
): Promise<ValidatedResume> {
  const kind = resumeKind(file);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const matchesSignature =
    kind === "pdf"
      ? new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-"
      : [0x50, 0x4b, 0x03, 0x04].every((byte, index) => bytes[index] === byte);
  if (!matchesSignature) {
    // Password-protected DOCX packages usually arrive as an OLE container.
    const compound = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
    if (
      kind === "docx" &&
      compound.every((byte, index) => bytes[index] === byte)
    ) {
      throw new ApiError(
        422,
        "DOCUMENT_ENCRYPTED",
        "Save an unlocked DOCX copy and upload it again.",
      );
    }
    throw new ApiError(
      415,
      "INVALID_RESUME_SIGNATURE",
      "The file contents do not match its extension. Save a new PDF or DOCX copy and retry.",
    );
  }
  return { kind, bytes };
}
