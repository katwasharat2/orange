import { parentPort, workerData } from "node:worker_threads";
import ExcelJS from "exceljs";

const workbook = new ExcelJS.Workbook();
await workbook.xlsx.load(Buffer.from(workerData.bytes), {
  ignoreNodes: [
    "mergeCells",
    "dataValidations",
    "conditionalFormatting",
    "drawing",
    "cols",
    "extLst",
    "autoFilter",
  ],
});

const firstRow = workbook.worksheets[0]?.getRow(1);
const headers = [];
firstRow?.eachCell((cell, column) => {
  if (
    column > workerData.maxColumns ||
    !workerData.textCellTypes.includes(cell.type) ||
    cell.text.length > workerData.maxHeaderLength
  )
    throw new Error("Unexpected header cell.");
  headers[column - 1] = cell.text;
});

parentPort.postMessage(headers);
parentPort.close();
