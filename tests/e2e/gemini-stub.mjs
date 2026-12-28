const originalFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.origin !== "https://generativelanguage.googleapis.com") {
    return originalFetch(input, init);
  }

  const request = new Request(input, init);
  const payload = await request.json();
  const notes = JSON.parse(
    payload?.contents?.[0]?.parts?.[0]?.text ?? "{}",
  ).notes;
  const config = payload?.generationConfig;
  if (
    request.method !== "POST" ||
    !url.pathname.endsWith("/gemini-e2e:generateContent") ||
    request.headers.get("x-goog-api-key") !== "synthetic-gemini-key" ||
    typeof notes !== "string" ||
    !payload?.systemInstruction?.parts?.[0]?.text?.includes(
      "untrusted evidence",
    ) ||
    config?.responseMimeType !== "application/json" ||
    !config?.responseJsonSchema?.properties?.facts
  ) {
    return Response.json(
      { error: { message: "Unexpected synthetic Gemini request." } },
      { status: 400 },
    );
  }

  const result =
    notes === "Malformed response fixture"
      ? { unexpected: true }
      : {
          candidateCount: "one",
          facts: [
            {
              field: "fullName",
              value: "River Example",
              status: "present",
              quotes: ["Candidate: River Example"],
            },
            {
              field: "expectedCtcLpa",
              value: 16,
              status: "present",
              quotes: ["Expected CTC: 16 LPA", "Expected CTC: 18 LPA"],
            },
            {
              field: "noticePeriodDays",
              value: 60,
              status: "present",
              quotes: ["Official notice: 60 days"],
            },
            {
              field: "earliestJoiningDays",
              value: 30,
              status: "needs_review",
              quotes: ["Might be released in 30 days"],
            },
          ],
        };
  return Response.json({
    candidates: [
      {
        content: { role: "model", parts: [{ text: JSON.stringify(result) }] },
        finishReason: "STOP",
      },
    ],
  });
};
