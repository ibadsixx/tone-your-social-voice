# TONE — Phase 3G-A Profile Integration Report

Date: 2026-11-27  
Workspace: `/workspaces/codespaces-blank/tone-your-social-voice`  
Governing task: `/workspaces/codespaces-blank/do.md`  
Scope: LOCAL-ONLY investigation, frontend hardening, tests, and unexecuted remote proposals.

---

## 1. Status

**LIVE PROFILE DISPLAY REMAINS BLOCKED.** A successful real Profiles-project read was not reproduced, so this phase does **not** claim completion of the user-visible objective.

What is proven locally:

- The normal profile display path already selects the Registry `profiles-1` route.
- The normal display path already forwards the Central Auth access token through the Supabase client.
- The normal display path does **not** use an API Gateway, Vercel runtime, Edge Function, or service-role credential.
- The broad `SELECT *` reads on the public profile path have been replaced with the exact six-column allow-list.
- Authentication/authorization failures are now classified separately from a genuinely missing row, including correct PostgREST `PGRST301`/`PGRST302`/`PGRST303` semantics.
- A local fixture-driven end-to-end request passes from the real profile API through `dataClient`, the Registry resolver, the cached client, and a mocked PostgREST endpoint.

What is **not** proven locally:

- Whether the live Profiles project accepts a Central Auth JWT.
- The actual live HTTP status/body for the failing production request.
- Whether the live Profiles schema still has the `profiles.id → auth.users(id)` FK.
- Whether an end-to-end real profile read now succeeds for a signed-in user.

No SQL was executed. No Supabase/remote configuration was changed. Nothing was deployed, committed, or pushed.

---

## 2. Executive finding

The frontend request construction was already substantially correct. The likely primary blocker is **remote**, not a missing frontend token-forwarding step: the Profiles project has not been shown to trust JWTs issued by the Central Auth project. That boundary is reached before RLS or row lookup.

Two independent frontend defects were real and are fixed here:

1. `src/api/profiles.ts` used `select('*')` for profile reads and creation re-reads, which could return private columns. It now requests only:

   ```text
   id, username, display_name, profile_pic, cover_pic, bio
   ```

2. `src/lib/profileLoadFailure.ts` classified `PGRST301` as access-denied. PostgREST defines `PGRST301` as an invalid/undecodable JWT (HTTP 401), so it is now an authentication failure. `PGRST302` and `PGRST303` are likewise authentication failures.

The remaining blockers are:

- **JWT trust:** Profiles must be configured to accept the Central Auth issuer/JWKS/claims.
- **Provisioning FK:** if the live FK to Profiles `auth.users(id)` still exists, Central Auth UUIDs absent from that table cannot be inserted into `profiles`.
- **Silent RLS filtering:** a valid token that passes JWT verification but whose RLS policy filters the row out returns an empty `maybeSingle` result, which is indistinguishable from a missing row at the REST layer. Error-coded RLS/privilege failures are classified; silent row filtering is not an error object.

There is no safe frontend-only workaround for JWT acceptance or the FK. Dropping the token to make an anonymous request would violate the Central Auth identity requirement, would not fix writes, and would not fix block-aware RLS.

---

## 3. Exact UI-to-database call flow

### 3.1 Entry points

| Entry | File | Behavior |
|---|---|---|
| `/profile` own-profile shortcut | `src/pages/Profile.tsx:35-85` | Requires `user.id` and a propagated token; calls `getProfileById(user.id)`, then `ensureProfile` if empty, then navigates to `/profile/<username>`. |
| `/profile/:username`, sections, About subsections | `src/App.tsx:138-145`, `src/pages/ProfilePage.tsx:65-167` | Parses the route segment. ID-shaped segments call `getProfileById`; username-shaped segments call `getProfileByUsername`. |
| Shared hook | `src/hooks/useProfile.tsx:28-59` | Calls `getProfileById(userId)` for own/other identity and subscribes to `profile-changes` Realtime. Realtime is refresh-only, not part of the initial REST read. |

### 3.2 Public profile API

`src/api/profiles.ts`

- `PUBLIC_PROFILE_COLUMNS` at line 61: `id, username, display_name, profile_pic, cover_pic, bio`.
- `getProfileById()` at lines 71-77: `.select(PUBLIC_PROFILE_COLUMNS).eq('id', id).maybeSingle()`.
- `getProfileByUsername()` at lines 93-117:
  - parses/normalizes `@`-prefixed and padded route segments;
  - exact `.eq('username', parsed.username).maybeSingle()`;
  - only if exact returns no error and no row, case-insensitive `.ilike('username', escaped).limit(2)`;
  - more than one candidate returns `AMBIGUOUS_USERNAME`, never an arbitrary first row.
- `ensureProfile()` at lines 264-293:
  - reads by ID first;
  - inserts `{ id, username, display_name }` only when missing;
  - re-reads through the public allow-list after insert.

### 3.3 Data client, resolver, and client factory

- `src/lib/supabase/dataClient.ts:357-407`
  - `resolveTableRoute(this.table, operation)` with `operation = 'read'` for `select`.
  - `getClientForRoute(route)`.
  - Applies filters, `maybeSingle()`, and `normalizeError()`.
- `src/lib/supabase/routing.ts:397-402`
  - `resolveTableRoute('profiles', 'read')` → `resolveDomainRoute('profiles', 'read')`.
  - `withKnownProjectKey()` attaches `profiles-1` (`src/lib/supabase/projects.ts:25-31,40-47`).
  - Missing, inactive, ambiguous, or operation-mismatched Registry rows fail closed.
- `src/lib/supabase/clientFactory.ts:49-68,94-101`
  - Creates/caches the client by Registry project identity.
  - Uses `auth: { persistSession: false, autoRefreshToken: false }`.
  - Passes `accessToken: getCurrentAccessToken`.
- `src/lib/supabase/sessionTokenProvider.ts:1-24`
  - Holds only the current in-memory Central Auth access token.
- `src/lib/supabase/centralAuth.ts`
  - Publishes the Central Auth token on sign-in, refresh, and auth-state events.

### 3.4 Resulting REST request

The URL is derived from the Registry `profiles-1` row, not hardcoded. The expected host identity is the approved Profiles project `kswqecvwphalmsggtccm` (`src/lib/supabase/projects.ts:15,53`).

Logical request for ID lookup:

```text
GET https://kswqecvwphalmsggtccm.supabase.co/rest/v1/profiles
    ?select=id,username,display_name,profile_pic,cover_pic,bio
    &id=eq.<uuid>
```

Logical request for exact username lookup:

```text
GET https://kswqecvwphalmsggtccm.supabase.co/rest/v1/profiles
    ?select=id,username,display_name,profile_pic,cover_pic,bio
    &username=eq.<normalized-username>
```

Fallback only when exact lookup is error-free and empty:

```text
GET https://kswqecvwphalmsggtccm.supabase.co/rest/v1/profiles
    ?select=id,username,display_name,profile_pic,cover_pic,bio
    &username=ilike.<escaped-username>
    &limit=2
```

Creation request:

```text
POST https://kswqecvwphalmsggtccm.supabase.co/rest/v1/profiles
     ?select=id,username,display_name,profile_pic,cover_pic,bio
body: { "id": "<central-user-uuid>", "username": "...", "display_name": "..." }
```

Headers on data requests:

```text
apikey: <profiles-1 anon key from Registry>
Authorization: Bearer <current Central Auth access token>
Accept: application/vnd.pgrst.object+json    # maybeSingle reads
```

No token/secret value is recorded in this report.

---

## 4. Exact failing request and error

**NOT REPRODUCED LIVE.** Under LOCAL-ONLY constraints no request was sent to Supabase and no live error body was captured. It would be inaccurate to state the exact production status/code.

The derived request that fails is the ID or username read in §3.4. The provisional failure point is the Profiles data API JWT boundary, before RLS:

- Local source explicitly warns that Central Auth JWTs must not be assumed valid in other projects (`src/lib/supabase/crossProject.ts:1-10`).
- A closely analogous local finding exists for the posts project: Central JWTs were rejected with `401 PGRST301`, `"No suitable key or wrong key type"` (`src/api/posts.ts:141-150`).
- No Profiles-side Third-Party Auth/Custom OIDC configuration was found in the workspace.
- Login succeeds because it only exercises the Central Auth project, not Profiles.

Expected signals, kept separate:

| Signal | Meaning | Handling |
|---|---|---|
| `401`, `PGRST301`, `PGRST302`, `PGRST303`, JWT/session text | Authentication/JWT failure; invalid, missing, or unvalidated token | `authentication`; UI tells the user to sign in again. |
| `403`, `42501`, `FORBIDDEN`, permission/RLS/row-level-security text | Role/privilege or policy denial with an error object | `access-denied`; never a missing profile. |
| `DOMAIN_NOT_FOUND`, `PROJECT_NOT_FOUND`, `AMBIGUOUS_ROUTE`, `INVALID_CONFIG`, registry errors | Registry/routing configuration failure | `routing-config`. |
| `INVALID_ROUTE` | Bad route segment, no query issued | `invalid-route`. |
| `AMBIGUOUS_USERNAME` | Case-folded username collision | `ambiguous-username`. |
| `{ data: null, error: null }` after `maybeSingle()` | Readable empty result | Genuine missing-profile candidate; `/404` only after token checks. |
| `23503` on `ensureProfile` insert | FK violation if Profiles `auth.users` lacks the Central UUID | Provisioning blocker; logged sanitized, not a public display read. |

Important limitation: a valid JWT whose RLS SELECT policy evaluates false produces an empty result, not an error. The REST client cannot distinguish that from a missing row. `ProfilePage.tsx` checks for a missing token before using the empty result as `/404`, but it cannot detect silent policy filtering while a token is present.

---

## 5. Root cause

### 5.1 Primary, remote

The Profiles project has not been proven to accept Central Auth JWTs. Supabase projects do not automatically trust another project's issued JWT. Direct authenticated reads require supported issuer/JWKS/claim configuration on the Profiles project. Without it, the REST request fails at token verification and no profile row is returned.

### 5.2 Secondary, remote

Local migration source creates:

```sql
id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
```

in `public.profiles` (`supabase/migrations/20250904221353_c423a4ac-e466-4b3f-bb6b-4d1e71450567.sql:6-16`; duplicated in `20250904221404_af6f8724-3e78-4d8a-9bcf-9c6b9f2d1cb7.sql`). That `auth.users` belongs to the Profiles project. Reads of an existing row do not need the referenced auth row, but `ensureProfile` inserts the Central Auth UUID directly. If the live FK exists and the UUID is absent from Profiles `auth.users`, creation fails with `23503`.

### 5.3 Frontend defects corrected

- Broad `SELECT *` on normal profile display reads and creation re-reads.
- Incorrect classification of `PGRST301` as access-denied.

These hardening changes do not make invalid JWTs valid and do not resolve the FK.

---

## 6. Central Auth JWT compatibility findings

Proven locally:

- Central Auth issuer: `https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1`.
- Audience: `authenticated`.
- Evidence: `tone_live_phase5_report.txt:27-31`, `tone_live_phase7_report.txt:145-149`.
- The `role` claim was not decoded in local evidence and must not be treated as proven.
- The current frontend already uses the supported SDK pattern: `accessToken: () => Promise<string | null>` (`clientFactory.ts:58-61`).

Supabase Custom OIDC requirements documented during this phase:

1. OIDC discovery at `<issuer>/.well-known/openid-configuration`.
2. Asymmetric signature with a `kid` header. HS256 is not supported.
3. A `role` claim; set `authenticated` for signed-in users.
4. The project reads signing keys from the discovery document's `jwks_uri`.
5. `auth.uid()` casts `sub` to UUID. Central UUIDs are expected to work, but this must be verified.
6. When more than one issuer is trusted, restrictive RLS policies should check `auth.jwt()->>'iss'`.

Conclusion: forwarding the token is necessary but insufficient. The Profiles project must explicitly trust the Central Auth issuer and validate the signature/claims before direct reads can succeed.

---

## 7. Profiles FK and RLS findings

### RLS

Local migration history shows:

- RLS enabled on `public.profiles` (`20250904221353...sql:128-129`, `20250912120930...sql:1-3`).
- Original SELECT policy `USING (true)` (`20250912120930...sql:10-13`).
- Later block-aware SELECT policy `USING (NOT is_blocked(auth.uid(), id, 'full'))` (`20260530000000_add_block_type_to_blocks.sql:62-67`).
- Write policies use `auth.uid() = id` (`20250912120930...sql:15-21`).

If the Central JWT is accepted and `sub` maps to `auth.uid()`, these policies can evaluate. If the JWT is rejected, RLS is never reached. RLS by itself does not enforce the six-column read allow-list; the frontend `select` does that for the display path.

### FK

- Local source proves the FK to Profiles `auth.users(id)`.
- Live schema was not queried.
- Reads of existing rows are not blocked by that FK.
- Provisioning is likely blocked for Central Auth users absent from Profiles `auth.users`.
- No frontend change can safely satisfy that FK without faking identity or changing ownership.

---

## 8. Local changes made

| File | Change |
|---|---|
| `src/api/profiles.ts` | Added exported `PUBLIC_PROFILE_COLUMNS`; replaced all four `select('*')` profile reads with the allow-list; corrected stale Gateway comments around the SEO sidecar. |
| `src/lib/profileLoadFailure.ts` | Moved `PGRST301`, `PGRST302`, and `PGRST303` into `AUTH_CODES`; restricted `ACCESS_CODES` to `42501`, `403`, `FORBIDDEN`. |
| `src/lib/profileSeo.ts` | Corrected comment to state that public reads request only six columns. |
| `src/__tests__/profileSearchEngineSeo.test.tsx` | Corrected comment describing the public read. |
| `src/__tests__/profileDataAccess.test.ts` | New: nine required end-to-end mocked REST tests through API → `dataClient` → Registry → client. |
| `src/lib/profileLoadFailure.test.ts` | New: 17 classification/sanitization tests. |

No migrations were added or changed. No production source was deployed. No remote configuration was applied.

### Adjacent code not changed

The `Profile` TypeScript interface still declares private fields for compatibility with non-display settings code, and adjacent components (`AboutSection`, `OverviewSection`, `PrivacyCheckup`, `AdPreferences`, `ProfilesAndPersonalDetails`, `PrivacySelector`, `useProfile`, `useStatusVisibility`) contain separate reads of private/preference fields. Those are outside the normal public profile display path and were not migrated in this phase. They remain a broader frontend privacy-review item.

---

## 9. Required tests

The nine required cases are in `src/__tests__/profileDataAccess.test.ts`:

1. **Authenticated user loading their own profile** — `loads an authenticated user’s own profile from the Profiles project`.
2. **Authenticated user loading another public profile by ID** — `loads another user’s public profile by id`.
3. **Public profile lookup by username** — `looks up a public profile by normalized username without a fallback query`.
4. **Private fields never returned** — `never selects or returns private profile fields`; asserts exact `select` value and result keys.
5. **Central Auth token forwarding** — `forwards the current Central Auth token through the cached profiles client`; asserts rotated token appears as `Bearer ...` on later requests.
6. **Profiles client selection through Registry** — `selects profiles-1 through the Registry before issuing the REST read`.
7. **RLS/authentication errors classified correctly** — `classifies JWT and RLS failures instead of turning them into a missing profile`.
8. **Missing vs authorization failure** — `distinguishes a readable empty result from an authorization failure`.
9. **No Gateway/Edge dependency** — `uses no Gateway or Edge Function request for profile display data`; asserts no `/api/`, `/functions/v1/`, or Vercel host requests.

Additional coverage in `src/lib/profileLoadFailure.test.ts` pins each classification and sanitized output.

---

## 10. Verification evidence

Commands run locally in `/workspaces/codespaces-blank/tone-your-social-voice`:

```text
npm test -- src/__tests__/profileDataAccess.test.ts \
  src/lib/profileLoadFailure.test.ts \
  src/__tests__/profileUsernameLookup.test.ts \
  src/__tests__/profileLoadRouting.test.tsx
=> 4 files passed, 47 tests passed

npm test -- --run
=> 132 files passed, 1450 tests passed

npm run typecheck
=> passed, no output

npm run build
=> passed; only pre-existing Browserslist/chunk-size/dynamic-import warnings
```

The full suite baseline before this phase was 130 files / 1424 tests; the increase is 2 test files / 26 tests.

---

## 11. Required remote configuration and SQL — **NOT EXECUTED**

Everything in this section is a proposal only. Nothing below was run against any project.

### 11.1 Profiles must trust Central Auth JWTs — **NOT EXECUTED**

Dashboard path:

```text
Profiles project (kswqecvwphalmsggtccm)
Authentication → Sign In / Providers → Third-Party Auth → Add provider → Custom OIDC
Issuer URL: https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1
```

Verify before/after:

```text
Discovery:
https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1/.well-known/openid-configuration

JWT requirements:
- asymmetric signature, not HS256
- kid header present
- role = authenticated
- sub is the UUID matching profiles.id
- aud/iss values are exactly the values the Profiles project is configured to accept
```

Management API equivalent — **NOT EXECUTED**:

```http
POST https://api.supabase.com/v1/projects/kswqecvwphalmsggtccm/config/auth/third-party-auth
Authorization: Bearer <personal access token>
Content-Type: application/json

{
  "oidc_issuer_url": "https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1"
}
```

Acceptance test after configuration: the same Central Auth token that works on Central Auth `/auth/v1/user` must return the profile row from Profiles `/rest/v1/profiles` without `401`/`PGRST301`.

### 11.2 RLS policy alignment — **NOT EXECUTED**

The following is a draft for the Profiles project. Verify the live policy inventory and `is_blocked` signature before applying anything.

```sql
-- NOT EXECUTED. Profiles project: kswqecvwphalmsggtccm.
-- Keeps RLS enabled. Does not grant unrestricted anon table access.
alter table public.profiles enable row level security;

-- Preserve block-aware public reads under the current three-argument helper.
drop policy if exists "Profiles are viewable by everyone" on public.profiles;
create policy "Profiles are viewable by everyone"
on public.profiles
for select to anon, authenticated
using (not public.is_blocked(auth.uid(), id, 'full'));

-- Preserve owner-only writes for accepted central identities.
drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
on public.profiles
for insert to authenticated
with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles
for update to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

-- If more than one issuer is trusted, add restrictive issuer checks.
-- Include every intended issuer; the Central Auth issuer is shown here.
drop policy if exists "Restrict profile SELECT to trusted issuers" on public.profiles;
create policy "Restrict profile SELECT to trusted issuers"
on public.profiles as restrictive
for select to authenticated
using (
  auth.jwt()->>'iss' = 'https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1'
);

drop policy if exists "Restrict profile INSERT to trusted issuers" on public.profiles;
create policy "Restrict profile INSERT to trusted issuers"
on public.profiles as restrictive
for insert to authenticated
with check (
  auth.jwt()->>'iss' = 'https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1'
);

drop policy if exists "Restrict profile UPDATE to trusted issuers" on public.profiles;
create policy "Restrict profile UPDATE to trusted issuers"
on public.profiles as restrictive
for update to authenticated
using (
  auth.jwt()->>'iss' = 'https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1'
)
with check (
  auth.jwt()->>'iss' = 'https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1'
);
```

Do **not** add a broad `grant select on public.profiles to anon` or disable RLS. The frontend now requests only the six approved columns. A database-level column boundary would require a separate narrow-view/column-grant design and a frontend route change; it was not applied in this phase.

### 11.3 FK to Profiles `auth.users` — **NOT EXECUTED / UNRESOLVED**

Two possible resolutions exist, and both are outside the current Phase 3G-A constraints:

1. Change/drop the FK (a profiles-table migration), or
2. Provision matching Profiles `auth.users` rows through a trusted server-side process (an identity-ownership change).

Illustrative only — **NOT EXECUTED**, and not permitted under "no migration of the profiles table":

```sql
-- NOT EXECUTED. Confirm the actual live constraint name first.
alter table public.profiles
  drop constraint if exists profiles_id_fkey;
```

No frontend workaround is proposed. Reads of existing rows do not need this change; `ensureProfile` provisioning does.

---

## 12. Gateway / Vercel / Edge Function references in profile functionality

Normal profile display:

- No API Gateway request.
- No Vercel runtime request.
- No Edge Function request.
- No frontend service-role credential.
- Test `uses no Gateway or Edge Function request for profile display data` enforces this at the fetch boundary.

Adjacent, non-display paths remain and are deliberately distinguished:

- `getProfileSearchEngineIndexing()` calls `/functions/v1/publicProfileIndexing` for SEO robots directives. Failure resolves `false`; it is not consulted to load or render profile data.
- `src/api/profileContent.ts` calls the `profileContent` Edge Function for tab content, with a separate direct-read fallback. Not part of the profile header/shell.
- `crossProject.getMyProfile()` remains an unused legacy `getProfile` Edge Function wrapper in `src/lib/supabase/index.ts`; `ProfilePage.tsx` does not call it.
- Stale "Gateway" wording remains in some SEO/profile comment blocks; it describes historical implementation, not a runtime dependency of display.

---

## 13. Final determination

- Local frontend request path: **correct** for Registry routing, token forwarding, table selection, public-column selection, and error classification.
- Local mocked end-to-end read: **passing**.
- Live end-to-end profile read: **not demonstrated**.
- Overall profile display: **BLOCKED** pending the remote Configurations in §11 and resolution of the FK/identity question.

This report does not claim Phase 3G-A completion. The required evidence of an end-to-end successful real profile read is absent.
