# Phase 1 Unit & Integration Test Report — Ticketing Management Tool

**Post-Final-Edit Execution Date:** 2026-12-11  
**Total Executed Tests:** **437** automated tests (`315` backend unit/controller/service + `11` backend serverless E2E + `111` frontend Vitest component/context/service tests), plus **51** live QA API/PostgreSQL tests & **8** concurrency tests.

---

## 1. Overall Suite Summary (After Final Edits)

| Suite | Command | Passed / Total | Duration |
|---|---|---|---|
| **Backend Unit & Coverage** | `npm --prefix ticketing-tool/backend run test:cov -- --runInBand` | **42 / 42 suites, 315 / 315 tests** | `28.472 s` |
| **Backend Serverless E2E** | `npm --prefix ticketing-tool/backend run test:e2e` | **1 / 1 suite, 11 / 11 tests** | `8.352 s` |
| **Frontend Vitest & Coverage** | `npm --prefix ticketing-tool/frontend test -- --run --coverage` | **38 / 38 files, 111 / 111 tests** | `48.33 s` |
| **Backend TypeScript Check** | `npx --prefix ticketing-tool/backend tsc -p ... --noEmit` | **Exit 0** | — |
| **Frontend TypeScript Check** | `npx --prefix ticketing-tool/frontend tsc -p ... --noEmit` | **Exit 0** | — |
| **Backend Production Build** | `npm --prefix ticketing-tool/backend run build` | **Exit 0** | — |
| **Frontend Production Build** | `npm --prefix ticketing-tool/frontend run build` | **Exit 0** (`2282` modules) | `5.17 s` |

---

## 2. Coverage Metrics (Observed Post-Edit Reports)

### Overall Percentages

| Layer | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| **Backend (`src/`)** | **96.14%** | **81.59%** | **96.40%** | **96.21%** |
| **Frontend (`src/`)** | **71.23%** | **60.55%** | **62.24%** | **73.10%** |

### Backend Module Coverage Breakdown (`jest --coverage`)

| Module / Directory | % Stmts | % Branch | % Funcs | % Lines |
|---|---|---|---|---|
| `src` (root app/serverless) | 78.43 | 66.66 | 69.23 | 77.08 |
| `src/activity` | 100 | 92.68 | 100 | 100 |
| `src/attachments` | 100 | 99.27 | 100 | 100 |
| `src/attachments/storage` | 100 | 90.74 | 100 | 100 |
| `src/auth` | 96.87 | 92.00 | 94.11 | 96.66 |
| `src/common/filters` | 100 | 80.00 | 100 | 100 |
| `src/common/guards` | 100 | 100 | 100 | 100 |
| `src/common/middleware` | 92.42 | 76.59 | 100 | 92.30 |
| `src/epics` | 95.69 | 86.17 | 100 | 95.34 |
| `src/issues` | 93.46 | 82.22 | 93.93 | 94.13 |
| `src/kanban` | 95.75 | 87.50 | 100 | 96.75 |
| `src/notifications` | 100 | 95.83 | 100 | 100 |
| `src/prisma` | 100 | 50.00 | 100 | 100 |
| `src/projects` | 100 | 91.93 | 100 | 100 |
| `src/reports` | 96.90 | 71.42 | 100 | 96.70 |
| `src/saved-filters` | 96.72 | 70.00 | 100 | 98.11 |
| `src/search` | 94.69 | 64.10 | 100 | 94.05 |
| `src/settings` | 98.43 | 79.16 | 100 | 98.21 |
| `src/sprints` | 97.76 | 83.01 | 100 | 98.12 |
| `src/system` | 94.09 | 74.60 | 93.93 | 93.75 |
| `src/users` | 97.51 | 84.80 | 100 | 97.29 |

### Frontend Area Coverage Breakdown (`vitest --coverage`)

| Frontend Directory | % Stmts | % Branch | % Funcs | % Lines | Coverage Gap Notes |
|---|---|---|---|---|---|
| `src/App.tsx` | 63.91 | 88.88 | 32.65 | 94.91 | Lazy route loader callbacks covered across route specs |
| `src/components/common` | 100 | 99.00 | 100 | 100 | Full coverage across badges, modal, toast, switcher form |
| `src/components/issue` | 84.95 | 78.26 | 66.66 | 84.46 | — |
| `src/components/layout` | 82.81 | 84.37 | 72.41 | 81.48 | — |
| `src/components/topbar` | 78.84 | 66.66 | 76.11 | 79.45 | — |
| `src/context/AppContext.tsx` | 71.27 | 49.85 | 72.87 | 73.79 | Error fallback/localStorage offline branches |
| `src/pages` | 61.50 | 56.94 | 49.02 | 62.51 | Largest pages (`AdminPanelPage` 47.9%, `IssueDetailPage` 50%, `ProjectDetailPage` 48.7%) have lower branch coverage |
| `src/services` | 94.93 | 69.23 | 99.32 | 97.29 | `rbac.ts` at `100%` |

---

## 3. Regression Tests Added During Phase 1

- **Backend Specs Updated:**
  - `backend/src/issues/issues.service.spec.ts`: `$queryRaw` lock + re-read duplicate escalation guard (`TT-CONC-001`), public comment `firstRespondedAt` stamping (`TT-API-003`), initial `Resolved` `resolvedAt` stamping (`TT-API-005`).
  - `backend/src/users/users.service.spec.ts`: last `Admin` role demotion protection (`TT-API-001`).
  - `backend/src/projects/projects.service.spec.ts`: invalid `memberIds` rejection (`TT-API-002`) & post-delete physical attachment cleanup (`TT-API-011`).
  - `backend/src/kanban/kanban.service.spec.ts`: cross-project and nonexistent `targetSprintId` rejection (`TT-API-006`).
  - `backend/src/sprints/sprints.service.spec.ts`: reading issues from completed sprints (`TT-API-007`).
  - `backend/src/search/search.service.spec.ts`: `type=all` `page > 1` offset pagination (`TT-API-008`).
  - `backend/src/reports/reports.service.spec.ts`: resolved issue SLA evaluation against `resolvedAt` (`TT-API-012`).
  - `backend/src/system/system.service.spec.ts`: `memberIds` export serialization & import restoration (`TT-API-009`).
  - `backend/src/common/middleware/security.middleware.spec.ts`: `Retry-After` header verification on HTTP 429 (`TT-SEC-001`).
  - `backend/src/auth/auth.controller.spec.ts`: `resolveJwtSecret()` production fallback refusal (`TT-SEC-002`).
- **Frontend Specs Updated:**
  - `frontend/src/pages/KanbanBoard.test.tsx`: `serverBoardIssues` rollback when `updateIssue` returns `false` (`TT-UI-001`).
  - `frontend/src/pages/SettingsPage.test.tsx`: authenticated `resetFactory()` error aborts local reset with error toast (`TT-UI-002`).
  - `frontend/src/pages/AdminPanelPage.test.tsx`: rejected SLA save triggers error toast without false success (`TT-UI-003`).
  - `frontend/src/pages/BacklogPage.test.tsx`: failed `createSprint` (`null`) preserves modal & draft (`TT-UI-004`).
  - `frontend/src/pages/EpicsPage.test.tsx`: clearing epic `dueDate` dispatches `dueDate: null` (`TT-UI-005`).
  - `frontend/src/services/storage.test.ts`: asserts clean `Response breached · ` SLA label without mojibake (`TT-UI-006`).
  - `frontend/src/context/AppContext.test.tsx`: verifies `deleteProject` cascades local issues/sprints/epics cleanup & `createSprint` returns `null` on authenticated failure (`TT-UI-004`, `TT-UI-007`).
