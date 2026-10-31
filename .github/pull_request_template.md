## Summary

- **What changed:** 
- **Why this change is needed:** 

## Type of change

- [ ] Feature (new pipeline capability)
- [ ] Bug fix (resolves an existing issue)
- [ ] Refactor (performance or structure improvements)
- [ ] Docs (ADR, phase notes, guides)
- [ ] CI/CD & Infra

## Architectural Invariant Checklist

- [ ] **No In-Memory Video Buffering**: Streams flow MinIO ◄► FFmpeg via `io.Copy` pipes; no `io.ReadAll` or `bytes.Buffer` for media.
- [ ] **No DB Polling**: Live progress is derived from FFmpeg stderr and streamed through Kafka/Redis/SSE.
- [ ] **Task DAG & Derived State**: Job status is derived on query from `tasks` table; never stored redundantly.
- [ ] **Decoupled Sidecars**: Python OpenCV worker remains async and outside the critical transcode path.
- [ ] **Schema Conformance**: Kafka payloads match schemas in `shared/contracts/`.

## Test Plan

- [ ] `cd apps/api && go vet ./... && go build ./cmd/...`
- [ ] `cd apps/web && pnpm exec tsc --noEmit`
- [ ] `docker compose config`
- [ ] Manual verification in dashboard / Postman

## Documentation & Decisions

- [ ] Incremental phase documentation updated in `phase/{N}.md`
- [ ] Architectural decisions recorded in `decisions.md` (if applicable)
