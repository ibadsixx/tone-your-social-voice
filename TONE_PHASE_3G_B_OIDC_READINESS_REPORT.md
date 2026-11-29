# TONE — Phase 3G-B OIDC Readiness & Profile Identity Compatibility Audit

Date: 2026-11-27  
Repository: `/workspaces/codespaces-blank/tone-your-social-voice`  
Governing task: `/workspaces/codespaces-blank/do.md`  
Phase type: READ-ONLY audit.

## 1. Executive verdict

**Overall decision: INDETERMINATE. Do not register the issuer yet.**

- **PASS:** Central Auth exposes valid OIDC discovery at the expected HTTPS URL.
- **PASS:** Discovery issuer exactly matches the Phase 3G-A candidate:
  `https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1`
- **PASS:** `jwks_uri` is present and reachable; JWKS contains one usable asymmetric EC P-256 public verification key (`alg: ES256`, `kid` present).
- **UNKNOWN:** Whether actual Central Auth access tokens are signed with that asymmetric key, include `kid`, and contain `role=authenticated`.
- **UNKNOWN:** Whether Profiles can trust the Central Auth issuer. No live authenticated Profiles read was performed.
- **UNKNOWN:** Whether the live Profiles schema still has `public.profiles.id → Profiles auth.users(id)`. Repository migrations define it; generated types do not list it.
- **Design PASS / live UNKNOWN:** Existing rows can be read without a local Profiles Auth user if the external JWT is accepted and RLS permits the row. FK constraints do not gate SELECT.
- **Likely FAIL if live FK exists:** `ensureProfile` inserts the Central Auth UUID directly into `profiles.id`; with no matching Profiles `auth.users` row, PostgreSQL would return `23503`.

Custom OIDC may solve **reads** after claim verification and registration. It does **not** solve **profile creation** if the live FK still requires a Profiles Auth user.

## 2. OIDC discovery results

Public, unauthenticated GET performed:

```text
GET https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1/.well-known/openid-configuration
```

| Check | Result | Evidence |
|---|---|---|
| Discovery endpoint exists | PASS | Valid JSON OIDC metadata returned. |
| HTTPS issuer | PASS | `https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1` |
| Exact issuer match with Phase 3G-A candidate | PASS | Exact string match. |
| `jwks_uri` present | PASS | `https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1/.well-known/jwks.json` |
| Required endpoints advertised | PASS | authorization, token, userinfo, JWKS endpoints present. |
| `claims_supported` advertised | PASS | Includes `sub`, `aud`, `iss`, `exp`, `iat`, `email`, `name`, `picture`, etc. |
| `id_token_signing_alg_values_supported` | OBSERVATION | `RS256`, `HS256`, `ES256`. This is discovery metadata for ID tokens, not proof of the access-token algorithm. |
| Issuer safe to register now | FAIL* | Mandatory JWT requirements remain UNKNOWN. `*FAIL here means “do not register yet”, not a verified incompatibility.` |

## 3. JWKS and signing algorithm evidence

Public, unauthenticated GET performed:

```text
GET https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1/.well-known/jwks.json
```

| Check | Result | Evidence |
|---|---|---|
| JWKS reachable | PASS | Valid JSON JWKS returned. |
| Usable asymmetric public key | PASS | One EC key: `kty: EC`, `crv: P-256`, `alg: ES256`, `use: sig`, `key_ops: [verify]`. |
| `kid` available in JWKS | PASS | Public key identifier present. |
| RS256 key present | FAIL | Not present in JWKS, although discovery advertises RS256 for ID tokens. |
| Actual access-token algorithm is asymmetric | UNKNOWN | No live authenticated session was inspected. Supabase defaults were not inferred. |
| Actual access-token `kid` header | UNKNOWN | Only the JWKS key identifier was inspected; no JWT header was decoded. |
| Symmetric JWT rejection risk | PRESENT | Supabase Custom OIDC does not support symmetric JWTs such as HS256. Discovery advertises HS256 among ID-token algorithms, but this alone does not prove the data-API access token is HS256. |

Official Supabase Custom OIDC requirements checked: discovery URL over HTTPS, asymmetric signing with `kid`, `role` claim, keys read from `jwks_uri`, `sub` UUID for `auth.uid()`, and restrictive issuer policies when more than one issuer is trusted.

## 4. JWT claim compatibility matrix

No complete JWT was decoded, logged, or saved. No access token, refresh token, secret, or key was exposed.

| Requirement | Status | Repository / public evidence | Evidence still required |
|---|---|---|---|
| Asymmetric signing | UNKNOWN | JWKS has ES256 EC key; discovery advertises ES256 and HS256. | Live JWT header `alg` from an authenticated session. |
| `kid` header | UNKNOWN | JWKS key has `kid`. | Live JWT header `kid`. |
| `role=authenticated` | UNKNOWN | Frontend forwards Supabase Auth access token; docs require `role`. Historical reports show `aud: authenticated`, not `role`. | Non-sensitive claim metadata from a live session or authorized Dashboard config. |
| `iss` exact match | UNKNOWN for live token | Discovery issuer passes. Historical report states a real Gateway session JWT had this issuer. | Current live token `iss` claim. |
| `sub` UUID | UNKNOWN | App uses UUID `user.id`; Supabase docs state `auth.uid()` casts `sub` to UUID. Historical reports do not record `sub`. | Current live token `sub` claim, checked only as UUID shape. |
| `aud=authenticated` | HISTORICAL PASS / CURRENT UNKNOWN | Prior live reports record `audience: authenticated`. | Current live token `aud`, if required by the chosen issuer configuration. |
| Token forwarding to Profiles | PASS | `clientFactory.ts:58-61` passes `accessToken: getCurrentAccessToken`; `centralAuth.ts:111-119` refreshes and publishes the token. | Live Profiles acceptance. |
| Profile row private-field exclusion | PASS for normal display | `PUBLIC_PROFILE_COLUMNS` at `src/api/profiles.ts:61`; used by `getProfileById`, `getProfileByUsername`, and `ensureProfile` re-read. | None for this check. |

Evidence categories:

- **Verified by public GET:** discovery document, JWKS contents.
- **Repository-derived:** token forwarding path, UUID-shaped user IDs, allow-listed public fields.
- **Requires authorized live session or Dashboard:** actual JWT header/claims, Profiles Third-Party Auth configuration, live schema constraints and policies.

## 5. Third-Party Auth readiness decision

**INDETERMINATE — not READY.**

- Not `READY`: mandatory requirements are unverified (`alg`, `kid`, `role`, `sub`, current `iss` claim).
- Not `NOT READY`: no public or repository evidence proves a mandatory incompatibility. The advertised HS256 value is a risk signal, not proof that the access token is symmetric.
- Per task rules, the issuer must **not** be registered while any mandatory requirement is unknown.
- Profile reads cannot be certified until Profiles accepts a verified Central Auth JWT under RLS.
- Profile creation remains a separate issue because of the repository-defined FK to Profiles `auth.users`.

## 6. Profiles FK and identity creation findings

### Repository-defined schema evidence

- `supabase/migrations/20250904221353_c423a4ac-e466-4b3f-bb6b-4d1e71450567.sql:7-8` and the duplicate initial migration define:

```sql
id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
```

- No migration was found that drops `profiles_id_fkey`.
- `20251118161921_f5be5961-261c-44bd-9add-6ae1af6f8013.sql` drops an FK on `stories`, not on `profiles`.
- Generated types at `src/integrations/supabase/types.ts:2849-3050` list only `college_id`, `company_id`, and `high_school_id` relationships for `profiles`; they do **not** list an `auth.users` relationship. This conflicts with the migration evidence and must be resolved by authorized live schema inspection.
- Local migration history defines `on_auth_user_created` on Profiles `auth.users`; `src/api/profiles.ts:254-257` says that trigger was dropped on the live users project. This is a code comment, not live proof.

### Code path evidence

- `src/api/profiles.ts:263-292` — `ensureProfile` reads by ID, then inserts:

```ts
.insert({ id: user.id, username, display_name: displayName })
```

The inserted `id` is the Central Auth user UUID from `user.id` (`src/hooks/useAuth.tsx:62-70`; `src/pages/ProfilePage.tsx:121-134`).

- `src/lib/supabase/centralAuth.ts:210-243` signs up through the Central Auth Supabase client. No repository code was found that creates a matching Profiles `auth.users` row.
- `supabase/functions/_shared/crossProject.ts:56-72` verifies a Central Auth JWT against Central Auth with `auth.getUser(token)` and returns `data.user.id`. It does not provision Profiles Auth users.
- Service-role use is confined to server-side Edge Function helpers (`supabase/functions/_shared/crossProject.ts:75-82`). No frontend service-role credential was found.

### Compatibility answers

| Question | Answer |
|---|---|
| Does the repository define an FK to Profiles `auth.users(id)`? | PASS for repository-defined schema; live state UNKNOWN. |
| Does `ensureProfile` insert a Central Auth UUID directly? | PASS. |
| Does any repository mechanism create a corresponding Profiles Auth user? | FAIL — none found. |
| Can existing rows be read without a local Profiles Auth user? | Design PASS; live UNKNOWN. A SELECT does not evaluate the FK. Acceptance depends on JWT trust and RLS. |
| Can new creation fail with `23503`? | PASS as a design risk. If the live FK exists and no matching Profiles Auth user exists, the direct insert will fail. Live outcome UNKNOWN. |
| Insert fake Profiles Auth users? | NOT PROPOSED and prohibited. |

## 7. Profile display and Google indexing safety

| Check | Result | Evidence |
|---|---|---|
| URL contract `/profile/:username` | PASS | `src/App.tsx:138-145`. |
| URL contract `/profile/:id` | PASS via parser | No separate route exists; `src/lib/profileRoute.ts:32-48` detects UUID segments and queries `id`. |
| Public field allowlist | PASS for normal display | `PUBLIC_PROFILE_COLUMNS` at `src/api/profiles.ts:61`; used by ID, username, exact/fallback, and creation re-read paths. |
| Missing vs auth/authz failures | PASS for coded errors | `src/lib/profileLoadFailure.ts:32-114` separates auth, access-denied, routing, invalid-route, ambiguous-username, and query failures. |
| Missing vs silent RLS filtering | UNKNOWN / RISK | RLS row filtering returns empty data with no error; `ProfilePage.tsx:85-94,150-155` treats readable empty results as `/404`. |
| Canonical URL behavior | PASS | `src/lib/profileSeo.ts:107-112,125-138` sets absolute `/profile/<username>` canonical and pairs index/follow. |
| Robots default and sidecar | PASS, with known risk | `useProfileSeo.ts:32-99` defaults pending state to `index,follow`; `getProfileSearchEngineIndexing` fails closed to `false`. |
| Normal display no Gateway/Edge dependency | PASS | Profile header/shell reads direct Supabase REST via `dataClient`; SEO sidecar is separate. |

Indexed-URL risks:

1. Silent RLS filtering can make a real indexed profile return `/404` because an empty `maybeSingle` result has no error code.
2. JWT rejection produces a failure notice rather than `/404`; crawlers can still see an error page.
3. `applyProfilePendingSeo` writes `index,follow` before the indexing sidecar responds; an explicit opt-out is briefly exposed. Sidecar failure resolves `false` and withdraws indexing.
4. Adjacent profile components still use broader reads (`select('*')`) outside normal display. They were not changed in this read-only phase.

## 8. Exact blockers

1. Actual Central Auth access-token `alg`, `kid`, `role`, `iss`, and `sub` are unverified.
2. Profiles Third-Party Auth / Custom OIDC registration and accepted issuer list were not inspected or changed.
3. Live Profiles schema, FK constraints, RLS policies, and grants were not inspected.
4. No end-to-end successful real Profiles read was performed.
5. If the live FK exists, `ensureProfile` cannot insert Central Auth UUIDs without an identity-relationship decision.
6. Silent RLS row filtering cannot currently be distinguished from a missing profile at the REST layer.
7. The indexing sidecar is an Edge Function; it is not a display dependency, but its failure changes robots directives.

## 9. Recommended minimal next phase

### Step 1 — authorized read-only verification (first)

With authorized live access, verify without printing or storing tokens:

- JWT header: `alg` is asymmetric and `kid` is present.
- Claims: `role=authenticated`, exact `iss`, UUID `sub`.
- Profiles live schema: presence/absence of `profiles.id → auth.users(id)`.
- Profiles RLS: SELECT/INSERT/UPDATE policy definitions and any restrictive issuer policy.

### Step 2 — enable reads

Only after Step 1 passes:

- Register `https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1` as a Custom OIDC issuer in Profiles.
- Keep client-side `accessToken` forwarding and direct REST reads.
- Keep RLS enabled and keep the six-column public allowlist.
- If more than one issuer is trusted, add restrictive `iss` policies for both Central Auth and any local Profiles issuer.

Expected result: existing rows become readable without a Profiles Auth user because SELECT is not FK-gated.

### Step 3 — resolve creation separately

Recommended smallest safe design: **decouple `profiles.id` from Profiles `auth.users` if the live FK exists**. Keep `id UUID PRIMARY KEY`, keep Central Auth as the only identity provider, and enforce ownership through RLS using `auth.uid()` from the verified Central JWT.

Implications:

- No fake or mirrored Auth users are created.
- No frontend service-role credential is needed.
- Database cascade from Profiles `auth.users` no longer applies; account deletion must explicitly remove the `profiles` row or be handled by an authorized server process.
- The identity guarantee moves from an FK to verified JWT + RLS, so Step 1 and issuer restriction become mandatory, not optional.

Alternative, not selected as the smallest design: server-side identity provisioning that creates Profiles `auth.users` rows from verified Central Auth subjects using a server-only Admin API/service role. Implications include a second identity surface, lifecycle synchronization for create/update/delete, metadata drift, credential handling, and increased attack surface. It should be chosen only if the organization requires a real Profiles Auth row for every profile.

### Step 4 — end-to-end acceptance

After remote work is authorized and applied:

- own profile read by ID;
- other public profile read by ID;
- public profile read by username and UUID URL;
- exact six-column public result;
- 401/JWT, 403/RLS, and missing row clearly distinguished;
- canonical and robots directives unchanged for indexable profiles.

## 10. Actions deliberately NOT executed

- No application source code modified.
- No SQL executed against any Supabase project.
- No Supabase Dashboard setting changed.
- No Supabase Management API mutation endpoint called.
- No Third-Party Auth provider added or removed.
- No signing key or JWT secret rotated.
- No token, refresh token, JWT secret, service-role key, anon key, or Management PAT printed or saved.
- No complete JWT decoded or logged.
- No deployment, commit, or push performed.
- No live schema query performed.
- No robots.txt, sitemap, canonical URL, or indexing configuration changed.
- No tests run; this phase was a read-only audit.

## Final acceptance answers

| Question | Answer |
|---|---|
| Can Central Auth issue JWTs Profiles can trust through Custom OIDC? | UNKNOWN — INDETERMINATE until JWT header/claims are verified and Profiles trust is configured. |
| Is the exact issuer URL verified? | PASS for discovery; current live token `iss` remains UNKNOWN. |
| Are asymmetric signing and `kid` verified? | PASS for the published JWKS key; UNKNOWN for the actual access token. |
| Are the required JWT claims verified? | UNKNOWN. |
| Can existing profile rows be read without a local Profiles Auth user? | Design PASS; live UNKNOWN. |
| Can new profiles be created without violating the Profiles Auth FK? | UNKNOWN; likely FAIL if the live FK exists and no matching Profiles Auth user exists. |
| Smallest safe next step preserving URLs and indexing? | Authorized read-only live verification, then Custom OIDC registration after all claims pass; separately remove/alter the live FK or use a fully explained server-side provisioning design. |
