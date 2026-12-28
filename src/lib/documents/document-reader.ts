import "server-only";

import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { z } from "zod";

import {
  ArchiveLimitError,
  validateZipArchive,
} from "@/lib/archive/validate-zip";
import {
  MAX_DOCUMENT_TEXT_LENGTH,
  MAX_PDF_PAGES,
  type ValidatedResume,
} from "@/lib/documents/upload-validation";
import { ApiError } from "@/lib/http/api-error";

const DOCUMENT_TIMEOUT_MS = 8_000;

const errors = {
  DOCUMENT_ENCRYPTED:
    "Unlock the resume or save an unencrypted copy and upload it again.",
  DOCUMENT_UNREADABLE:
    "The resume could not be read. Save a fresh PDF or DOCX copy or paste screening notes.",
  DOCUMENT_EMPTY:
    "The document contains no usable text. Upload a populated resume or paste screening notes.",
  PDF_NO_TEXT:
    "This PDF has no readable text. It may be blank or scanned. Upload a text-based PDF or paste screening notes.",
  PDF_PAGE_LIMIT: "Choose a PDF with 15 pages or fewer.",
  DOCUMENT_TEXT_LIMIT:
    "The resume text exceeds 30,000 characters. Shorten the document and retry.",
  DOCUMENT_EXPANSION_LIMIT:
    "The DOCX expands beyond the processing limit. Save a smaller DOCX or paste screening notes.",
  DOCUMENT_TIMEOUT:
    "Reading the resume took too long. Try a smaller or simpler document.",
};

type DocumentErrorCode = keyof typeof errors;

function documentError(code: DocumentErrorCode) {
  return new ApiError(
    code === "DOCUMENT_TIMEOUT" ? 504 : 422,
    code,
    errors[code],
  );
}

const workerResultSchema = z.union([
  z.strictObject({ text: z.string().min(1).max(MAX_DOCUMENT_TEXT_LENGTH) }),
  z.strictObject({
    code: z.enum([
      "DOCUMENT_ENCRYPTED",
      "DOCUMENT_UNREADABLE",
      "DOCUMENT_EMPTY",
      "PDF_NO_TEXT",
      "PDF_PAGE_LIMIT",
      "DOCUMENT_TEXT_LIMIT",
    ]),
  }),
]);

function parseResume(
  resume: ValidatedResume,
  signal: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(
      join(process.cwd(), "src/lib/documents/document-parser.mjs"),
      {
        execArgv: [],
        workerData: {
          ...resume,
          maxPages: MAX_PDF_PAGES,
          maxTextLength: MAX_DOCUMENT_TEXT_LENGTH,
        },
        resourceLimits: {
          maxOldGenerationSizeMb: 128,
          maxYoungGenerationSizeMb: 16,
        },
        stdout: true,
        stderr: true,
      },
    );
    // Parser diagnostics can contain file data. Drain them without forwarding.
    worker.stdout.resume();
    worker.stderr.resume();

    function abort() {
      void worker.terminate();
      reject(documentError("DOCUMENT_TIMEOUT"));
    }
    signal.addEventListener("abort", abort, { once: true });

    worker.once("message", (value: unknown) => {
      const result = workerResultSchema.safeParse(value);
      if (!result.success) reject(documentError("DOCUMENT_UNREADABLE"));
      else if ("code" in result.data) reject(documentError(result.data.code));
      else resolve(result.data.text);
    });
    worker.once("error", () => reject(documentError("DOCUMENT_UNREADABLE")));
    worker.once("exit", () => {
      signal.removeEventListener("abort", abort);
      reject(documentError("DOCUMENT_UNREADABLE"));
    });
  });
}

export async function readResumeText(resume: ValidatedResume) {
  const signal = AbortSignal.timeout(DOCUMENT_TIMEOUT_MS);
  try {
    if (resume.kind === "docx") {
      await validateZipArchive(Buffer.from(resume.bytes), {
        requiredPaths: [
          "[content_types].xml",
          "_rels/.rels",
          "word/document.xml",
        ],
        prohibitedPath:
          /(?:^|\/)vbaproject\.bin$|^word\/(?:embeddings|activex)\//u,
        signal,
      });
    }
    return await parseResume(resume, signal);
  } catch (error) {
    if (signal.aborted) throw documentError("DOCUMENT_TIMEOUT");
    if (error instanceof ArchiveLimitError)
      throw documentError("DOCUMENT_EXPANSION_LIMIT");
    if (error instanceof ApiError) throw error;
    throw documentError("DOCUMENT_UNREADABLE");
  }
}
