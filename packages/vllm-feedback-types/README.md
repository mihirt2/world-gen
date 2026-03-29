# vLLM Feedback Types

Shared request, response, health, and streaming types for the isolated vLLM feedback prototype.

This package is intentionally small and optional. It exists only to keep:

- [services/vllm-feedback-service](../../services/vllm-feedback-service/README.md)
- [apps/vllm-ui-prototype](../../apps/vllm-ui-prototype/README.md)

on the same contract without touching the production runtime.

## Main exports

- `FeedbackRequest`
- `FeedbackResponse`
- `FeedbackHealth`
- `FeedbackStreamEvent`
- `assertFeedbackRequest(...)`
- `assertFeedbackResponse(...)`
- `assertFeedbackHealth(...)`
- `assertFeedbackStreamEvent(...)`

## Feedback shape

Structured feedback always returns:

- `summary`
- `suggestions`
- `warnings`
- `followUpQuestions`
- `structuredTags`
- `qualityScore`
- `revisedPrompt`

`qualityScore` is normalized to a `0-100` range.

## Tests

```bash
pnpm --filter @world-gen/vllm-feedback-types test
pnpm --filter @world-gen/vllm-feedback-types typecheck
```
