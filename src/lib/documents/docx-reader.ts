import mammoth from "mammoth";

// The archive has already passed the expansion and active-content checks.
export async function readDocxText(bytes: Uint8Array, maxTextLength: number) {
  const { value } = await mammoth.extractRawText({
    buffer: Buffer.from(bytes),
  });
  const text = value.trim();
  if (text.length > maxTextLength) return { code: "DOCUMENT_TEXT_LIMIT" };
  return /[\p{L}\p{N}]/u.test(text) ? { text } : { code: "DOCUMENT_EMPTY" };
}
