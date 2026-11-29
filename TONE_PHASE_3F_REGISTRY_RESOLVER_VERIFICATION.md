# TONE — Phase 3F Frontend Registry Resolver Verification

Date: 2026-11-27  
Workspace: `/workspaces/codespaces-blank/tone-your-social-voice`  
Governing task: `/workspaces/codespaces-blank/do.md`  
Scope: LOCAL-ONLY frontend verification and focused test additions.

---

## 1. Initial implementation findings

The existing resolver already satisfied the Phase 3F functional contract. No production source correction was required.

Findings:

- `registry.ts` requests the full 13-column contract first:
  - Base 8: `project_key, domain, project_url, anon_key, status, priority, region, health_status`
  - Metadata 5: `responsibility, operation_types, read_destination, write_destination, partition_key`
- `registry.ts` retains the original 8-column compatibility fallback on missing-column errors (`42703` / `PGRST204` / message match) and remembers `schemaMode = 'base'` for the remainder of that cache generation.
- `types.ts` includes all five optional metadata fields and the four `OperationType` values (`read`, `write`, `sync`, `auth`).
- `routing.ts` requires an explicit selector: an approved `projectKey` or validated routing metadata. Priority only orders registry results; it never selects a route.
- `projects.ts` contains exactly the four approved domain → Registry key mappings. `live_streams` is deliberately absent.
- `clientFactory.ts` creates Supabase clients with the central Auth token provider (`accessToken: getCurrentAccessToken`) and caches them under `project:${projectKey}` when a route supplies project identity.
- `infrastructureClient.ts` uses only `VITE_INFRA_SUPABASE_URL` and `VITE_INFRA_SUPABASE_ANON_KEY`; no service-role key or privileged credential is requested.
- No secret value is logged by the resolver path. `registry.ts` validates `project_url` without echoing a possibly credential-bearing value and validates `anon_key` presence only.
- The pre-existing Phase 3A–3E uncommitted work was preserved; Phase 3F touched only focused tests.

Because the implementation was already correct, Phase 3F added or strengthened tests only, as directed by `do.md` section 5.

---

## 2. Files inspected

### Governing and prior-phase artifacts

- `/workspaces/codespaces-blank/do.md`
- `/workspaces/codespaces-blank/TONE_PHASE_2I_CORRECTED_SQL_PACKAGE.md` (referenced by prior artifacts; not modified or executed)
- `TONE_PHASE_3B_REGISTRY_UPDATE_PLAN.md`
- `TONE_PHASE_3B_REGISTRY_OWNERSHIP_MATRIX.md`
- `TONE_PHASE_3B_ACCOMPLISHMENTS_AND_REMAINING_ISSUES.txt`
- `/workspaces/codespaces-blank/TONE_PHASE_3C_ACCOMPLISHMENTS_AND_REMAINING_ISSUES.txt`
- `/workspaces/codespaces-blank/TONE_PHASE_3D_ACCOMPLISHMENTS_AND_REMAINING_ISSUES.txt`
- `/workspaces/codespaces-blank/TONE_PHASE_3E_ACCOMPLISHMENTS_AND_REMAINING_ISSUES.txt`
- `TONE_PHASE_3D_INFRASTRUCTURE_PREFLIGHT.md`
- `TONE_PHASE_3D_REGISTRY_ACTIVATION_RUNBOOK.md`

### Resolver and client implementation

- `src/lib/supabase/registry.ts`
- `src/lib/supabase/routing.ts`
- `src/lib/supabase/types.ts`
- `src/lib/supabase/projects.ts`
- `src/lib/supabase/clientFactory.ts`
- `src/lib/supabase/infrastructureClient.ts`
- `src/lib/supabase/dataClient.ts`
- `src/lib/supabase/sessionTokenProvider.ts`
- `src/lib/supabase/index.ts`
- `src/lib/supabase/crossProject.ts`
- `src/lib/supabase/centralAuth.ts`
- `package.json`

### Tests

- `src/lib/supabase/__tests__/registry.test.ts`
- `src/lib/supabase/__tests__/routing.test.ts`
- `src/lib/supabase/__tests__/clientFactory.test.ts`
- `src/lib/supabase/__tests__/sessionTokenProvider.test.ts`
- `src/lib/supabase/__tests__/infrastructureClient.test.ts`
- `src/lib/supabase/__tests__/dataClientStorage.test.ts`
- `src/lib/supabase/__tests__/dataClientRealtime.test.ts`

---

## 3. Files changed in Phase 3F, with reasons

Only three test files were changed. No production source file was changed by Phase 3F.

1. `src/lib/supabase/__tests__/registry.test.ts`
   - Added a `Phase 3F registry view contract` suite.
   - Pins the exact 13-column `select` string.
   - Confirms all five metadata values are validated and preserved on typed rows.
   - Confirms malformed `operation_types` is rejected.
   - Confirms a simulated `42703` fallback uses exactly the original 8 columns and leaves metadata `undefined`.

2. `src/lib/supabase/__tests__/routing.test.ts`
   - Imported `resolveDomainRoute` and `OperationType`.
   - Added a `Phase 3F confirmed 13-column registry mappings` suite covering:
     - all four confirmed domain/key pairs,
     - every approved operation per pair,
     - `auth` accepted only for `users-1`,
     - 8-column rows with no metadata still resolving only through the four explicit approved keys,
     - metadata-free unknown domains,
     - priority-only ambiguity,
     - invalid destinations,
     - inactive confirmed projects,
     - ambiguous metadata without an approved key.

3. `src/lib/supabase/__tests__/clientFactory.test.ts`
   - Imported `getProjectClient`, `resetInfrastructureClient`, `KNOWN_PROJECT_REFS`, `REGISTRY_PROJECT_KEYS`, and `getCurrentAccessToken`.
   - Added client-creation assertions that the central Auth token provider is forwarded.
   - Added an identity-keyed cache test proving `projectKey`, not URL alone, separates clients.
   - Added a confirmed `users-1` / 13-column client selection test.
   - Added `resetInfrastructureClient()` to test setup for isolation.

---

## 4. Confirmed routing behavior

The following four mappings were accepted exactly as specified in `do.md`.

| Domain | Registry key | Responsibility | Approved operations | Read destination | Write destination | Partition key |
|---|---|---|---|---|---|---|
| `users` | `users-1` | `users` | `read, write, sync, auth` | `users-1` | `users-1` | `NULL` |
| `posts` | `posts-1` | `posts` | `read, write, sync` | `posts-1` | `posts-1` | `NULL` |
| `profiles` | `profiles-1` | `profiles` | `read, write, sync` | `profiles-1` | `profiles-1` | `NULL` |
| `blocking` | `blocking-1` | `blocking` | `read, write, sync` | `blocking-1` | `blocking-1` | `NULL` |

Observed behavior:

- `users` → `users-1` succeeded for `read`, `write`, `sync`, and `auth`.
- `posts` → `posts-1` succeeded for `read`, `write`, and `sync`; `auth` was rejected with `INVALID_CONFIG`.
- `profiles` → `profiles-1` succeeded for `read`, `write`, and `sync`; `auth` was rejected with `INVALID_CONFIG`.
- `blocking` → `blocking-1` succeeded for `read`, `write`, and `sync`; `auth` was rejected with `INVALID_CONFIG`.
- `sync` uses `write_destination`, as implemented by `destinationFieldFor`.
- No speculative mapping was added for any other domain, including `live_streams`.

---

## 5. Fail-closed results for unresolved or invalid routes

All listed cases were exercised in the focused resolver/registry suites and passed.

| Case | Result |
|---|---|
| Metadata-free unknown domain (`music`) | Rejected with `AMBIGUOUS_ROUTE` |
| Two active projects differing only by priority | Rejected with `AMBIGUOUS_ROUTE`; high priority not selected |
| Two projects declaring different destinations | Rejected with `AMBIGUOUS_ROUTE` |
| Ambiguous metadata without an approved project key | Rejected with `AMBIGUOUS_ROUTE` |
| Invalid destination pointing to another project | Rejected with `INVALID_CONFIG` |
| Explicit project key contradicting destination metadata | Rejected with `INVALID_CONFIG` |
| Confirmed project with `status: 'inactive'` | Rejected with `DOMAIN_NOT_FOUND` |
| Unsupported operation on destination (`auth` on non-users domains) | Rejected with `INVALID_CONFIG` |
| Malformed `operation_types` from extended view | Loader throws `/invalid operation_types/` |
| Missing `project_url` / `anon_key` | Rejected with `INVALID_CONFIG` |
| Project-ref identity mismatch | Rejected with `INVALID_CONFIG` |
| Unknown domain with no active rows | Rejected with `DOMAIN_NOT_FOUND` |

No silent fallback to another project was introduced. Domain name alone and priority alone remain insufficient selectors.

---

## 6. Registry view compatibility results

### 13-column path

The loader requests:

```text
project_key, domain, project_url, anon_key, status, priority, region, health_status,responsibility, operation_types, read_destination, write_destination, partition_key
```

Test result: passed. Confirmed `users-1` and `posts-1` rows retained all five metadata values with correct types.

### 8-column path

On a missing-column error, the loader requests:

```text
project_key, domain, project_url, anon_key, status, priority, region, health_status
```

Test result: passed. Rows load successfully, metadata fields remain `undefined`, and the base schema mode is remembered so the failed extended query is not repeated on the next cache miss.

### Compatibility with route selection

Test result: passed. With 8-column rows, the four explicit approved domain/key mappings still resolve, while an unapproved metadata-free domain fails closed. Missing metadata is therefore not treated as domain-only approval.

### Secret handling

- No privileged column is requested.
- No service-role key, JWT secret, management token, or similar credential is present in the frontend resolver path.
- No anon key, URL credential, or token value is logged by the resolver.
- Tests use placeholder strings only.

---

## 7. Client and authentication behavior

Unchanged and verified by tests:

- No API Gateway path was introduced.
- No Vercel Functions or runtime dependency was introduced.
- `infrastructureClient.ts` remains anon-only for registry discovery.
- `createClientForProject` passes `accessToken: getCurrentAccessToken` to the Supabase client, with `persistSession: false` and `autoRefreshToken: false`.
- Clients created from resolved routes are cached under `project:${projectKey}`; two routes with the same URL/anon key but different `projectKey` produce separate clients.
- `clearClientCache()` clears both client caches and the registry cache.
- `resolveWithRefresh()` refreshes the registry and clears clients once on stale `DOMAIN_NOT_FOUND` / `PROJECT_NOT_FOUND`, then retries without an unbounded loop.
- No unrelated authentication or application flow was modified.

---

## 8. Exact commands executed and actual outcomes

All commands were run from `/workspaces/codespaces-blank/tone-your-social-voice`.

### Initial focused baseline, before adding Phase 3F tests

```sh
npm test -- src/lib/supabase/__tests__/registry.test.ts src/lib/supabase/__tests__/routing.test.ts src/lib/supabase/__tests__/clientFactory.test.ts
```

Outcome: **PASSED** — 3 test files passed, 36 tests passed.

### Final focused suite, after adding Phase 3F tests

```sh
npm test -- src/lib/supabase/__tests__/registry.test.ts src/lib/supabase/__tests__/routing.test.ts src/lib/supabase/__tests__/clientFactory.test.ts
```

Outcome: **PASSED** — 3 test files passed, 53 tests passed.

### Full test suite

```sh
npm test -- --run
```

Outcome: **PASSED** — 130 test files passed, 1,424 tests passed. Duration: 234.34s. Unrelated tests emitted existing stdout/stderr diagnostics; there were no failing tests.

### TypeScript check

```sh
npm run typecheck
```

Outcome: **PASSED** — `tsc --noEmit -p tsconfig.app.json` completed with no diagnostics.

### Production build

```sh
npm run build
```

Outcome: **PASSED** — Vite completed the production build in 59.79s. Non-blocking pre-existing warnings were emitted:
- Browserslist data is 17 months old.
- `duration-[50ms]` is an ambiguous Tailwind class.
- Several dynamic imports are also statically imported and therefore not split into separate chunks.
- The main JS chunk exceeds Vite's 500 kB warning threshold.

No build error occurred.

---

## 9. Remaining blockers or risks

There is no Phase 3F acceptance blocker.

Residual risks and notes:

- The live 13-column state and four applied mappings are accepted from `do.md`. Phase 3F did not re-probe Supabase and makes no new claim about remote runtime state.
- Unapproved domains remain fail-closed because they currently have no approved routing metadata. If future metadata were applied to an unapproved domain, the generic metadata-driven resolver could route it; that remains a governance/approval concern, not a local defect.
- Build warnings listed in section 8 are pre-existing and unrelated to this resolver change.
- Prior-phase source changes remain uncommitted in the working tree. Phase 3F did not alter or discard them.

---

## 10. Explicit local-only confirmation

The following did **not** occur during Phase 3F:

- No SQL was executed.
- No Supabase API write, Registry row update, RLS/policy change, migration, view change, or table change was performed.
- No secret or credential value was printed.
- No production or remote configuration was changed.
- No Edge Function, Vercel Function, or application was deployed.
- No API Gateway was introduced or reintroduced.
- No Git commit was created.
- No Git push was performed.

Only local files in `/workspaces/codespaces-blank/tone-your-social-voice` were edited, and all validation commands were run locally.

Phase 3F acceptance criteria are met: all four approved mappings resolve correctly, unapproved domains remain fail-closed, neither domain nor priority alone selects a route, both Registry view contracts are handled safely, authentication/client behavior remains intact, and focused tests, full tests, typecheck, and production build all passed.
