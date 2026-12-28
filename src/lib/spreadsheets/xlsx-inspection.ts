import "server-only";

import { join } from "node:path";
import { Worker } from "node:worker_threads";
import ExcelJS from "exceljs";

import {
  MAX_TEMPLATE_COLUMNS,
  MAX_TEMPLATE_HEADER_LENGTH,
} from "@/features/templates/template.schema";

const WORKBOOK_READ_TIMEOUT_MS = 5_000;

export function readXlsxHeaders(bytes: Buffer): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      join(process.cwd(), "src/lib/spreadsheets/xlsx-inspector.mjs"),
      {
        execArgv: [],
        workerData: {
          bytes,
          maxColumns: MAX_TEMPLATE_COLUMNS,
          maxHeaderLength: MAX_TEMPLATE_HEADER_LENGTH,
          // The server import also makes ExcelJS visible to Next.js output tracing.
          textCellTypes: [ExcelJS.ValueType.String, ExcelJS.ValueType.RichText],
        },
        resourceLimits: {
          maxOldGenerationSizeMb: 96,
          maxYoungGenerationSizeMb: 16,
        },
      },
    );
    const timeout = setTimeout(() => {
      void worker.terminate();
      reject(new Error("Workbook inspection timed out."));
    }, WORKBOOK_READ_TIMEOUT_MS);

    worker.once("message", (headers: unknown) => resolve(headers));
    worker.once("error", reject);
    worker.once("exit", () => {
      clearTimeout(timeout);
      reject(new Error("Workbook inspection ended without a result."));
    });
  });
}
