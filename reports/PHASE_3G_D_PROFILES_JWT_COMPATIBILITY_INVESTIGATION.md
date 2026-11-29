# TONE — Phase 3G-D Profiles JWT Compatibility Investigation

Date: 2026-11-27  
Repository: `/workspaces/codespaces-blank/tone-your-social-voice`  
Governing task: `/workspaces/codespaces-blank/do.md`  
Phase type: READ-ONLY INVESTIGATION  
Environment: local Codespaces only.

## 1. Executive conclusion

**Answer to the governing decision:** **No — not safely as-is.**

Tone cannot currently claim that Central Auth identities can access the existing Profiles project directly from the browser without reintroducing the Gateway, without a normal-display Edge Function, and without local duplicate Auth users.

The repository already implements the desired browser-to-Profiles direct REST path correctly. The blocker is identity trust at the Profiles Supabase project:

- The browser token is **HS256**, a symmetric/shared-secret algorithm.
- Supabase Custom OIDC / Third-Party Auth **does not support symmetrically signed JWTs such as HS256**.
- Central Auth's public JWKS contains an **ES256 EC P-256 verification key**, but a public asymmetric key cannot validate an HS256 signature.
- The token's `kid`, `role=authenticated`, matching `iss`, and UUID `sub` are necessary claim-shape facts, but they do not make the token cryptographically acceptable.
- The token signature has not been independently verified, so decoded header/claims are evidence of shape only, not proof of authenticity.
- The live Profiles JWT verification configuration and Third-Party Auth issuer list are **UNKNOWN**.
- A read-only live `pg_constraint` query returned **no rows** for FKs on `public.profiles`, so the formerly suspected `profiles.id → local auth.users(id)` FK is **not present in the inspected live schema**. This removes the FK creation blocker but does not prove JWT acceptance, RLS authorization, or write success.

**Decision:** No implementation or issuer registration should proceed from this evidence. The evidence-supported path is conditional: Central Auth access tokens must first be made asymmetric with a `kid` compatible with Custom OIDC, then the issuer can be registered in Profiles only after live RLS and acceptance checks pass. If that is not acceptable, a narrowly scoped server-side verification boundary is technically possible but is not permitted for ordinary profile display by this task.

## 2. Exact normal profile read/write call paths

### 2.1 Own-profile shortcut: `/profile`

1. Route: `src/App.tsx:138` mounts `Profile`.
2. Identity: `src/pages/Profile.tsx:20-48` reads the Central Auth `user.id` and requires an in-memory access token from `src/lib/supabase/sessionTokenProvider.ts:14-16`.
3. Read: `src/pages/Profile.tsx:50-57` calls `profilesApi.getProfileById(user.id)`.
4. API selection: `src/api/profiles.ts:71-77` selects exactly `PUBLIC_PROFILE_COLUMNS` (`src/api/profiles.ts:56-61`) and filters `id = user.id`.
5. Query construction/execution: `src/lib/supabase/dataClient.ts:357-407` resolves the table route, gets a client, builds the PostgREST query, and awaits it.
6. Routing: `src/lib/supabase/dataClient.ts:359-361` calls `resolveTableRoute('profiles','read')`; `src/lib/supabase/routing.ts:111-113,194-203` maps `profiles` to its registry key; `src/lib/supabase/projects.ts:29,43,53` identifies the approved registry key `profiles-1` and project ref `kswqecvwphalmsggtccm`.
7. Client and token: `src/lib/supabase/clientFactory.ts:94-102` obtains the route client; `createClientForProject` at `src/lib/supabase/clientFactory.ts:49-68` creates the Supabase client with `accessToken: getCurrentAccessToken` (`src/lib/supabase/clientFactory.ts:58-61`). The Supabase JS SDK places this token in `Authorization: Bearer <token>`.
8. Result: direct REST to `/rest/v1/profiles`, not Gateway/Edge. This is asserted by `src/__tests__/profileDataAccess.test.ts:265-277`.

Missing row behavior:

- `maybeSingle()` keeps `{ data: null, error: null }` (`src/lib/supabase/dataClient.ts:403-405`).
- `src/pages/Profile.tsx:61-74` then tries `ensureProfile`; if that also yields no username, it reports `MISSING_PROFILE_ROW`, not an auth error.
- `src/lib/profileLoadFailure.ts:42-53,83-114` classifies JWT/RLS/routing failures separately from a genuinely readable empty result.

### 2.2 Public profile by username or UUID: `/profile/:username`

1. Routes: `src/App.tsx:139-145` mount `ProfilePage` for `/profile/:username`, section subsections, and about subsections.
2. Identifier parsing: `src/lib/profileRoute.ts:32-48` sends UUID-shaped segments to the `id` column and all other segments to `username`.
3. UUID read: `src/pages/ProfilePage.tsx:75-99` calls `getProfileById`.
4. Username read: `src/pages/ProfilePage.tsx:101-117` calls `profilesApi.getProfileByUsername`, which performs an exact `username=eq.<value>` lookup and only then a case-insensitive fallback (`src/api/profiles.ts:84-118`).
5. Both reads use the same `PUBLIC_PROFILE_COLUMNS` allowlist and the same registry-routed direct REST client described above.
6. `src/pages/ProfilePage.tsx:85-94,150-155` treats a readable empty result as `/404`; JWT/RLS/routing errors go through `fail(error)` at lines 81-84 and 104-109.

SEO is separate: `src/api/profiles.ts:151-168` calls `/functions/v1/publicProfileIndexing` only for the indexing preference; `src/hooks/useProfileSeo.ts:32-99` applies canonical/robots metadata. `src/__tests__/profileDataAccess.test.ts:265-277` confirms this sidecar is not used for display data.

### 2.3 Profile creation and writes

1. On auth state: `src/hooks/useAuth.tsx:62-70` calls `profilesApi.ensureProfile` with the Central Auth `authUser.id`.
2. Own-profile lazy creation: `src/pages/Profile.tsx:61-69` calls `ensureProfile` with `user.id`.
3. Username-route lazy creation: `src/pages/ProfilePage.tsx:111-142` looks up a Central Auth user by username, then calls `ensureProfile` with that user's ID.
4. `ensureProfile`: `src/api/profiles.ts:263-292` reads by ID, then inserts `{ id: user.id, username, display_name }` (`src/api/profiles.ts:279-283`) through `dataClient`, selects the six public columns back, and re-reads on insert error.
5. Other writes: `updateProfile` at `src/api/profiles.ts:170-172` and `updateDisplayPreferences` at `src/api/profiles.ts:67-69` also go through `dataClient`.
6. `dataClient.execute()` marks every non-`select` method as `write` (`src/lib/supabase/dataClient.ts:357-361`) and uses the same registry client and forwarded Central token.

The live FK result means the old `23503` identity-FK blocker is not confirmed. It does not prove the insert succeeds: RLS `WITH CHECK`, grants, and Profiles JWT trust remain unverified.

### 2.4 Custom `Authorization` handling

Normal profile display does **not** set a custom `Authorization` header in application code. It uses the Supabase client's `accessToken` callback (`src/lib/supabase/clientFactory.ts:58-61`), which is the supported way to send third-party/custom JWTs. Tests verify the forwarded bearer value at `src/__tests__/profileDataAccess.test.ts:189-198`.

Manual `Authorization: Bearer` headers exist elsewhere for Edge Function and other non-profile transports, for example `src/lib/supabase/crossProject.ts:34-105`, `src/api/posts.ts:226-230`, and `src/services/liveSignalingClient.ts:83-89`. `getMyProfile` at `src/lib/supabase/crossProject.ts:107-130` is an Edge Function path, but it is not the normal profile display path and was not changed or used here.

## 3. JWT algorithm and issuer analysis

### 3.1 Evidence categories

| Category | Evidence |
|---|---|
| Public OIDC/JWKS | Discovery endpoint is reachable; issuer is exactly `https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1`; JWKS contains one EC P-256 public verification key with `alg: ES256` and a `kid`. |
| Supplied live token evidence | On 2026-11-27 the actual browser access token had `alg = HS256`, `kid` present, `role = authenticated`, matching `iss`, and UUID `sub`. Its signature was not independently verified. |
| Live database evidence supplied by the task | `pg_constraint` query for FKs on `public.profiles` returned no rows. |
| Repository evidence | Direct REST call paths, six-column allowlist, RLS migrations, absence of `auth.jwt()` issuer policies, token forwarding. |
| Unknown | Profiles Third-Party Auth issuer registration, Profiles JWT verification configuration, live RLS policy definitions, live grants, real REST acceptance, token signature validity. |

### 3.2 Why ES256 JWKS and HS256 token are different facts

- A JWKS publishes **public verification keys** for asymmetric algorithms. Supabase exposes asymmetric keys at `<issuer>/.well-known/jwks.json`; public keys can verify signatures but cannot create them.
- HS256 uses HMAC with a **shared secret**. There is no public-key counterpart. A published EC public key cannot verify an HMAC signature, and a `kid` on an HS256 token does not make it verifiable by an ES256 JWKS entry.
- Supabase's Custom OIDC documentation explicitly requires JWTs to be signed with an **asymmetric** key and to include `kid`; symmetrically signed JWTs such as HS256 are not supported.
- Supabase Auth can still issue HS256 tokens via the legacy/shared-secret signing system. That is a different mechanism from Custom OIDC trust based on `jwks_uri`.
- Discovery advertises `id_token_signing_alg_values_supported` values including HS256/ES256/RS256. That metadata concerns ID tokens and provider capability; it does not prove the actual Data API access-token algorithm. The observed access-token header is the relevant fact.
- Decodable header and claims are not validation. Without signature verification, an attacker could construct the same header/claims. The token must not be called valid merely because it can be decoded.

### 3.3 Requirement-by-requirement status

| Requirement | Status | Reasoning |
|---|---|---|
| HTTPS OIDC discovery URL | PASS | Public endpoint returned valid metadata for the exact expected issuer. |
| Exact issuer string | PASS for discovery; UNKNOWN for live trust | Discovery issuer matches; actual Profiles accepted issuer list was not inspected. |
| Asymmetric access-token signature | **FAIL for current token** | Actual access-token `alg` is HS256. |
| `kid` in token header | PASS as observed shape | Present, but HS256 `kid` does not point to a public verification key. |
| Public JWKS key available | PASS | One ES256 EC P-256 public verification key exists. |
| JWKS can validate current token | **FAIL** | Public EC key cannot validate HMAC-SHA256. |
| `role=authenticated` | PASS as observed shape; UNKNOWN as verified claim | Present in decoded token; signature not verified and Profiles interpretation unknown. |
| `iss` matches Central Auth | PASS as observed shape; UNKNOWN as verified claim | Present/matching in decoded token; signature not verified. |
| UUID `sub` | PASS as observed shape; UNKNOWN as verified claim | UUID shape satisfies `auth.uid()` casting requirement if authentic. |
| Profiles accepts the token | **UNKNOWN** | No successful real Profiles REST request was performed or supplied. |
| Custom OIDC registration viable with current token | **NO** | HS256 is outside Custom OIDC requirements. |

### 3.4 What Supabase verification models imply

1. **Standard Supabase Auth** verification: a project verifies tokens with its own configured JWT secret or signing keys. Forwarding a Central Auth token to Profiles only works if Profiles is configured to trust the same signing material. No local evidence shows that configuration.
2. **Third-Party / Custom OIDC** verification: the trusting project reads public keys from the issuer's `jwks_uri`. This requires asymmetric tokens. The current HS256 token does not qualify.
3. **Shared-secret trust across projects**: technically possible in principle, but it would require copying the Central Auth JWT secret into Profiles or otherwise verifying with shared material. This task expressly prohibits recommending that, and Supabase documentation warns against shared-secret JWTs. It is not a safe or selected architecture.

## 4. Profiles RLS and identity analysis

### Repository policy evidence

- `supabase/migrations/20250912120930_6e0854b9-d997-4332-a583-aae6249b0bf3.sql:1-21` enables RLS on `public.profiles` and creates:
  - `SELECT ... USING (true)`;
  - `UPDATE ... USING (auth.uid() = id)`;
  - `INSERT ... WITH CHECK (auth.uid() = id)`.
- `supabase/migrations/20250913225314_a7e84bcf-e2c3-43f6-beff-a30031dea045.sql:28-48` defines local `public.is_blocked(uuid,uuid)` and replaces the SELECT policy with `NOT is_blocked(auth.uid(), id)`.
- `supabase/migrations/20260530000000_add_block_type_to_blocks.sql:62-67` replaces it with `NOT is_blocked(auth.uid(), id, 'full')`, so only full blocks hide profiles.
- No `auth.jwt()` issuer restriction was found in the repository migrations. Adding a restrictive `iss` policy is required by Supabase when more than one issuer is trusted; no such verified live policy exists in the evidence.
- Generated types list many private profile columns, including `email`, birth fields, `vault_pin`, and `vault_recovery_code` (`src/integrations/supabase/types.ts:2849-2882`), while normal display selects only the six public columns (`src/api/profiles.ts:56-61`). The narrower `select` is a frontend defence, not a substitute for RLS.

### Interpretation

- `auth.uid()` derives identity from the JWT `sub` claim cast to UUID. It does **not** require a row in the Profiles project's local `auth.users`. The observed UUID-shaped `sub` is compatible in shape if the token is authentic and Profiles accepts the issuer/key.
- The repository's INSERT/UPDATE policies compare `auth.uid()` to `profiles.id`. If Profiles accepts the Central Auth JWT as `role=authenticated`, Central Auth UUIDs can satisfy these policy predicates without duplicate local Auth users.
- The live FK result removes the repository-migration assumption that `profiles.id` referenced Profiles `auth.users(id)`. Generated types also omit that relationship (`src/integrations/supabase/types.ts:2849-3050`), consistent with the live result, but only the supplied live query is evidence of live FK absence.
- Live RLS definitions, grants, and function availability are **UNKNOWN**. Repository migrations are not proof of live policy state.
- The Blocking domain is a separate Supabase project in the current architecture. Repository migrations define local `blocks`/`is_blocked` objects in the Profiles database, but their live existence and behavior must not be assumed. A live policy calling `is_blocked(auth.uid(), id, 'full')` needs a callable function in the Profiles authorization context.
- If JWT trust fails and the request runs as `anon`, or if `auth.uid()` is null, blocked-profile filtering may not behave as intended. This must be verified, not inferred.
- Silent RLS row filtering returns an empty result with no error; `ProfilePage.tsx:85-94,150-155` treats that as `/404`. This can make a real but unauthorized profile look like a dead indexed URL.

## 5. Confirmed facts versus unknowns

| Item | Status | Source |
|---|---|---|
| Central Auth discovery URL reachable | CONFIRMED | Supplied/public evidence. |
| Exact issuer `https://ojdhztcetykgvrcwlwen.supabase.co/auth/v1` | CONFIRMED | Discovery and task evidence. |
| JWKS contains one ES256 EC public key with `kid` | CONFIRMED | Public JWKS. |
| Actual access token is HS256 with `kid` | CONFIRMED as supplied live evidence | 2026-11-27 browser token inspection. |
| Actual token has `role=authenticated`, matching `iss`, UUID `sub` | CONFIRMED as supplied live evidence | Header/claim inspection only. |
| Actual token signature verified | NOT DONE / UNKNOWN | Explicitly not independently verified. |
| Profiles issuer registered in Third-Party Auth | UNKNOWN | No authorized live config evidence. |
| Profiles JWT verification mechanism/config | UNKNOWN | Not safely inspectable locally. |
| Profiles accepts Central Auth bearer token | UNKNOWN | No real successful REST result supplied. |
| Live FK on `public.profiles.id` to `auth.users(id)` | CONFIRMED ABSENT in inspected live schema | `pg_constraint` query returned no rows. |
| Live RLS policies and grants | UNKNOWN | Repository migrations only. |
| Live `is_blocked` function definition/availability | UNKNOWN | Repository migrations only. |
| Direct browser read path exists in code | CONFIRMED | `profiles.ts`, `dataClient.ts`, `clientFactory.ts`, tests. |
| Six public columns only on normal display | CONFIRMED | `PUBLIC_PROFILE_COLUMNS` and tests. |
| No Gateway/Edge for ordinary profile display | CONFIRMED in code | `profileDataAccess.test.ts:265-277`. |
| Duplicate local Auth users created by code | NOT FOUND | Repository search; `centralAuth.ts` signs up centrally. |
| Real write success with Central Auth UUID | UNKNOWN | Requires live JWT acceptance and RLS verification. |

## 6. Viable architecture comparison

No option is selected or implemented in this phase. The comparison below is evidence-bound; the final choice requires the verification in §7.

| Option | Security implications | RLS implications | Direct browser reads | Local Auth users | SEO routes | SQL or Dashboard changes |
|---|---|---|---|---|---|---|
| **1. Supabase Custom OIDC after Central Auth tokens become asymmetric** | Strongest supported model: public-key verification, no shared secret in Profiles, revocation via JWKS. Current HS256 token is incompatible; Central Auth would need an asymmetric signing key and rotation. | `role=authenticated` and UUID `sub` let `auth.uid()` work. Add restrictive `iss` policy if more than one issuer is trusted. Keep RLS enabled and six-column allowlist. | Yes, using existing `accessToken` callback and direct REST. | No duplicates needed. | Preserved; no route/canonical/robots change. | Dashboard/Management API issuer registration; possible SQL for restrictive issuer policy. |
| **2. Server-side token verification/translation boundary only if unavoidable** | Can verify HS256 via Central Auth's Auth server (`/auth/v1/user`) rather than copying secrets, but adds a trusted server component. Minting a Profiles JWT would require server-only signing material and creates a powerful token issuer. | If the server uses a broad service-role client, RLS is bypassed; any boundary must be narrowly scoped and must not expose private fields. | Can preserve direct browser reads for public display, but writes/private reads may route through the boundary. | No duplicates required if identity is passed via verified claims. | Can be preserved if routes untouched. | Possibly SQL/Dashboard for the narrow server identity path; Edge/Vercel would conflict with this task's ordinary-display prohibition. |
| **3. Narrow public profile read model exposing only six columns** | Reduces data exposure, but a `security definer` view/RPC can accidentally bypass RLS and block filtering. Must remain block-aware. | Could allow anonymous reads of only public columns; does not solve authenticated writes or private settings. | Yes. | No. | Preserved if URLs unchanged. | Requires SQL to create/alter a view/RPC or anon policy; not done here. |
| **4. Mirror/provision Profiles `auth.users` rows from Central Auth** | Creates a second identity surface, lifecycle drift, credential/Admin API risk, and duplicate users. Explicitly contrary to the decision standard. | Could satisfy legacy `auth.uid()` assumptions, but adds sync and deletion hazards. | Yes only after mirroring. | **Requires local users.** | Preserved technically, but rejected by the objective. | Requires server Admin API/service-role operations and possibly SQL. |
| **5. Configure Profiles to trust the Central Auth legacy JWT secret** | Technically narrow, but shares a high-impact secret across projects; unsafe rotation, impersonation blast radius, and explicitly prohibited here. | Could make `auth.uid()` work, but no evidence of current configuration and no safe secret handling. | Yes. | No. | Preserved. | Dashboard/config change with secret handling; **not recommended**. |

Evidence-based constraint: option 1 is the only supported no-duplicate-users architecture that preserves direct browser reads without a normal-display Edge Function, **but it is not currently compatible with the observed HS256 access token**. Options 2 and 3 are technically viable only as narrowly scoped supplements and are not approved by this task for ordinary display. Options 4 and 5 are rejected on security/objective grounds.

## 7. Recommended next verification step

One controlled, read-only verification phase should establish all remaining facts before any remote change:

1. **Authorized live configuration evidence**: inspect, through an explicitly authorized read-only mechanism, the Profiles Third-Party Auth provider list and JWT verification configuration. Record issuer URL, provider type, and whether asymmetric JWKS verification or any shared-secret verification is configured. Never record secret values.
2. **Authorized live database evidence**: run read-only catalog queries for `public.profiles` policies, grants, and callable blocking/identity functions. Confirm whether policies use `auth.uid()`, `auth.jwt()`, and `iss`, and whether anon/SELECT/INSERT/UPDATE are allowed.
3. **One real acceptance check**: using an existing valid session, make a single normal direct REST read and record only HTTP status and sanitized error code/kind. Do not print, save, or log the token or response body contents beyond allow-listed metadata.
4. **Signature verification decision**: determine whether Central Auth can rotate to an asymmetric signing key. If yes, verify that new access tokens carry `alg` ES256/RS256 and a `kid` matching JWKS, and that `role`, `iss`, and UUID `sub` remain present. Only then consider issuer registration.
5. **Write check after read acceptance**: verify INSERT/UPDATE under the same accepted identity before claiming write compatibility.

No issuer registration, key rotation, SQL mutation, or implementation should occur until these checks pass.

## 8. Exact SQL or Dashboard evidence needed in future, not executed here

The following are evidence requests for a future authorized phase, not actions performed in this phase.

### 8.1 Dashboard or authorized read-only configuration evidence

- Profiles project → Authentication → Sign In / Providers → Third-Party Auth: provider type and issuer URL list.
- Profiles project → Settings/Authentication JWT configuration: whether verification uses asymmetric signing keys with JWKS or a legacy/shared secret. Record key type/status/algorithm only; never copy secrets.
- Central Auth project → JWT signing keys: current key type/algorithm/status and whether an asymmetric key is in use for new access tokens. Do not export private keys.
- A sanitized real request outcome: HTTP status plus allow-listed error code such as `PGRST301`, `42501`, or `403`; no token, no full JWT, no personal claim values.

### 8.2 Read-only catalog queries, prepared but NOT executed

Policies:

```sql
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'profiles'
ORDER BY policyname;
```

Blocking/identity functions referenced by policies:

```sql
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_get_function_arguments(p.oid) AS arguments,
  pg_get_function_result(p.oid) AS result,
  p.prosecdef AS security_definer,
  pg_get_functiondef(p.oid) AS definition
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('is_blocked', 'is_friend', 'uid', 'jwt')
ORDER BY p.proname;
```

Grants:

```sql
SELECT
  grantee,
  string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name = 'profiles'
GROUP BY grantee
ORDER BY grantee;
```

Foreign keys, rechecked read-only:

```sql
SELECT
  c.conname AS constraint_name,
  src_ns.nspname AS source_schema,
  src_cls.relname AS source_table,
  src_att.attname AS source_column,
  ref_ns.nspname AS referenced_schema,
  ref_cls.relname AS referenced_table,
  ref_att.attname AS referenced_column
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

If more than one issuer is ever trusted, live evidence must also confirm a restrictive `iss` policy. None was found in repository migrations.

## 9. Security and SEO regression risks

### Security risks

1. **Shared-secret trust**: copying the Central Auth JWT secret into Profiles would give Profiles the ability to accept forged user tokens and would create coupled rotation/compromise risk. Prohibited here.
2. **Browser exposure**: any JWT secret or private key exposed through `VITE_`, public env, source, logs, or bundles would allow impersonation. No secret was read, printed, or saved in this phase.
3. **Unverified claims**: HS256 header/claims decode successfully but are not proof of identity until signature verification succeeds.
4. **Wrong role**: if `role=authenticated` is ignored or absent at Profiles, the request can run as `anon`; that changes RLS outcomes and can make blocking checks ineffective.
5. **Multiple issuers**: `sub` values from different issuers can collide. Without a restrictive `iss` policy, one trusted issuer may authorize another issuer's subject.
6. **Service-role bypass**: any future translation boundary that uses a service-role client must not become a general profile data proxy; that would defeat RLS and expose private columns.
7. **Private fields**: generated types include private profile columns. The six-column allowlist must remain the normal display contract, and RLS must still be enforced.
8. **Blocking behavior**: policies calling `is_blocked(auth.uid(), ...)` need live verification. A null identity or unavailable function changes visibility semantics.
9. **Silent denial**: RLS filtering can return no error; the current UI may show `/404` for a real but unauthorized profile.

### SEO risks

1. `/profile/:username` and `/profile/:id` routes must remain unchanged (`src/App.tsx:138-145`; `src/lib/profileRoute.ts:32-48`).
2. Canonical must remain the absolute profile URL (`src/lib/profileSeo.ts:104-122`).
3. Indexable profiles must keep paired `index,follow`; withheld profiles must keep `noindex,nofollow` (`src/lib/profileSeo.ts:115-138`).
4. `useProfileSeo` applies pending `index,follow` before the sidecar responds (`src/hooks/useProfileSeo.ts:38-43,68-89`), while `getProfileSearchEngineIndexing` fails closed to `false` (`src/api/profiles.ts:151-168`). Any identity change that delays or breaks display can lengthen this window or turn real profiles into `/404`.
5. The indexing sidecar is an Edge Function but must remain an SEO sidecar, not a normal display dependency.

## 10. Change statement

No implementation changes were made. No application source file, migration, SQL script, database object, RLS policy, Supabase setting, Third-Party Auth provider, signing key, JWT secret, deployment, commit, or push was changed.

The only artifact created in this phase is the required report:

`reports/PHASE_3G_D_PROFILES_JWT_COMPATIBILITY_INVESTIGATION.md`

No SQL was executed. No Management API or Dashboard mutation was called. No sign-in was attempted and no test user, token, or session was created. No access token, refresh token, JWT secret, private key, service-role key, anon key, or personal claim value was printed, logged, or saved. No complete JWT was decoded or persisted by this phase. Public Supabase documentation and the previously supplied public OIDC/JWKS evidence were read only.

Pre-existing uncommitted work from earlier phases was not edited, reformatted, committed, pushed, or deployed.
