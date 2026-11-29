# TONE — Phase 3G-C Live Identity Verification Report

Date: 2026-11-27  
Repository: `/workspaces/codespaces-blank/tone-your-social-voice`  
Governing task: `/workspaces/codespaces-blank/do.md`  
Phase type: verification only.

## 1. Executive verdict

**Overall recommendation: C. WAITING FOR LIVE EVIDENCE.**

No valid, already-authenticated local application session was available, and no authorized live schema evidence exists. Therefore:

- Actual access-token compatibility with Custom OIDC is **UNKNOWN**.
- Live `public.profiles.id → auth.users(id)` FK presence is **UNKNOWN**.
- Profiles acceptance of an external Central Auth JWT is **UNKNOWN** because no successful real Profiles Data API request was demonstrated.
- Repository code and public discovery checks remain PASS where independently verifiable.

It is **not safe to proceed to issuer registration**. There is no verified incompatible token finding, so B is not selected; token requirements are not verified, so A and D are not selected.

## 2. Safe access-token verification results

No token was inspected, decoded, printed, saved, or logged. No sign-in was attempted and no test account was created. No persisted browser session, session-storage file, cookie jar, or token-like value was available to this environment. The in-memory provider (`src/lib/supabase/sessionTokenProvider.ts:8-24`) starts as `null` and is only populated by an actual auth session.

| Item | Result | Safe finding |
|---|---|---|
| Verified token type | UNKNOWN | No token available, so access token vs ID token vs refresh token could not be distinguished. |
| Header `alg` | UNKNOWN | No access-token header inspected. |
| Header `kid` | UNKNOWN | No access-token header inspected. JWKS `kid` is not proof of token-header `kid`. |
| Header `typ` | UNKNOWN | No access-token header inspected. |
| Claim `role` | UNKNOWN | Actual value absent/present was not inspected. |
| Claim `iss` | UNKNOWN | Actual claim not inspected. Exact expected issuer is known from discovery/do.md; no raw claim copied. |
| Claim `sub` | UNKNOWN | UUID validity not inspected; subject value not exposed. |
| Claim `exp` | UNKNOWN | Validity not inspected; timestamp not exposed. |
| Claim `aud` | UNKNOWN | Type/category not inspected. Not treated as a mandatory Custom OIDC requirement. |

Official Custom OIDC requirements rechecked: HTTPS discovery, asymmetric signature, `kid`, `role=authenticated`, signing keys from `jwks_uri`, and UUID-compatible `sub` when using `auth.uid()`. `id_token_signing_alg_values_supported` was not treated as proof of the access-token algorithm.

Public, unauthenticated GETs rechecked:

- Discovery endpoint returned valid metadata with issuer exactly `https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1`.
- JWKS endpoint returned one EC P-256 public verification key with `alg: ES256` and a `kid`.

These facts verify provider-level readiness only, not the actual access token.

## 3. OIDC requirement matrix

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | OIDC discovery | PASS | Public GET returned valid HTTPS OIDC metadata. |
| 2 | Exact issuer match | PASS | Discovery issuer exactly matches the expected issuer in do.md. |
| 3 | Actual access-token asymmetric algorithm | UNKNOWN | No valid local access token available. JWKS key does not prove token `alg`. |
| 4 | Actual access-token `kid` | UNKNOWN | No access-token header inspected. |
| 5 | `role=authenticated` | UNKNOWN | No access-token claims inspected. |
| 6 | Exact issuer claim match | UNKNOWN | Actual `iss` claim not inspected; discovery issuer match is separate. |
| 7 | UUID-compatible `sub` | UNKNOWN | Actual `sub` not inspected. |
| 8 | Profiles acceptance of external JWT | UNKNOWN | No real successful Profiles Data API request was performed. |
| 9 | Live Profiles FK presence | UNKNOWN | No authorized live schema evidence or result set exists. |
| 10 | Central Auth UUID compatibility with profile insertion | UNKNOWN | Repository inserts the Central UUID directly; live FK state is unknown. |
| 11 | Existing profile read without local Profiles Auth user | UNKNOWN | Design permits it, but no live JWT acceptance proof exists. |
| 12 | Public six-column allowlist | PASS | `PUBLIC_PROFILE_COLUMNS` in `src/api/profiles.ts:61`; used by ID/username reads and creation re-read. |
| 13 | Stable public profile routes | PASS | `src/App.tsx:138-145`; `src/lib/profileRoute.ts:32-48` maps UUID segments to `id`. |

## 4. Live Profiles FK evidence or UNKNOWN

**Result: UNKNOWN.**

Evidence inspected:

- Repository migrations define `profiles.id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` (`supabase/migrations/20250904221353_c423a4ac-e466-4b3f-bb6b-4d1e71450567.sql:7-8`, duplicated in `20250904221404_af6f8724-3e78-4d8a-9bcf-9c6b9f2d1cb7.sql`). This is repository-defined schema, not live proof.
- Generated types list only `college_id`, `company_id`, and `high_school_id` relationships for `profiles` (`src/integrations/supabase/types.ts:2849-3050`); no `auth.users` relationship is listed. This conflicts with the migration evidence.
- Prior live reports explicitly say direct production schema inspection was **NOT TESTED** (`tone_live_phase5_report.txt:43-47`, `tone_live_phase7_report.txt:128-131`).
- No Dashboard screenshot, schema export, saved `pg_constraint` result, or other authorized live schema artifact was found. SQL packages in the workspace contain queries to run, not executed result sets.

### Minimal read-only SQL query prepared, NOT executed

```sql
SELECT
  c.conname AS constraint_name,
  src_ns.nspname AS source_schema,
  src_cls.relname AS source_table,
  src_att.attname AS source_column,
  ref_ns.nspname AS referenced_schema,
  ref_cls.relname AS referenced_table,
  ref_att.attname AS referenced_column,
  CASE c.confdeltype
    WHEN 'a' THEN 'NO ACTION'
    WHEN 'r' THEN 'RESTRICT'
    WHEN 'c' THEN 'CASCADE'
    WHEN 'n' THEN 'SET NULL'
    WHEN 'd' THEN 'SET DEFAULT'
    ELSE c.confdeltype::text
  END AS on_delete
FROM pg_constraint c
JOIN pg_class src_cls ON src_cls.oid = c.conrelid
JOIN pg_namespace src_ns ON src_ns.oid = src_cls.relnamespace
JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS sk(attnum, ord) ON true
JOIN pg_attribute src_att
  ON src_att.attrelid = src_cls.oid AND src_att.attnum = sk.attnum
JOIN LATERAL unnest(c.confkey) WITH ORDINALITY AS rk(attnum, ord)
  ON rk.ord = sk.ord
JOIN pg_class ref_cls ON ref_cls.oid = c.confrelid
JOIN pg_namespace ref_ns ON ref_ns.oid = ref_cls.relnamespace
JOIN pg_attribute ref_att
  ON ref_att.attrelid = ref_cls.oid AND ref_att.attnum = rk.attnum
WHERE c.contype = 'f'
  AND src_ns.nspname = 'public'
  AND src_cls.relname = 'profiles'
ORDER BY c.conname, sk.ord;
```

## 5. Profile creation code findings

Repository facts:

- `src/hooks/useAuth.tsx:62-70` passes `authUser.id` from the Central Auth session into `profilesApi.ensureProfile`.
- `src/pages/ProfilePage.tsx:121-134` resolves a Central Auth `auth.users` row and passes `authUser.id` into `ensureProfile`.
- `src/api/profiles.ts:279-283` inserts that UUID directly:

  ```ts
  .insert({ id: user.id, username, display_name: displayName })
  ```

- No repository code provisions an identity in Profiles Auth. `src/lib/supabase/centralAuth.ts:210-243` signs up through the central Auth client. `supabase/functions/_shared/crossProject.ts:56-72` verifies a Central Auth token against Central Auth and returns the verified user ID; it does not create a Profiles Auth user.
- The migration-defined `on_auth_user_created` trigger creates profiles from Profiles `auth.users`; `src/api/profiles.ts:254-257` says it was dropped on the live users project. That claim is a code comment, not live evidence.

`23503` handling:

- `ensureProfile` does **not** explicitly handle `23503`. On insert error it re-reads by ID, logs via `warnProfileFailure`, and returns `null` (`src/api/profiles.ts:285-290`).
- `warnProfileFailure` uses `classifyProfileLoadFailure`/`describeProfileLoadFailure` (`src/api/profiles.ts:12-15`), so an error is reduced to an allow-listed kind/code; `23503` falls into generic `query`, not a distinct FK message.
- `src/hooks/useAuth.tsx:70` logs a raw caught error object in a separate `console.warn`; this was not changed.

Misleading-state risk:

- In `src/pages/Profile.tsx:61-73`, a failed creation leads to `MISSING_PROFILE_ROW`.
- In `src/pages/ProfilePage.tsx:130-155`, if `ensureProfile` returns `null`, no error is set and the readable empty result leads to `navigate('/404')`.
- Therefore a live FK failure can appear as a missing profile or invalid profile link.

## 6. Profile read-path findings

| Requirement | Result | Evidence |
|---|---|---|
| Registry key `profiles-1` | PASS | `src/lib/supabase/projects.ts:29,43`; `src/lib/supabase/routing.ts:198-203`; `dataClient.ts:360-361`. |
| Central Auth token forwarding | PASS | `src/lib/supabase/clientFactory.ts:58-61` passes `accessToken: getCurrentAccessToken`; `centralAuth.ts:111-119` publishes refreshed session token. |
| Public six columns only | PASS | `PUBLIC_PROFILE_COLUMNS` at `src/api/profiles.ts:61`; `getProfileById` lines 71-77; `getProfileByUsername` lines 93-117. |
| No Gateway or Edge dependency | PASS for code path | `src/__tests__/profileDataAccess.test.ts:265-277` asserts no `/api/`, `/functions/v1/`, or Vercel host requests; data requests target `/rest/v1/profiles`. |
| Private columns excluded | PASS for normal reads | The six-column allowlist omits email, phone, birth/security fields, vault/recovery, and preferences. |
| Real Profiles request attempted | NOT EXECUTED | No authorized safe test path with credentials was available; no live request or response body inspected. |

Normal display path remains:

`UI → profiles API → dataClient → resolveTableRoute('profiles','read') → Registry profiles-1 client → Supabase REST /rest/v1/profiles`.

The SEO indexing sidecar remains a separate Edge Function and is not used to load profile display data.

## 7. Exact remaining blockers

1. No valid local authenticated session was available, so actual `alg`, `kid`, `typ`, `role`, `iss`, `sub`, and `exp` are UNKNOWN.
2. No authorized live Profiles schema evidence exists, so FK presence is UNKNOWN.
3. No successful real Profiles Data API request exists, so external JWT acceptance is UNKNOWN.
4. No repository mechanism provisions a matching Profiles Auth user for Central Auth IDs.
5. `ensureProfile` does not distinguish `23503` from other insert failures, and failed creation can become a false `/404`.
6. It is therefore unsafe to register the issuer or choose a FK/identity remediation on current evidence.

## 8. One recommended next action

**Authorize one controlled, read-only live-evidence capture:** using an existing valid session and authorized schema access, inspect only the access-token header/non-sensitive claims listed in §2 and run the §4 `pg_constraint` query; record only PASS/FAIL/UNKNOWN metadata, never tokens or personal claim values. Use that result to choose between issuer configuration and FK remediation.

## 9. Actions deliberately NOT executed

- No source-code modification.
- No remote SQL execution, including read-only SQL.
- No Supabase Dashboard change.
- No Management API mutation call.
- No Custom OIDC registration.
- No FK or RLS change.
- No deployment, commit, or push.
- No sign-in, credential request, or token creation.
- No token, refresh token, secret, service-role key, anon key, or PAT printed, logged, saved, or included in this report.
- No complete JWT decoded or persisted.
- No personal claim value copied into this report.
- No robots, sitemap, canonical URL, or SEO behavior change.
- No live profile request.
- No tests run; this was a verification-only audit.

## Acceptance answers

| Question | Answer |
|---|---|
| Is the actual access token compatible with Custom OIDC? | UNKNOWN. |
| Is the actual `role` claim present? | UNKNOWN. |
| Are `kid` and asymmetric signing present in the actual token? | UNKNOWN. |
| Is the live Profiles FK confirmed? | UNKNOWN. |
| Are existing profile reads and new profile creation separately blocked? | Yes: reads await live JWT acceptance; creation additionally awaits live FK/identity resolution. |
| Is it safe to proceed to issuer registration? | NO — overall recommendation C. WAITING FOR LIVE EVIDENCE. |
