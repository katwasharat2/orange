import "server-only";

import { fromBufferPromise } from "yauzl";

const MAX_ZIP_ENTRIES = 256;
const MAX_EXPANDED_BYTES = 24 * 1024 * 1024;

export async function validateXlsxArchive(bytes: Buffer) {
  if (bytes.length < 4 || bytes.readUInt32LE(0) !== 0x04034b50) {
    throw new Error("Expected an XLSX ZIP archive.");
  }

  const archive = await fromBufferPromise(bytes, {
    lazyEntries: true,
    validateEntrySizes: true,
    strictFileNames: true,
  });
  try {
    if (archive.entryCount > MAX_ZIP_ENTRIES)
      throw new Error("Too many archive entries.");

    const paths = new Set<string>();
    let declaredBytes = 0;
    let expandedBytes = 0;
    for await (const entry of archive.eachEntry()) {
      const path = entry.fileName.toLowerCase();
      if (
        paths.has(path) ||
        path.includes("\0") ||
        /(?:^|\/)vbaproject\.bin$|^xl\/(?:externallinks|embeddings|activex)\//u.test(
          path,
        ) ||
        (entry.generalPurposeBitFlag & 1) !== 0
      )
        throw new Error("Unsupported archive entry.");
      paths.add(path);
      declaredBytes += entry.uncompressedSize;
      if (declaredBytes > MAX_EXPANDED_BYTES)
        throw new Error("Workbook expands beyond the import limit.");

      const stream = await archive.openReadStreamPromise(entry);
      for await (const chunk of stream) {
        if (!Buffer.isBuffer(chunk)) throw new Error("Invalid archive stream.");
        expandedBytes += chunk.length;
        if (expandedBytes > MAX_EXPANDED_BYTES)
          throw new Error("Workbook expands beyond the import limit.");
      }
    }
    if (!paths.has("[content_types].xml") || !paths.has("xl/workbook.xml")) {
      throw new Error("The archive does not contain an XLSX workbook.");
    }
  } finally {
    archive.close();
  }
}
