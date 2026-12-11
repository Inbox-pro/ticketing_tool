# Phase 1 PostgreSQL & Prisma Database Test Report — Ticketing Management Tool

**Database Engine:** Isolated PostgreSQL 18.6 (`127.0.0.1:55432`, DB `ticketing_qa`)  
**ORM:** Prisma `6.19.3` (`backend/prisma/schema.prisma`)  
**Isolation Guarantee:** Production / default port `5432` was never targeted or mutated; QA cluster ran exclusively inside scratch directory `pg_qa_data` bound to loopback `127.0.0.1:55432` and stopped cleanly (`PG_STOP_STATUS=3`).

---

## 1. Migration Replay & Schema Integrity

- **Migration Replay (`npx prisma migrate deploy`):** All **5** migrations applied cleanly on fresh QA cluster (`MIGRATE_DEPLOY_EXIT=0`, `prisma migrate status`: `Database schema is up to date`).
- **Schema Regression Check:** `migrations.spec.ts` passed inside Jest.
- **Database Seed (`prisma/seed.ts`):** Seeded **8** users, **5** projects, **5** sprints, **6** epics, **50** issues, and **1** `Settings` singleton.
- **Final Post-Fix SQL Inspection (`psql -f qa_db_check.sql`):**

| Metric | Observed Result |
|---|---|
| Public Tables | **15** (13 Prisma models + `_ProjectMembers` M2M + `_prisma_migrations`) |
| Indexes (`pg_indexes`) | **46** (including partial unique index `Sprint_one_active_per_project_idx`) |
| Foreign Keys (`table_constraints`) | **23** |
| Seeded `User` rows | **8** |
| Seeded `Project` rows | **5** |
| Seeded `Issue` rows | **50** |
| Seeded `Sprint` rows | **5** |
| Seeded `Epic` rows | **6** |
| `Settings` rows | **1** (`singleton`) |
| Applied Migrations | **5** |

---

## 2. Prisma Models Audited (`13 Models`, `11 Enums`)

| Model | Key Constraints / Relations Audited | Findings / Status |
|---|---|---|
| `User` | `@unique email`, role/status/supportLevels enums, password hashes excluded from API | **VERIFIED** (`TT-API-001` last-Admin update fixed) |
| `Project` | `@unique key`, `leadId -> User`, implicit M2M `members` (`_ProjectMembers`) | **VERIFIED** (`TT-API-002`, `TT-API-009`, `TT-API-011` fixed) |
| `Sprint` | Partial unique index (`projectId WHERE status = 'active'`) enforcing max 1 active sprint/project | **VERIFIED** (`TT-API-007` read bug fixed) |
| `Epic` | Cross-project assignment checks, nullable `dueDate` clear support | **VERIFIED** (`TT-UI-005` `UpdateEpicDto` null clear fixed) |
| `Issue` | Composite prefix ID (`QAA-1001`) with `P2002` retry, SLA hours, `firstRespondedAt`, `resolvedAt` | **VERIFIED** (`TT-API-003`, `TT-API-005`, `TT-CONC-001` fixed) |
| `EscalationRecord` | Immutable escalation history (`fromLevel`, `toLevel`, `escalatedByUserId`, `assignedToUserId`) | **VERIFIED** (duplicate record race fixed via `FOR UPDATE`) |
| `Comment` | `type` (`public` / `internal`), author/PM/Admin authorization | **VERIFIED** (`firstRespondedAt` DB update fixed) |
| `Attachment` | Metadata persistence linked to `Issue` (`onDelete: Cascade`), physical unlink after DB delete | **VERIFIED** (project & issue cascade binary cleanup fixed) |
| `ActivityEvent` | Append-only audit trail (`created`, `status_changed`, `escalated`, `commented`, `attachment_*`, `SYSTEM_*`) | **VERIFIED** |
| `Notification` | Indexed `[userId, read]`, owner-scoped mark-as-read | **VERIFIED** |
| `SavedFilter` | `userId` index & owner isolation | **VERIFIED** |
| `PasswordResetToken` | `@unique tokenHash` (SHA-256), `pg_advisory_xact_lock` replacement, single-use expiry check | **VERIFIED** |
| `Settings` | Singleton ID `"singleton"`, SLA policy tiers (`L1/L2/L3`), `rolePageAccess` JSON | **VERIFIED** (`DEFAULT_SETTINGS` reset alignment fixed) |

---

## 3. Bounded PostgreSQL Concurrency & Transaction Tests

Executed via `run_concurrency_audit.js` against live compiled NestJS (`127.0.0.1:4098/api`) and PostgreSQL `ticketing_qa` (`127.0.0.1:55432`):

| Test ID | Scenario | Pre-Fix Result | Post-Fix Result | DB State Verification |
|---|---|---|---|---|
| **CONC-01** | 3 simultaneous `POST /api/projects` with duplicate key `QAD` | 1x `201`, 2x `409` | **PASS** (`[201, 409, 409]`) | Exactly **1** row with `key='QAD'` |
| **CONC-02** | 4 simultaneous `POST /api/issues` in fresh project `QAC` (`P2002` retry) | 4x `201` | **PASS** (`[201, 201, 201, 201]`) | 4 distinct IDs (`QAC-1001`..`QAC-1004`) persisted |
| **CONC-03** | 3 simultaneous `POST /api/issues/:id/escalate` (`L1→L2`) on same issue | **FAIL (`TT-CONC-001`)**: 3x `200`, **3** `EscalationRecord` rows | **PASS** (`[400, 400, 200]`) | `SELECT ... FOR UPDATE` allowed exactly **1** `EscalationRecord` (`escRecords=1`) |
| **CONC-04** | 2 simultaneous `POST /api/sprints/:id/start` in same project | 1x `200`, 1x `409` | **PASS** (`[409, 200]`) | Partial unique index kept `activeCount=1` |
| **CONC-05** | Concurrent `PATCH /api/issues/:id` (title, priority) + Kanban status | 3x `200` | **PASS** (`[200, 200, 200]`) | Final DB row consistent (`Concurrent Title Update`, `Highest`, `In_Review`) |
| **CONC-06** | 4 concurrent `POST /api/issues/:id/comments` | 4x `201` | **PASS** (`[201, 201, 201, 201]`) | All **4** comments persisted |
| **CONC-07** | 3 concurrent `POST /api/issues/:id/attachments` | 3x `201` | **PASS** (`[201, 201, 201]`) | All **3** attachment rows persisted & cleaned up on delete |
| **CONC-08** | 4 concurrent cold `GET /api/settings` after deleting singleton row | 4x `200` | **PASS** (`[200, 200, 200, 200]`) | Singleton P2002 race handled cleanly; settings restored |
