# Rendrift — Multi-Agent Engineering Protocols (AGENTS.md)

This document establishes the guidelines, roles, boundaries, and validation requirements for all AI agents working across the **Rendrift** codebase.

---

## 1. Operating Rules for Agents

1. **Maintain Invariant Integrity:**
   - Never introduce code that reads entire video streams into memory buffers (`bytes.Buffer`, `io.ReadAll`, etc.).
   - Never write database polling loops for progress tracking.
   - Never store duplicate job states that can diverge from the `tasks` table.

2. **Incremental Phase Logging:**
   - Any modification or newly implemented feature must be logged in:
     - `decisions.md`: Update or add an ADR capturing what was built, why, and the trade-offs.
     - `phase/{N}.md`: Append or increment phase notes detailing exact changes.

3. **Type Safety & Schema Synchronization:**
   - All shared Kafka event structures must match the contracts defined in `shared/contracts/`.
   - Go structs in `apps/api/internal/models/` and Python models in `workers/thumbnails/app/` must stay synchronized.

4. **Preserve Documentation & Comments:**
   - Keep existing inline architectural comments, SQL schema annotations, and docstrings intact.

---

## 2. Specialized Subagent Roles

When dividing tasks among subagents, observe these role constraints:

| Role | Permitted Scope | Deliverable |
| :--- | :--- | :--- |
| **Infra & DevOps** | `compose.yaml`, `.env.example`, Dockerfiles, `apps/api/migrations/*` | Verified container definitions with passing healthchecks. |
| **Go Core Engineer** | `apps/api/*` | Idiomatic Go code, context cancellation support, goroutine leak protection, unit tests. |
| **Python Sidecar Engineer** | `workers/thumbnails/*` | Efficient OpenCV image processing scripts, Kafka consumer with graceful shutdown. |
| **Frontend Engineer** | `apps/web/*` | Clean Next.js 14 App Router components, Tailwind CSS styling, SSE subscriptions, HLS.js video player. |
| **Reviewer / Verifier** | Read-only across repository | Verifies against the 7 core architectural constraints before code merges. |

---

## 3. Pre-Commit Verification Checklist

Before reporting completion on any engineering task:
- [ ] No in-memory buffering for video processing.
- [ ] Goroutines exit cleanly on context cancellation.
- [ ] Kafka topics, partition keys, and serialization match contracts.
- [ ] Database queries use parameterized queries (prevent SQL injection).
- [ ] Code builds without compiler errors or lint regressions.
- [ ] Incremental phase documentation updated in `phase/` and `decisions.md`.
