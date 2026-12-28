const originalFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.origin !== "https://generativelanguage.googleapis.com") {
    return originalFetch(input, init);
  }

  const request = new Request(input, init);
  const payload = await request.json();
  const { notes, resume } = JSON.parse(
    payload?.contents?.[0]?.parts?.[0]?.text ?? "{}",
  );
  const config = payload?.generationConfig;
  if (
    request.method !== "POST" ||
    !url.pathname.endsWith("/gemini-e2e:generateContent") ||
    request.headers.get("x-goog-api-key") !== "synthetic-gemini-key" ||
    typeof notes !== "string" ||
    (resume !== undefined && typeof resume !== "string") ||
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

  const candidateSource = resume ? "resume" : "notes";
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
              quotes: [
                { source: candidateSource, quote: "Candidate: River Example" },
              ],
            },
            {
              field: "expectedCtcLpa",
              value: 16,
              status: "present",
              quotes: [
                { source: candidateSource, quote: "Expected CTC: 16 LPA" },
              ],
            },
            {
              field: "noticePeriodDays",
              value: 60,
              status: "present",
              quotes: [
                { source: candidateSource, quote: "Official notice: 60 days" },
              ],
            },
            {
              field: "earliestJoiningDays",
              value: 30,
              status: "needs_review",
              quotes: [
                { source: "notes", quote: "Might be released in 30 days" },
              ],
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
