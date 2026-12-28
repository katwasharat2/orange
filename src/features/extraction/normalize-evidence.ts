import type { CandidateFieldKey } from "@/features/extraction/extraction.schema";

const monthNames = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
const rangePattern =
  /\d\s*(?:lpa\b|lakhs?\b|lacs?\b|days?\b|years?\b|months?\b)?\s*(?:[-–—/]|\b(?:to|or)\b)\s*\d/i;
const foreignCurrency =
  /[$€£]|\b(?:USD|EUR|GBP|AED|CAD|AUD|SGD|PKR|BDT|NPR)\b/i;
const round = (value: number) => Number(value.toFixed(2));

export function normalizeEvidenceText(value: string) {
  return value.normalize("NFC").replace(/\s+/gu, " ").trim();
}

export function hasLiteralEvidence(
  field: CandidateFieldKey,
  value: string,
  quotes: string[],
) {
  if (field === "phone") {
    const simplify = (phone: string) => phone.replace(/[^+\d]/g, "");
    return quotes.some((quote) =>
      Array.from(quote.matchAll(/(?<![+\d])\+?\(?\d[\d ().-]+\d(?!\d)/g)).some(
        ([phone]) => simplify(phone) === simplify(value),
      ),
    );
  }

  const escaped = normalizeEvidenceText(value).replace(
    /[.*+?^$(){}|[\]\\]/g,
    "\\$&",
  );
  const adjacent = field === "email" ? "\\p{L}\\p{N}@+_-" : "\\p{L}\\p{N}+";
  const domainSuffix = field === "email" ? "|\\.[\\p{L}\\p{N}]" : "";
  const literal = new RegExp(
    `(?<![${adjacent}])${escaped}(?![${adjacent}]${domainSuffix})`,
    "iu",
  );
  return quotes.some((quote) => literal.test(quote));
}

function salaryValues(
  field: "currentCtcLpa" | "expectedCtcLpa",
  quote: string,
) {
  const result: number[] = [];
  const labels = Array.from(
    quote.matchAll(
      /\b(?:(current|present|existing|expected|desired|target)\s+(?:(annual|monthly)\s+)?(?:ctc|salary|compensation|pay)|(cctc|ectc))\b\s*[:=]?\s*/gi,
    ),
  );
  for (const [index, label] of labels.entries()) {
    const [prefix, kind, periodHint, abbreviation] = label;
    const detail = quote
      .slice(label.index + prefix.length, labels[index + 1]?.index)
      .split(";")[0]
      .trim();
    const isExpected = /^(?:expected|desired|target|ectc)$/i.test(
      kind ?? abbreviation,
    );
    if (
      isExpected !== (field === "expectedCtcLpa") ||
      rangePattern.test(detail) ||
      foreignCurrency.test(detail) ||
      /\b(?:approx(?:imately)?|about|around|up to|at least|between)\b/i.test(
        detail,
      )
    )
      continue;

    const match =
      /^(?:is\s+|of\s+)?(?:(₹|INR\b|Rs\.?)\s*)?(\d(?:\d|,)*(?:\.\d+)?)\s*(LPA\b|lakhs?\b|lacs?\b)?\s*(\/\s*(?:month|year|mo\b|yr\b)|per\s+(?:month|year|annum)|monthly\b|annually\b)?/i.exec(
        detail,
      );
    if (!match) continue;

    const [, currency, amount, unit, period] = match;
    if (
      amount.includes(",") &&
      !/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$|^\d{1,2}(?:,\d{2})+,\d{3}(?:\.\d+)?$/.test(
        amount,
      )
    )
      continue;
    const isLpa = /^lpa$/i.test(unit ?? "");
    const isMonthly = /month|\/\s*mo\b/i.test(period ?? periodHint ?? "");
    const isAnnual =
      isLpa || /year|annum|annual|\/\s*yr\b/i.test(period ?? periodHint ?? "");
    if (
      (!currency && !isLpa) ||
      isMonthly === isAnnual ||
      (periodHint && period && /monthly/i.test(periodHint) !== isMonthly)
    )
      continue;

    result.push(
      round(
        Number(amount.replace(/,/g, "")) *
          (unit ? 1 : 1 / 100_000) *
          (isMonthly ? 12 : 1),
      ),
    );
  }
  return result;
}

function experienceValues(quote: string) {
  if (rangePattern.test(quote)) return [];
  const match =
    /(?:\b(?:total|overall)\s+(?:work\s+)?experience\b|^experience\b)\s*[:=]?\s*(?:is\s+)?(?:(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\b(?:\s*(?:and\s+)?(\d+)\s*(?:months?|mos?)\b)?|(\d+)\s*(?:months?|mos?)\b)/i.exec(
      quote,
    ) ??
    /\b(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\s+of\s+(?:(?:total|overall)\s+)?experience\b/i.exec(
      quote,
    );
  if (!match) return [];
  return [
    round(Number(match[1] ?? 0) + Number(match[2] ?? match[3] ?? 0) / 12),
  ];
}

function noticeValues(
  field: "noticePeriodDays" | "earliestJoiningDays",
  quote: string,
) {
  if (rangePattern.test(quote)) return [];
  const pattern =
    field === "noticePeriodDays"
      ? /\b(?:notice(?: period)?|np)\b\s*[:=]?\s*(?:is\s+|of\s+)?(?:(\d+)\s*(?:days?|d)\b|(immediate(?:ly)?|no notice)\b)/gi
      : /\b(?:early release|earliest join(?:ing)?|can join|could join|join in|released in|available to join)\b\s*[:=]?\s*(?:(?:is|in|of|within)\s+)?(?:(\d+)\s*(?:days?|d)\b|(immediate(?:ly)?)\b)/gi;
  return Array.from(quote.matchAll(pattern), ([, days, immediate]) =>
    immediate ? 0 : Number(days),
  );
}

function workingDates(quote: string) {
  const context =
    /\b(?:last working (?:date|day)|lwd)\b\s*[:=]?\s*(?:is\s+|on\s+)?(.*)/i.exec(
      quote,
    )?.[1];
  if (!context) return [];
  const isoDate = /^\d{4}-\d{2}-\d{2}\b/.exec(context)?.[0];
  if (isoDate) return [isoDate];

  const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\s+(\d{4})\b/i.exec(
    context,
  );
  const monthFirst =
    /^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i.exec(context);
  if (!dayFirst && !monthFirst) return [];

  const day = dayFirst?.[1] ?? monthFirst?.[2] ?? "";
  const monthName = dayFirst?.[2] ?? monthFirst?.[1] ?? "";
  const year = dayFirst?.[3] ?? monthFirst?.[3];
  const normalizedMonth = monthName.toLowerCase();
  const month =
    monthNames.findIndex(
      (name) =>
        name === normalizedMonth || name.slice(0, 3) === normalizedMonth,
    ) + 1;
  return month
    ? [`${year}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`]
    : [];
}

export function explicitEvidenceValues(
  field: CandidateFieldKey,
  quote: string,
): (number | string)[] {
  switch (field) {
    case "currentCtcLpa":
    case "expectedCtcLpa":
      return salaryValues(field, quote);
    case "totalExperienceYears":
      return experienceValues(quote);
    case "noticePeriodDays":
    case "earliestJoiningDays":
      return noticeValues(field, quote);
    case "lastWorkingDate":
      return workingDates(quote);
    default:
      return [];
  }
}

export function requiresExplicitNormalization(field: CandidateFieldKey) {
  return (
    field === "currentCtcLpa" ||
    field === "expectedCtcLpa" ||
    field === "totalExperienceYears" ||
    field === "noticePeriodDays" ||
    field === "earliestJoiningDays" ||
    field === "lastWorkingDate"
  );
}
