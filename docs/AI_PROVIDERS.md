# AI providers

RowReady selects an AI provider and model on the server. Switching providers changes who processes extracted resume text and screening notes. The dashboard names the primary and any enabled fallback before a recruiter submits candidate data. Review retention, residency and data-use terms for every enabled processor and ensure you are authorized to send candidate data there. For OpenRouter, this includes its selected upstream provider. With a local Ollama server, sources go to the Ollama host you configure.

## Selection and extraction

```text
src/lib/ai/
  ai-config.ts                         Zod validation and dashboard disclosure
  ai-errors.ts                         Provider-independent errors
  model-provider.ts                    Shared ModelProvider contract and adapter types
  provider-factory.ts                  Resolves and injects configured adapters
  provider-policy.ts                   Deadline, retries, fallback and attempt records
  provider-registry.ts                 Provider settings, labels and adapter selection
  structured-output.ts                 Schema projection and strict JSON parsing
  providers/
    anthropic-provider.ts              Anthropic Messages API
    chat-completions-provider.ts       OpenAI, Groq, Mistral and OpenRouter
    gemini-provider.ts                 Google GenAI SDK
    ollama-provider.ts                 Ollama native chat API
    provider-http.ts                   Shared fetch, cancellation and HTTP error handling
```

The API authenticates the request, validates its input and injects the configured `ModelProvider` into the extraction service. The service reserves one credit and sends the existing extraction instructions separately from the labeled resume and notes. The policy hands the request to an adapter. The adapter normalizes the response text and token counts. The policy parses JSON and validates the canonical Zod shape before reporting success. The extraction service still verifies source quotes, compares conflicting values and constructs the candidate result.

Gemini uses the installed Google SDK. The other adapters use Node’s built-in `fetch`. LangChain.js was evaluated for structured output, but the existing interface already covers injection and testing. The protocols need different settings for structured output, routing and refusal handling, so direct adapters keep those differences local without adding framework dependencies. LangGraph would add orchestration to a single extraction operation with a bounded fallback.

## Setup and switching

Set `AI_PROVIDER` and `AI_MODEL` in the local environment or deployment settings. Use a model ID available to your account and compatible with the configured output mode. Keep credentials server-side. Restart a self-hosted Node process or redeploy if your host applies environment changes only to new deployments. No code, database migration or template change is required to switch providers. An existing Gemini installation can keep `GEMINI_API_KEY` and `GEMINI_MODEL`. With `AI_PROVIDER` omitted, Gemini is selected, and `AI_MODEL` takes precedence over `GEMINI_MODEL`.

Examples below use illustrative model IDs. Check current availability and pricing before choosing a model.

```dotenv
# Google Gemini
AI_PROVIDER=gemini
AI_MODEL=gemini-2.5-flash
GEMINI_API_KEY=replace-with-your-key
```

```dotenv
# OpenAI
AI_PROVIDER=openai
AI_MODEL=gpt-4.1-mini
OPENAI_API_KEY=replace-with-your-key
```

```dotenv
# Groq
AI_PROVIDER=groq
AI_MODEL=llama-3.3-70b-versatile
GROQ_API_KEY=replace-with-your-key
```

```dotenv
# Mistral
AI_PROVIDER=mistral
AI_MODEL=mistral-small-latest
MISTRAL_API_KEY=replace-with-your-key
```

```dotenv
# Anthropic Claude
AI_PROVIDER=anthropic
AI_MODEL=claude-sonnet-4-6
ANTHROPIC_API_KEY=replace-with-your-key
```

```dotenv
# OpenRouter
AI_PROVIDER=openrouter
AI_MODEL=openai/gpt-4.1-mini
OPENROUTER_API_KEY=replace-with-your-key
```

```dotenv
# Ollama
AI_PROVIDER=ollama
AI_MODEL=qwen2.5:7b
OLLAMA_BASE_URL=http://localhost:11434
```

All providers default to native JSON Schema except Groq, which defaults to JSON-object mode because schema support varies by model. Set `AI_OUTPUT_MODE=schema` when using an eligible Groq model. Use `json` for models with JSON-object mode or `prompt` for models that need instructions to return JSON. Anthropic supports `schema` and `prompt` here. The same Zod validation and evidence checks apply across all modes. OpenRouter requires the endpoint to honor the requested parameters and disables its automatic upstream fallback. OpenRouter still selects an upstream endpoint for the initial request.

### Ollama on a local network

Install Ollama and pull the exact model you configured, for example `ollama pull qwen2.5:7b`. Start Ollama with `ollama serve` if it is not already running. For Docker or a separate machine, use a trusted origin reachable from the **Next.js server**, such as `http://ollama:11434` on a private Docker network. Set `OLLAMA_BASE_URL` to an HTTP(S) origin with no path, credentials, query or fragment. Only server configuration can set this URL. Keep the service on an authorized private network. The other providers use fixed API endpoints.

## Automatic fallback and limits

Enable a secondary processor only when authorized for the same candidate data. A fallback needs its own explicit provider and model and, for a hosted provider, its API key.

```dotenv
AI_PROVIDER=groq
AI_MODEL=llama-3.3-70b-versatile
GROQ_API_KEY=replace-with-your-groq-key

AI_FALLBACK_ENABLED=true
AI_FALLBACK_PROVIDER=gemini
AI_FALLBACK_MODEL=gemini-2.5-flash
GEMINI_API_KEY=replace-with-your-gemini-key
```

Use `AI_FALLBACK_OUTPUT_MODE` to override the secondary model’s output mode. `AI_FALLBACK_ENABLED` defaults to `false`, and disabled provider settings are ignored. Fallback applies to provider rate limits, temporary outages, network failures and deadlines. Invalid input, invalid output, provider or app quota exhaustion, model or credential errors, safety refusals, and client cancellation end the request. If both providers are tried and fail with eligible transient errors, the API returns `ALL_PROVIDERS_FAILED`.

| Setting                | Default | Accepted range and behavior                                                                                                                               |
| ---------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AI_TIMEOUT_MS`        | `20000` | 1,000–25,000 ms for the entire AI operation. If fallback is enabled, the primary gets at most 60% of the budget. The fallback can use the remaining time. |
| `AI_MAX_RETRIES`       | `1`     | 0–2 retries shared by both providers. Each receives at most one initial attempt.                                                                          |
| `AI_MAX_OUTPUT_TOKENS` | `4096`  | 256–8,192 per provider attempt, subject to the chosen model’s limits.                                                                                     |

Retries use exponential backoff with jitter and honor a usable HTTP `Retry-After` when the transport exposes it. The policy skips retries when the delay cannot fit in that provider’s remaining budget. The application reserves one extraction credit, completes it on success or refunds it once if the request fails. Duplicate request IDs are still blocked, and a refunded request counts toward the daily request limit. A remote provider may continue work or bill for a call after the local abort. Use provider-side budget alerts and limits.

Server logs emit an `ai.provider_attempt` event per attempted call with the server request ID, configured provider and model, elapsed time, retry and fallback status, safe error category and token counts when reported. These events contain no candidate sources, prompts, responses or keys. PostgreSQL continues to hold request and credit state only.

## Troubleshooting and verification

- An unavailable dashboard button indicates the enabled provider settings failed validation. Check the selected model, its matching key and any enabled fallback settings, then restart or redeploy.
- For an invalid model or unusable result, confirm model access, supported output mode and the output token budget. A model that only supports prompt-based JSON may fail format validation more often.
- Hosted rate and quota errors can share an HTTP status. The adapters recognize explicit billing and quota codes. A generic upstream 429 without such details is treated as a rate limit.
- For Ollama timeouts, try a smaller model, keep the model warm and measure inference from the Node host. The application deadline stays bounded.
- Automated tests use synthetic fixtures and mock every provider endpoint. In an isolated environment, authorize any billable calls before running `AI_LIVE_SMOKE=1 npm run ai:smoke`. The check sends one fictional candidate to the configured primary with retries and fallback disabled. Run providers individually by changing the environment. The command skips the call without the opt-in flag.

Model capabilities and release IDs can change. This milestone verifies the application contracts with fixtures. Live extraction quality, latency, retention and pricing depend on the model, account and deployment. The baseline exact-match evaluation on a larger labeled dataset remains a separate check.

## Adding a provider

Add an entry in `provider-registry.ts` with its label, credential variable, supported modes and adapter factory. Reuse the chat-completions adapter for a compatible API with a fixed endpoint. Otherwise add an adapter that implements `ProviderAdapter`, enforces the supplied token cap, forwards the abort signal and returns normalized text and usage. Map documented error and refusal states to `AiError`. Add protocol fixtures and document the environment variable and data processor. The extraction pipeline continues to use the same `ModelProvider` interface.

## Official references

- [Google Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output)
- [OpenAI Chat Completions](https://platform.openai.com/docs/api-reference/chat/create)
- [Groq structured output](https://console.groq.com/docs/structured-outputs)
- [Mistral API specification](https://docs.mistral.ai/openapi.yaml)
- [Anthropic structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- [OpenRouter provider routing](https://openrouter.ai/docs/guides/routing/provider-selection)
- [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs)
- [LangChain.js structured output](https://docs.langchain.com/oss/javascript/langchain/structured-output)
