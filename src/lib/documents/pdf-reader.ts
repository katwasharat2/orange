import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";
import { getDocument, VerbosityLevel } from "pdfjs-dist/legacy/build/pdf.mjs";

// This module runs inside the document worker with a local PDF.js asset directory.
export async function readPdfText(
  bytes: Uint8Array,
  maxPages: number,
  maxTextLength: number,
) {
  // Resolve assets from the deployment root. Turbopack bundles the worker's imports.
  const resolvePackage = createRequire(join(process.cwd(), "package.json"));
  const packageRoot = dirname(
    resolvePackage.resolve("pdfjs-dist/package.json"),
  );
  const task = getDocument({
    data: bytes,
    cMapUrl: join(packageRoot, "cmaps") + sep,
    standardFontDataUrl: join(packageRoot, "standard_fonts") + sep,
    cMapPacked: true,
    useWorkerFetch: false,
    useWasm: false,
    useSystemFonts: false,
    disableFontFace: true,
    maxImageSize: 1_000_000,
    stopAtErrors: true,
    verbosity: VerbosityLevel.ERRORS,
  });

  try {
    const document = await task.promise;
    if (document.numPages > maxPages) return { code: "PDF_PAGE_LIMIT" };

    const pages: string[] = [];
    let length = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const stream: ReadableStream<
        Awaited<ReturnType<typeof page.getTextContent>>
      > = page.streamTextContent();
      const reader = stream.getReader();
      const parts: string[] = [];
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;

          for (const item of value.items) {
            if (!("str" in item)) continue;
            const part = item.str + (item.hasEOL ? "\n" : " ");
            length += part.length;
            if (length > maxTextLength) {
              await reader.cancel();
              return { code: "DOCUMENT_TEXT_LIMIT" };
            }
            parts.push(part);
          }
        }
      } finally {
        reader.releaseLock();
        page.cleanup();
      }
      pages.push(parts.join("").trim());
    }

    const text = pages.join("\n\n").trim();
    if (text.length > maxTextLength) return { code: "DOCUMENT_TEXT_LIMIT" };
    return /[\p{L}\p{N}]/u.test(text) ? { text } : { code: "PDF_NO_TEXT" };
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") {
      return { code: "DOCUMENT_ENCRYPTED" };
    }
    return { code: "DOCUMENT_UNREADABLE" };
  } finally {
    await task.destroy();
  }
}
