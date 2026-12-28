import "server-only";

import { validateZipArchive } from "@/lib/archive/validate-zip";

export function validateXlsxArchive(bytes: Buffer) {
  return validateZipArchive(bytes, {
    requiredPaths: ["[content_types].xml", "xl/workbook.xml"],
    prohibitedPath:
      /(?:^|\/)vbaproject\.bin$|^xl\/(?:externallinks|embeddings|activex)\//u,
  });
}
