# Phase 1 REST API & RBAC Test Report — Ticketing Management Tool

**Target Server:** Live compiled NestJS (`dist/src/app.module`) listening on `127.0.0.1:4099/api`  
**Database:** Isolated PostgreSQL 18.6 (`127.0.0.1:55432`, DB `ticketing_qa`)  
**Post-Fix Verification Run:** `2026-12-11T06:09:25Z` (`51/51` live verification assertions passed, `0` failures, `0` findings)  
**Total Endpoints Verified:** **83 / 83** (`80 PASSED`, `3 PARTIAL`, `0 FAILED`, `0 BLOCKED`)

---

## 1. Role-Based Access Control (RBAC) Verification Matrix (All 8 Roles)

Tested with 6 seeded active/seeded accounts + 2 synthetic active accounts (`Developer`, `Viewer`):

| Role | Account Tested | Protected Admin Routes (`POST /users`, `/system/export`, `/notifications/system-alert`) | PM Routes (`POST /projects`, `/epics`, `/sprints`, `DELETE /issues`) | Write Operations (`POST /issues`, `Kanban move`, `Attachments upload`) | Escalation (`POST /issues/:id/escalate`) | Read Operations (`GET /issues`, `/projects`, `/reports`, `/settings`) |
|---|---|---|---|---|---|---|
| **Admin** | `tejas@inbox.GoldMine.io` | **200/201 PASS** | **200/201 PASS** | **200/201 PASS** | **200 PASS** | **200 PASS** |
| **Project_Manager** | `vikram.r@inbox.GoldMine.io` | **403 PASS** (blocked on `/users` Admin create, `/system/export`, `/system/reset`, `/settings` `rolePageAccess`, `/notifications/system-alert`) | **200/201 PASS** (blocked `403` on `DELETE /projects/:id`) | **200/201 PASS** | **200 PASS** | **200 PASS** |
| **Support_Agent** | `rahul.s@inbox.GoldMine.io` | **403 PASS** | **403 PASS** | **200/201 PASS** | **200 PASS** | **200 PASS** |
| **Technical** | `priya.p@inbox.GoldMine.io` | **403 PASS** | **403 PASS** | **200/201 PASS** | **200 PASS** | **200 PASS** |
| **Engineer** | `amit.shah@inbox.GoldMine.io` | **403 PASS** | **403 PASS** | **200/201 PASS** | **200 PASS** | **200 PASS** |
| **Developer** | `qa.dev@test.local` (synthetic) | **403 PASS** | **403 PASS** | **200/201 PASS** | **403 PASS** | **200 PASS** |
| **QA** | `ananya.r@inbox.GoldMine.io` | **403 PASS** | **403 PASS** | **200/201 PASS** | **403 PASS** | **200 PASS** |
| **Viewer** | `qa.viewer@test.local` (synthetic) | **403 PASS** | **403 PASS** | **403 PASS** (issues, attachments, kanban, settings) | **403 PASS** | **200 PASS** (non-sensitive endpoints; zero password hashes leaked) |

---

## 2. Complete 83-Endpoint Inventory

| Module | HTTP Method | Endpoint | Required Role | Test Status | Evidence |
|---|---|---|---|---|---|
| **App** | `GET` | `/api` | Public | **PASSED** | `200 OK`, metadata returned |
| **App** | `GET` | `/api/health` | Public | **PASSED** | `200 OK`, `status: "ok"` |
| **Auth** | `POST` | `/api/auth/login` | Public | **PASSED** | `200` valid email/ID across all 8 roles; `401` bad password/user; `400` empty; `429` burst + `Retry-After` (`TT-SEC-001` fixed) |
| **Auth** | `GET` | `/api/auth/me` | Authenticated | **PASSED** | `200` valid JWT (no password hash); `401` missing/garbage/tampered JWT |
| **Auth** | `POST` | `/api/auth/logout` | Authenticated | **PASSED** | `200 OK` |
| **Auth** | `POST` | `/api/auth/forgot-password` | Public | **PARTIAL** | Live: `503` fail-closed when Resend unconfigured, `400` bad email; Resend delivery covered via mocked unit test (`auth.service.spec.ts`) |
| **Auth** | `POST` | `/api/auth/reset-password` | Public | **PASSED** | Live PostgreSQL `PasswordResetToken`: `200` valid, `400` invalid/expired/mismatch/reused, new password login `200` |
| **Users** | `GET` | `/api/users` | Authenticated | **PASSED** | `200`, pagination `?page=1&limit=5`, zero password hashes exposed |
| **Users** | `GET` | `/api/users/:id` | Authenticated | **PASSED** | `200` valid, `404` nonexistent, zero password hashes exposed |
| **Users** | `POST` | `/api/users` | `Admin`, `Project_Manager` | **PASSED** | `201` created, `409` duplicate email, `403` PM creating Admin & Developer role |
| **Users** | `PATCH` | `/api/users/:id` | Self / `Admin` / `Project_Manager` | **PASSED** | **FIXED (`TT-API-001`)**: `400` when demoting last Admin |
| **Users** | `DELETE` | `/api/users/:id` | `Admin` | **PASSED** | `400` last Admin protection, `200` disposable user deletion |
| **Users** | `PATCH` | `/api/users/:id/password` | Self / `Admin` | **PASSED** | `400` wrong current password, `200` self update, `403` cross-user by non-Admin, `200` Admin reset |
| **Projects** | `GET` | `/api/projects` | Authenticated | **PASSED** | `200` `?q=QAA` search & filtering |
| **Projects** | `GET` | `/api/projects/:id` | Authenticated | **PASSED** | `200` valid ID/key, `404` nonexistent |
| **Projects** | `POST` | `/api/projects` | `Admin`, `Project_Manager` | **PASSED** | `201` PM create, `409` duplicate key, `403` for all 6 non-Admin/PM roles, `400` unknown memberIds (`TT-API-002` fixed) |
| **Projects** | `PATCH` | `/api/projects/:id` | `Admin`, `Project_Manager` | **PASSED** | `200` valid update, `400` unknown `memberIds` (`TT-API-002` fixed) |
| **Projects** | `DELETE` | `/api/projects/:id` | `Admin` | **PASSED** | `403` PM denied; `200` Admin delete + **FIXED (`TT-API-011`)**: `orphanExists=false` binary cleanup verified |
| **Issues** | `POST` | `/api/issues` | All except `Viewer` | **PASSED** | `201` L1 SLA math verified; `403` Viewer; `resolvedAt` stamped if created `Resolved`/`Closed` (`TT-API-005` fixed) |
| **Issues** | `GET` | `/api/issues` | Authenticated | **PASSED** | `200` filtering, sorting (`sortBy`/`sortOrder`), pagination (`page`/`limit`) |
| **Issues** | `GET` | `/api/issues/:id` | Authenticated | **PASSED** | `200` detail with escalation history/SLA, `404` nonexistent |
| **Issues** | `PATCH` | `/api/issues/:id` | All except `Viewer` | **PASSED** | `200` Engineer resolves issue, persists `resolvedAt` |
| **Issues** | `PATCH` | `/api/issues/:id/status` | All except `Viewer` | **PASSED** | `200` transition & reopen (`resolvedAt` cleared cleanly) |
| **Issues** | `POST` | `/api/issues/:id/escalate` | `Admin`, `Project_Manager`, `Support_Agent`, `Technical`, `Engineer` | **PASSED** | `200` L1→L2→L3; `400` lateral/backward; `403` QA; **FIXED (`TT-CONC-001`)**: concurrent race prevented |
| **Issues** | `GET` | `/api/issues/:id/comments` | Authenticated | **PASSED** | `200` ordered comment list |
| **Issues** | `POST` | `/api/issues/:id/comments` | Authenticated | **PASSED** | `201` comment, `400` whitespace-only, **FIXED (`TT-API-003`)**: `firstRespondedAt` stamped in DB |
| **Issues** | `PATCH` | `/api/issues/:id/comments/:commentId` | Author / `Admin` / `Project_Manager` | **PASSED** | `200` author edit, `403` non-author edit |
| **Issues** | `DELETE` | `/api/issues/:id/comments/:commentId` | Author / `Admin` / `Project_Manager` | **PASSED** | `200` comment removed |
| **Issues** | `DELETE` | `/api/issues/:id` | `Admin`, `Project_Manager` | **PASSED** | `200` delete & attachment unlink (`403` non-Admin/PM in unit/RBAC checks) |
| **Attachments** | `POST` | `/api/issues/:issueId/attachments` | All except `Viewer` | **PASSED** | `201` PNG uploaded & filename sanitized (`receipt-proof.png`); `403` Viewer; `415` `.sh` script; `400` empty file |
| **Attachments** | `GET` | `/api/issues/:issueId/attachments` | Authenticated | **PASSED** | `200` list returned |
| **Attachments** | `GET` | `/api/attachments/:id` | Authenticated | **PASSED** | `200` metadata |
| **Attachments** | `GET` | `/api/attachments/:id/download` | Authenticated | **PASSED** | `200` binary stream + `X-Content-Type-Options: nosniff` + `Content-Disposition` |
| **Attachments** | `DELETE` | `/api/issues/:issueId/attachments/:attachmentId` | `Admin`, `Project_Manager` | **PASSED** | `403` Developer denied; `200` PM deleted DB row & disk binary |
| **Epics** | `POST` | `/api/epics` | `Admin`, `Project_Manager` | **PASSED** | `201` created; `403` Viewer denied |
| **Epics** | `GET` | `/api/epics` | Authenticated | **PASSED** | `200` filtered list |
| **Epics** | `GET` | `/api/epics/:id` | Authenticated | **PASSED** | `200` epic details + progress |
| **Epics** | `GET` | `/api/epics/:id/issues` | Authenticated | **PASSED** | `200` epic issues list |
| **Epics** | `PATCH` | `/api/epics/:id` | `Admin`, `Project_Manager` | **PASSED** | `200` update & **FIXED (`TT-UI-005`)**: clearing `dueDate: null` persisted in PostgreSQL |
| **Epics** | `DELETE` | `/api/epics/:id` | `Admin`, `Project_Manager` | **PASSED** | `200` deleted & unlinked |
| **Epics** | `POST` | `/api/epics/:id/issues/:issueId` | All except `Viewer` | **PASSED** | `200` linked issue to epic |
| **Epics** | `DELETE` | `/api/epics/:id/issues/:issueId` | All except `Viewer` | **PASSED** | `200` unlinked issue |
| **Sprints** | `POST` | `/api/sprints` | `Admin`, `Project_Manager` | **PASSED** | `201` created |
| **Sprints** | `GET` | `/api/sprints` | Authenticated | **PASSED** | `200` project filter |
| **Sprints** | `GET` | `/api/sprints/:id` | Authenticated | **PASSED** | `200` sprint detail |
| **Sprints** | `GET` | `/api/sprints/:id/issues` | Authenticated | **PASSED** | **FIXED (`TT-API-007`)**: `200 OK` for completed sprint as well as active/planned |
| **Sprints** | `GET` | `/api/sprints/:id/progress` | Authenticated | **PASSED** | `200` delivery & story-point metrics |
| **Sprints** | `PATCH` | `/api/sprints/:id` | `Admin`, `Project_Manager` | **PASSED** | `200` goal/date metadata update |
| **Sprints** | `POST` | `/api/sprints/:id/start` | `Admin`, `Project_Manager` | **PASSED** | `200` start, `409` concurrent/duplicate active sprint conflict |
| **Sprints** | `POST` | `/api/sprints/:id/complete` | `Admin`, `Project_Manager` | **PASSED** | `200` completed + unfinished issue carryover |
| **Sprints** | `PATCH` | `/api/sprints/:id/complete` | `Admin`, `Project_Manager` | **PASSED** | `200` alias route completed |
| **Sprints** | `DELETE` | `/api/sprints/:id` | `Admin`, `Project_Manager` | **PASSED** | `200` deleted |
| **Kanban** | `GET` | `/api/kanban/columns` | Authenticated | **PASSED** | `200` workflow columns |
| **Kanban** | `GET` | `/api/kanban/board` | Authenticated | **PASSED** | `200` filtered board issues |
| **Kanban** | `GET` | `/api/kanban/issues/:id` | Authenticated | **PASSED** | `200` issue detail |
| **Kanban** | `PATCH` | `/api/kanban/issues/:id/status` | All except `Viewer` | **PASSED** | `200` Developer update persisted; `403` Viewer denied |
| **Kanban** | `PATCH` | `/api/kanban/issues/:id/move` | All except `Viewer` | **PASSED** | **FIXED (`TT-API-006`)**: `400` rejecting cross-project `targetSprintId` |
| **Notifications** | `GET` | `/api/notifications` | Authenticated | **PASSED** | `200` user-scoped list |
| **Notifications** | `GET` | `/api/notifications/unread-count` | Authenticated | **PASSED** | `200` unread count |
| **Notifications** | `PATCH` | `/api/notifications/:id/read` | Owner | **PASSED** | `200` owner mark read; `404` cross-user IDOR denied |
| **Notifications** | `POST` | `/api/notifications/mark-all-read` | Authenticated | **PASSED** | `200` bulk mark read |
| **Notifications** | `POST` | `/api/notifications/system-alert` | `Admin` | **PASSED** | `200` Admin broadcast; `403` PM denied |
| **Activity** | `GET` | `/api/activity` | Authenticated | **PASSED** | `200` paginated feed (`limit=10`) |
| **Activity** | `GET` | `/api/activity/issues/:issueId` | Authenticated | **PASSED** | `200` audit trail |
| **Activity** | `GET` | `/api/issues/:issueId/activity` | Authenticated | **PASSED** | `200` alias audit trail |
| **Activity** | `GET` | `/api/activity/projects/:projectId` | Authenticated | **PASSED** | `200` project audit trail |
| **Activity** | `GET` | `/api/projects/:projectId/activity` | Authenticated | **PASSED** | `200` alias project audit trail |
| **SavedFilters** | `GET` | `/api/saved-filters` | Owner | **PASSED** | `200` user filters list |
| **SavedFilters** | `GET` | `/api/saved-filters/:id` | Owner | **PASSED** | `200` owner read; `403` cross-user IDOR denied |
| **SavedFilters** | `POST` | `/api/saved-filters` | Authenticated | **PASSED** | `201` created |
| **SavedFilters** | `PATCH` | `/api/saved-filters/:id` | Owner | **PASSED** | `200` updated |
| **SavedFilters** | `DELETE` | `/api/saved-filters/:id` | Owner | **PASSED** | `200` deleted |
| **Search** | `GET` | `/api/search` | Authenticated | **PASSED** | SQLi string safe `200`, empty no-hit `200`, **FIXED (`TT-API-008`)**: `type=all` paginates (`page=2` != `page=1`) |
| **Reports** | `GET` | `/api/reports/summary` | Authenticated | **PASSED** | Matches DB count (`53`) & **FIXED (`TT-API-012`)**: accurate historical resolved SLA compliance |
| **Reports** | `GET` | `/api/reports/sla` | Authenticated | **PASSED** | `200` resolution/response averages & SLA metrics |
| **Settings** | `GET` | `/api/settings` | Authenticated | **PASSED** | `200` singleton workspace & SLA config |
| **Settings** | `PATCH` | `/api/settings` | `Admin`, `Project_Manager` | **PASSED** | `200` Admin persisted update; `403` PM modifying `rolePageAccess`; `403` Viewer denied |
| **Settings** | `POST` | `/api/settings/reset` | `Admin`, `Project_Manager` | **PASSED** | `200` Admin reset (restored); `403` Viewer denied |
| **System** | `GET` | `/api/system/health` | Public | **PASSED** | `200 OK` with DB ping latency |
| **System** | `GET` | `/api/system/info` | Authenticated | **PASSED** | `200` sanitized runtime telemetry |
| **System** | `GET` | `/api/system/export` | `Admin` | **PASSED** | `200` snapshot without `$2b$` hashes, **FIXED (`TT-API-009`)**: includes `memberIds`; `403` PM denied |
| **System** | `POST` | `/api/system/import` | `Admin` | **PARTIAL** | Live: `400` malformed payload validation; full transactional restore + `memberIds` verified in `system.service.spec.ts` |
| **System** | `POST` | `/api/system/reset` | `Admin` (non-prod) | **PARTIAL** | Live: `403` PM denied; prod guard + `DEFAULT_SETTINGS` transactional reset verified in `system.service.spec.ts` |

---

## 3. Security Verification Summary

- **JWT & Secrets:** Tampered/missing/malformed tokens strictly return `401` across protected endpoints; `resolveJwtSecret()` (`TT-SEC-002`) throws in `NODE_ENV=production` if `JWT_SECRET` is absent or placeholder.
- **Passwords & User Responses:** Login, `GET /api/auth/me`, `GET /api/users`, `GET /api/users/:id`, and `GET /api/system/export` strip all password hashes.
- **Rate Limiting & Headers:** Security headers (`X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Strict-Transport-Security`, `X-Powered-By` stripped) verified live; auth burst limit returned `429` with `Retry-After` header (`TT-SEC-001` fixed).
- **IDOR / Privilege Escalation:** Cross-user `Notification` mark-read (`404`), cross-user `SavedFilter` read (`403`), PM creating `Admin` (`403`), PM updating `rolePageAccess` (`403`), PM deleting projects (`403`), and Viewer mutations (`403`) all enforced server-side.
- **Upload Security:** Traversal filenames (`../evil/receipt-proof.png`) sanitized (`receipt-proof.png`), `.sh` script rejected (`415`), `0`-byte file rejected (`400`), download enforces `X-Content-Type-Options: nosniff`.
