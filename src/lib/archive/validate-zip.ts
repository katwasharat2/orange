import "server-only";

import { addAbortSignal } from "node:stream";
import { fromBufferPromise } from "yauzl";

const MAX_ZIP_ENTRIES = 256;
const MAX_EXPANDED_BYTES = 24 * 1024 * 1024;

export class ArchiveLimitError extends Error {}

export async function validateZipArchive(
  bytes: Buffer,
  {
    requiredPaths,
    prohibitedPath,
    signal,
  }: { requiredPaths: string[]; prohibitedPath: RegExp; signal?: AbortSignal },
) {
  if (bytes.length < 4 || bytes.readUInt32LE(0) !== 0x04034b50) {
    throw new Error("Expected a ZIP archive.");
  }

  const archive = await fromBufferPromise(bytes, {
    lazyEntries: true,
    validateEntrySizes: true,
    strictFileNames: true,
  });
  try {
    signal?.throwIfAborted();
    if (archive.entryCount > MAX_ZIP_ENTRIES) throw new ArchiveLimitError();

    const paths = new Set<string>();
    let declaredBytes = 0;
    let expandedBytes = 0;
    for await (const entry of archive.eachEntry()) {
      signal?.throwIfAborted();
      const path = entry.fileName.toLowerCase();
      if (
        paths.has(path) ||
        path.includes("\0") ||
        prohibitedPath.test(path) ||
        (entry.generalPurposeBitFlag & 1) !== 0
      ) {
        throw new Error("Unsupported archive entry.");
      }
      paths.add(path);
      declaredBytes += entry.uncompressedSize;
      if (declaredBytes > MAX_EXPANDED_BYTES) throw new ArchiveLimitError();

      const stream = await archive.openReadStreamPromise(entry);
      if (signal) addAbortSignal(signal, stream);
      for await (const chunk of stream) {
        if (!Buffer.isBuffer(chunk)) throw new Error("Invalid archive stream.");
        expandedBytes += chunk.length;
        if (expandedBytes > MAX_EXPANDED_BYTES) throw new ArchiveLimitError();
      }
    }
    if (!requiredPaths.every((path) => paths.has(path))) {
      throw new Error("The archive is missing required entries.");
    }
  } finally {
    archive.close();
  }
}
