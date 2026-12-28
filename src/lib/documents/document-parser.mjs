import { parentPort, workerData } from "node:worker_threads";

const { kind, bytes, maxPages, maxTextLength } = workerData;
const result =
  kind === "pdf"
    ? await (
        await import("./pdf-reader.ts")
      ).readPdfText(bytes, maxPages, maxTextLength)
    : await (
        await import("./docx-reader.ts")
      ).readDocxText(bytes, maxTextLength);

parentPort.postMessage(result);
parentPort.close();
