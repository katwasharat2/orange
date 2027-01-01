const fallbackNotes = "Candidate: Sky Example";
const originalFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.origin === "https://api.openai.com") {
    const request = new Request(input, init);
    const payload = await request.json();
    const { notes } = JSON.parse(payload?.messages?.[1]?.content ?? "{}");
    if (
      url.pathname !== "/v1/chat/completions" ||
      request.headers.get("authorization") !== "Bearer synthetic-openai-key" ||
      payload?.model !== "openai-e2e" ||
      payload?.response_format?.type !== "json_schema" ||
      notes !== fallbackNotes
    ) {
      return Response.json(
        { error: { code: "invalid_request" } },
        { status: 400 },
      );
    }
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify(fixtureCandidate("notes", "Sky Example")),
          },
          finish_reason: "stop",
        },
      ],
    });
  }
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

  if (notes === fallbackNotes) {
    return Response.json(
      { error: { code: 429, status: "RESOURCE_EXHAUSTED" } },
      { status: 429 },
    );
  }

  const result =
    notes === "Malformed response fixture"
      ? { unexpected: true }
      : fixtureCandidate(resume ? "resume" : "notes", "River Example");
  return Response.json({
    candidates: [
      {
        content: { role: "model", parts: [{ text: JSON.stringify(result) }] },
        finishReason: "STOP",
      },
    ],
  });
};

function fixtureCandidate(source, name) {
  return {
    candidateCount: "one",
    facts: [
      {
        field: "fullName",
        value: name,
        status: "present",
        quotes: [{ source, quote: `Candidate: ${name}` }],
      },
      {
        field: "expectedCtcLpa",
        value: 16,
        status: "present",
        quotes: [{ source, quote: "Expected CTC: 16 LPA" }],
      },
      {
        field: "noticePeriodDays",
        value: 60,
        status: "present",
        quotes: [{ source, quote: "Official notice: 60 days" }],
      },
      {
        field: "earliestJoiningDays",
        value: 30,
        status: "needs_review",
        quotes: [{ source: "notes", quote: "Might be released in 30 days" }],
      },
    ],
  };
}
