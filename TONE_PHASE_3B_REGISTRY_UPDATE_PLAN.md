# TONE — Phase 3B Registry Update Plan (prepared, not executed)

Workspace: `/workspaces/codespaces-blank/tone-your-social-voice`
Governing task: `/workspaces/codespaces-blank/do.md` (Phase 3B).
Status: **prepared only**. No SQL was executed, no Registry row was updated, no RLS/policy/configuration was changed, no Edge Function was deployed, no Storage object was changed, no secret was printed, and no commit/push/deploy occurred.

This plan is the companion to `TONE_PHASE_3B_REGISTRY_OWNERSHIP_MATRIX.md`. It records the live read-only Registry inspection, exact proposed metadata values for mappings that are confirmed by evidence, validation of foreign-key destinations and routing ambiguity, and the decisions still required before Phase 3C.

---

## 1. Authorized read-only connection used

- Source: local `.env` in the repository, variables `VITE_INFRA_SUPABASE_URL` and `VITE_INFRA_SUPABASE_ANON_KEY` only.
- Infrastructure project ref resolved from that URL: `lwtzhnrvobiovdnzbthg` (the mandatory Infrastructure project).
- No Supabase MCP integration was advertised (`list_mcp_resources` returned no resources/templates).
- No service-role key, JWT secret, Management PAT, or other privileged credential was read, used, or printed.
- Credential values are intentionally omitted from this document. Where anon-key presence is reported, the value is shown as `present (value redacted)`.

Read-only operations performed against the public view:

```sh
# Extended-column probe (no writes):
GET {VITE_INFRA_SUPABASE_URL}/rest/v1/infrastructure_projects_public
    ?select=project_key,domain,project_url,status,priority,region,health_status,
            responsibility,operation_types,read_destination,write_destination,partition_key
    &order=priority.asc

# Eight-column compatibility read (no writes):
GET {VITE_INFRA_SUPABASE_URL}/rest/v1/infrastructure_projects_public
    ?select=project_key,domain,project_url,anon_key,status,priority,region,health_status
    &order=priority.asc

# Anon-key presence-only read; values were not printed:
GET {VITE_INFRA_SUPABASE_URL}/rest/v1/infrastructure_projects_public
    ?select=project_key,anon_key
```

Results:

- Extended-column probe: **HTTP 400**, PostgREST code `42703`, message `column infrastructure_projects_public.responsibility does not exist`.
- Eight-column read: **HTTP 200**.
- Anon-key presence read: **HTTP 200**.

Runtime conclusion: the deployed public view is still the eight-column compatibility shape. The extended metadata columns are not live. Static review of the Phase 2I package is not runtime validation.

---

## 2. Live Registry inspection summary

| Item | Observed value |
|---|---:|
| Active Registry rows (`status = 'active'`) | 109 |
| Distinct Supabase project references | 14 |
| Distinct domains | 109 |
| Duplicate domains | 0 |
| Duplicate `project_key` values | 0 |
| Priority values | `1` only |
| Health statuses | `online`, `offline` |
| Offline rows | 6 |
| Rows with non-empty anon key | 109 / 109 |

Offline rows (all are `status = 'active'`, so current frontend routing does not exclude them by health):

| project_key | domain | project reference | health |
|---|---|---|---|
| `music-1` | `music` | `ogpgaelxuulfsdwgjmvj` | offline |
| `friendships-1` | `friendships` | `ojdhztcetykgvrcwlwen` | offline |
| `user-feedback-1` | `user_feedback` | `ojdhztcetykgvrcwlwen` | offline |
| `comment-reactions-1` | `comment_reactions` | `zkhxahlmrtvurgohlloh` | offline |
| `music-library-1` | `music_library` | `ogpgaelxuulfsdwgjmvj` | offline |
| `muted-users-1` | `muted_users` | `ojdhztcetykgvrcwlwen` | offline |

Previously blocked domains checked directly:

| Domain | Registry row | Project reference | Health | Interpretation |
|---|---|---|---|---|
| `media_library` | none | — | — | missing Registry domain |
| `trusted_devices` | none | — | — | missing Registry domain |
| `music` | `music-1` | `ogpgaelxuulfsdwgjmvj` | offline | registered owner, unhealthy |
| `music_library` | `music-library-1` | `ogpgaelxuulfsdwgjmvj` | offline | registered owner, unhealthy |
| `conversations` | `convrsation-1` | `jzjbvitxdumpnqdloteo` | online | registered owner |
| `messages` | `messages-1` | `jzjbvitxdumpnqdloteo` | online | registered owner |
| `message_reads` | `message-reads-1` | `jzjbvitxdumpnqdloteo` | online | registered owner |
| `conversation_participants` | `conversation-participants-1` | `jzjbvitxdumpnqdloteo` | online | registered owner |
| `groups` | `groups-1` | `ppyesrjlayditktmmmdq` | online | registered owner |
| `friends` | `friends_1` | `ojdhztcetykgvrcwlwen` | online | registered owner; separate `friendships-1` row is offline |
| `editor_projects` | `editor-projects-1` | `ojdhztcetykgvrcwlwen` | online | registered owner |
| `report-evidence` | none | — | — | missing Registry domain |
| `stories` | `stories-1` | `jbwqgdzogbshrswxgtmr` | online | registered owner |
| `live_streams` | none (`lives` exists) | `plpodouushpsuitqmlzy` | online | approved project ref present under a different domain name |

Full sanitized row inventory is recorded in Appendix A of this plan.

---

## 3. Phase 2I SQL package status

- Authoritative package: `/workspaces/codespaces-blank/TONE_PHASE_2I_CORRECTED_SQL_PACKAGE.md`.
- Verified hash before and after this phase: `aacb599e96a1b966b5787b44d8df3b38da9403d658bb8dacaa90d793f9510afb`.
- The package was reviewed read-only only. Its own status statement says no SQL was executed, no Supabase or remote database was contacted, and no runtime validation was performed.
- The live `42703` error above independently confirms that the five metadata columns are not present in the deployed public view.
- No migration was applied in this phase.

Safest validation path when approved: create a **separate isolated Supabase test project**, apply the Phase 2I package there as an authorized operator, run its forward and rollback verification in that test project, then repeat the read-only REST probes against that test project. Do not validate directly in production. Do not substitute local PostgreSQL or a local database replacement for this check.

No safe isolated Supabase test environment is currently available in this Codespace: no Supabase MCP integration, no staging/test project credentials, and no Supabase CLI binary were present. Docker exists, but starting a local stack was not done and would not validate production catalog behavior or the real multi-project registry.

---

## 4. Compatibility and safety constraints for Phase 3C

The current frontend loader supports both shapes:

- Eight-column compatibility view: `project_key, domain, project_url, anon_key, status, priority, region, health_status`.
- Extended view: the same eight columns plus `responsibility, operation_types, read_destination, write_destination, partition_key`.

Required behavior of any future Registry change:

1. Preserve the eight-column compatibility path; do not remove or rename the original view columns.
2. Never expose privileged columns through the public view.
3. Keep `project_key` unique and non-null; the Phase 2I preflight already enforces this.
4. Keep one active row per domain unless a deliberate, evidence-backed partition exists. The live Registry currently has no duplicate domains.
5. `operation_types` must contain only `read`, `write`, `sync`, `auth` and must not contain NULL.
6. `read_destination` and `write_destination`, when set, must reference an existing `project_key`; self-reference is valid and creates no cross-project cycle.
7. `partition_key` must remain NULL unless the frontend passes a matching `partitionKey`. Current callsites do not pass one, so setting a partition key would fail closed.
8. Health status is informational in today's resolver. Offline-but-active rows still resolve; therefore offline owners require an explicit human decision before being used.

---

## 5. Exact proposed Registry metadata values (confirmed mappings only)

`responsibility` = `responsibility` column value; `ops` = `operation_types`; `read` = `read_destination`; `write` = `write_destination`; `partition` = `partition_key`.
All values below are **proposals only** and were not applied.

### 5.1 Existing rows — approved key domains

| project_key | domain | responsibility | ops | read | write | partition | Why safe |
|---|---|---|---|---|---|---|---|
| `users-1` | `users` | `users` | `read, write, sync, auth` | `users-1` | `users-1` | NULL | Registered project ref matches mandatory central Auth ID; frontend injects that approved project key and uses `auth` plus table reads/writes. |
| `posts-1` | `posts` | `posts` | `read, write, sync` | `posts-1` | `posts-1` | NULL | Registered project ref matches mandatory Posts ID; frontend injects that approved key. |
| `profiles-1` | `profiles` | `profiles` | `read, write, sync` | `profiles-1` | `profiles-1` | NULL | Registered project ref matches mandatory Profiles ID; frontend injects that approved key. |
| `blocking-1` | `blocking` | `blocking` | `read, write, sync` | `blocking-1` | `blocking-1` | NULL | Registered project ref matches mandatory Blocking ID; frontend injects that approved key. |

`live_streams` is **not** an existing Registry row. The mandatory Live Sessions project ref is registered only as domain `lives` (`lives-1`). See unresolved decisions in section 7.

### 5.2 Existing rows — confirmed by Registry plus local implementation evidence

No additional row-level confirmed mappings were found. The four approved-key rows in section 5.1 are the only mappings with exact proposed metadata values. All other confirmed rows in the ownership matrix are resource-level findings (RPC or bucket); they do not authorize a new or different Registry row.

### 5.3 Existing rows — owner registered but offline

No metadata values are proposed for these rows. Their registered owners are identifiable, but the rows are `offline` and therefore require an explicit human decision before any routing metadata is assigned or health is changed.

| project_key | domain | project reference | Status | Proposed values | Why withheld |
|---|---|---|---|---|---|
| `music-1` | `music` | `ogpgaelxuulfsdwgjmvj` | offline | **None** | Host unreachable in read-only probes; split from `music_library` unresolved. |
| `friendships-1` | `friendships` | `ojdhztcetykgvrcwlwen` | offline | **None** | Offline row; relationship to online `friends` domain unresolved. |
| `user-feedback-1` | `user_feedback` | `ojdhztcetykgvrcwlwen` | offline | **None** | Offline row; no independent deployment evidence. |
| `comment-reactions-1` | `comment_reactions` | `zkhxahlmrtvurgohlloh` | offline | **None** | Offline row; conflicts with dedicated `comments-1` table evidence. |
| `music-library-1` | `music_library` | `ogpgaelxuulfsdwgjmvj` | offline | **None** | Host unreachable in read-only probes; split from `music` unresolved. |
| `muted-users-1` | `muted_users` | `ojdhztcetykgvrcwlwen` | offline | **None** | Offline row; no independent deployment evidence. |

### 5.4 Missing rows — do not create until decisions are made

No rows are proposed for creation. A missing Registry domain cannot be filled from a similarly named bucket, table, or approved project ref.

| Missing domain / resource | Evidence | Proposed values | Why withheld |
|---|---|---|---|
| `media_library` | No live Registry row; all 13 reachable project hosts returned HTTP 404 `PGRST205` for the `media_library` table; the remaining registered host was unreachable. | **None** | No verified owner. |
| `trusted_devices` | No live Registry row; all 13 reachable project hosts returned HTTP 404 `PGRST205` for the `trusted_devices` table; the remaining registered host was unreachable. | **None** | No verified owner. |
| `report-evidence` | No live Registry row. A private bucket of this name was confirmed on `ojdhztcetykgvrcwlwen`, but the bucket is addressed with public URLs and bucket hosting is not table-domain ownership. | **None** | No verified domain owner or safe URL model. |
| `live_streams` | No live Registry row. The approved Live Sessions ref is registered only as `lives` (`lives-1`). | **None** | Mapping `live_streams` to `lives` is an explicit human decision. |

---

### 5.5 Exact prepared UPDATE statements (do not execute in Phase 3B)

These statements are the executable form of section 5.1. They target the base table, not the public view, and must only be considered after Phase 2I is applied and validated in an isolated Supabase test project. They were **not** executed.

```sql
BEGIN;

UPDATE public.infrastructure_projects
   SET responsibility = 'users',
       operation_types = ARRAY['read','write','sync','auth']::text[],
       read_destination = 'users-1',
       write_destination = 'users-1',
       partition_key = NULL
 WHERE project_key = 'users-1'
   AND domain = 'users';

UPDATE public.infrastructure_projects
   SET responsibility = 'posts',
       operation_types = ARRAY['read','write','sync']::text[],
       read_destination = 'posts-1',
       write_destination = 'posts-1',
       partition_key = NULL
 WHERE project_key = 'posts-1'
   AND domain = 'posts';

UPDATE public.infrastructure_projects
   SET responsibility = 'profiles',
       operation_types = ARRAY['read','write','sync']::text[],
       read_destination = 'profiles-1',
       write_destination = 'profiles-1',
       partition_key = NULL
 WHERE project_key = 'profiles-1'
   AND domain = 'profiles';

UPDATE public.infrastructure_projects
   SET responsibility = 'blocking',
       operation_types = ARRAY['read','write','sync']::text[],
       read_destination = 'blocking-1',
       write_destination = 'blocking-1',
       partition_key = NULL
 WHERE project_key = 'blocking-1'
   AND domain = 'blocking';

-- Expected: exactly four updated rows.
-- Abort and investigate if the count is not 4.
COMMIT;
```

Post-update read-only verification query (after Phase 2I):

```sql
SELECT project_key, domain, responsibility, operation_types,
       read_destination, write_destination, partition_key
  FROM public.infrastructure_projects_public
 WHERE project_key IN ('users-1','posts-1','profiles-1','blocking-1')
 ORDER BY project_key;
```

This query selects only public metadata columns. It does not select `anon_key` or any privileged column.

---

## 6. Foreign-key, cycle, and ambiguity validation

### 6.1 Self-FK and domain uniqueness

- The only exact proposed values are the four section 5.1 updates. Every proposed `read_destination` and `write_destination` is the row's own `project_key`; therefore each value resolves to an existing project row and is a valid self-reference under `infrastructure_projects_read_destination_fkey` and `infrastructure_projects_write_destination_fkey`.
- No proposed mapping points a destination at another project, so no cross-project dependency is introduced.
- The four proposed rows have four distinct domains and four distinct project keys. The live Registry baseline already has 109 active rows with 109 unique domains and 109 unique `project_key` values, so these UPDATEs do not create duplicate keys or duplicate-domain candidates.
- No INSERT is proposed. No metadata values are proposed for the six offline rows or the four missing domains.

### 6.2 Cycles and ambiguity

- A destination cycle requires at least one row whose destination points at a different project. Every proposed destination is self-referential, so there are no proposed cycles.
- The routing resolver requires a single active candidate after all explicit selectors. Because each confirmed row is the sole active row for its domain and receives matching `responsibility`, `operation_types`, and self-destinations, the four updates do not introduce domain ambiguity.
- `partition_key` is NULL for all proposed rows. The resolver does not require partition matching for NULL, and because each domain has one confirmed row, no bypass or ambiguity is created.
- Live Registry keys are registry-local names (`users-1`, `posts-1`, `profiles-1`, `blocking-1`), while approved identities are Supabase project refs. The plan updates by `project_key` and supplies the approved ref as identity evidence in `responsibility`; it never substitutes a project ref for a registry key.
- `live_streams` vs `lives` remains ambiguous and is deliberately unmapped. `lives-1` must not be silently reused.
- The music split remains ambiguous: `music` and `music_library` are two separate offline rows on the same unreachable ref. No mapping is proposed.
- Gateway-computed RPC paths and direct SQL RPC paths must not both be enabled for the same name; doing so would create a behavioral ambiguity even when Registry metadata is valid.

### 6.3 Eight-column compatibility and privilege safety

- The Phase 2I migration preserves the first eight view columns exactly: `project_key`, `domain`, `project_url`, `anon_key`, `status`, `priority`, `region`, `health_status`; the five metadata columns are appended after them.
- No proposed statement modifies those eight columns, any privileged base-table column, grants, ownership, RLS policies, or the active-only view filter.
- No proposed statement exposes a service-role key or any secret. Project refs and registry keys are non-secret identifiers; anon key values are redacted everywhere in this document.
- The read-only runtime check confirmed the extended columns are absent today: an anon GET selecting them failed with HTTP 400 / `42703`. This plan is therefore a post-Phase-2I update plan, not an instruction to apply Phase 2I in Phase 3B.

---

## 7. Missing evidence and decisions required

### 7.1 Required before any SQL is applied

1. **Approve the four confirmed row updates** in section 5.1, or state a different owner for one or more rows.
2. **Decide the offline-row policy** for `music`, `music_library`, `friendships`, `user_feedback`, `comment_reactions`, and `muted_users`. Their rows are active but unhealthy; no metadata is proposed until there is explicit approval.
3. **Decide `live_streams` vs `lives`**: either add a dedicated `live_streams` row with an approved identity, or explicitly document that `lives-1` is the intended owner. No silent alias is proposed.
4. **Provide a reachable owner or safe verification path** for `ogpgaelxuulfsdwgjmvj` to resolve `music` and `music_library`; its host did not respond to read-only probes.
5. **Approve or correct the Storage findings** in matrix section 5. The evidence supports `chat_media`, `group_covers`, `stories`, `editor_videos`, `avatars`, `covers`, and `stickers` as public; `message_audios` and `report-evidence` as private. This conflicts with existing Phase 3A bucket mappings, and several configured buckets were not found live.
6. **Decide the RPC operation model** for the probable/unresolved rows in matrix section 4, especially cross-project `auth.uid()` calls, `get_or_create_dm` as a write, gateway-only `get_unread_conversation_ids`/ `get_people_you_may_know`, and the poll/group/music splits.
7. **Decide the Realtime channel model** for group events, live sessions, and Supabase presence. No such channels were found; broad prefixes are not justified. `followed-hashtags-posts` requires a decision because it maps to `posts` but listens to `hashtag_links`, which is on `hashtags-1-3`.
8. **Decide how approved refs are validated** against registry-local `project_key` values. Phase 3B tested and then reverted a local identity-matching change; the approved ref is not currently interchangeable with a registry key.
9. **Approve Phase 2I separately** with a backup/rollback window and isolated validation. It has not been applied during Phase 3B.

### 7.2 Evidence that would change unresolved rows

- An applied Registry row with the five extended metadata columns visible through `infrastructure_projects_public`.
- A deployed function/table/bucket/channel probe on the specific registered host, not merely a local migration or similarly named artifact.
- Explicit confirmation of which Supabase project a migration was applied to, especially for multi-project domains.
- A verified caller strategy (gateway, Edge Function, or shared-auth host) for any RPC that uses `auth.uid()` on a non-Auth host.
- A single authoritative decision where frontend hints conflict with SQL bodies or Realtime channel tables.

### 7.3 Explicitly out of scope for Phase 3B

- Applying DDL, UPDATEs, RPC creation, RLS changes, Storage changes, or Realtime publication changes.
- Writing to any Supabase project or the live Registry.
- Deploying Edge Functions, committing/pushing code, or deploying to Vercel.
- Printing credential values. All key material in this document is redacted or represented only by non-secret project refs.

---

## 8. Appendix A — full sanitized Registry row inventory

The following 109-row inventory is a sanitized snapshot of the live eight-column Registry view read during Phase 3B. Anon key values are redacted. It is supplied for identity verification only; it is not an instruction to modify any row.

| # | project_key | domain | project_url | anon_key | status | priority | region | health_status |
|---:|---|---|---|---|---|---:|---|---|
| 1 | ad-activity-1 | ad_activity | https://ojqywevkueltcxlbrntf.supabase.co | present (value redacted) | active | 1 | null | online |
| 2 | ad-advertisers-1 | ad_advertisers | https://ojqywevkueltcxlbrntf.supabase.co | present (value redacted) | active | 1 | null | online |
| 3 | ad-settings-1 | ad_settings | https://ojqywevkueltcxlbrntf.supabase.co | present (value redacted) | active | 1 | null | online |
| 4 | ad-topics-1 | ad_topics | https://ojqywevkueltcxlbrntf.supabase.co | present (value redacted) | active | 1 | null | online |
| 5 | advertisers-1 | advertisers | https://ojqywevkueltcxlbrntf.supabase.co | present (value redacted) | active | 1 | eu-west-3 | online |
| 6 | audience-lists-1 | audience_lists | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 7 | blocked-message-senders-1 | blocked_message_senders | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 8 | blocking-1 | blocking | https://kfvixrlseqifcgszgnxm.supabase.co | present (value redacted) | active | 1 | null | online |
| 9 | blocks-1 | blocks | https://kfvixrlseqifcgszgnxm.supabase.co | present (value redacted) | active | 1 | null | online |
| 10 | bug-reports-1 | bug_reports | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 11 | call-history-1 | call_history | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 12 | colleges-1 | colleges | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 13 | comment-reactions-1 | comment_reactions | https://zkhxahlmrtvurgohlloh.supabase.co | present (value redacted) | active | 1 | null | offline |
| 14 | comment-shares-1 | comment_shares | https://zkhxahlmrtvurgohlloh.supabase.co | present (value redacted) | active | 1 | null | online |
| 15 | comments-1 | comments | https://zkhxahlmrtvurgohlloh.supabase.co | present (value redacted) | active | 1 | null | online |
| 16 | companies-1 | companies | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 17 | content-preferences-1 | content_preferences | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 18 | conversation-clears-1 | conversation_clears | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 19 | conversation-participants-1 | conversation_participants | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 20 | conversation-reports-1 | conversation_reports | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 21 | conversation-settings-1 | conversation_settings | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 22 | convrsation-1 | conversations | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 23 | editor-projects-1 | editor_projects | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 24 | encryption-verifications-1 | encryption_verifications | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 25 | export-requests-1 | export_requests | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 26 | family-relationships-1 | family_relationships | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 27 | followers-1 | followers | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 28 | follows-1 | follows | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 29 | friends_1 | friends | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 30 | friendships-1 | friendships | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | offline |
| 31 | group-follows-1 | group_follows | https://ppyesrjlayditktmmmdq.supabase.co | present (value redacted) | active | 1 | null | online |
| 32 | group-members-1 | group_members | https://ppyesrjlayditktmmmdq.supabase.co | present (value redacted) | active | 1 | null | online |
| 33 | group-pins-1 | group_pins | https://ppyesrjlayditktmmmdq.supabase.co | present (value redacted) | active | 1 | null | online |
| 34 | group-posts-1 | group_posts | https://ppyesrjlayditktmmmdq.supabase.co | present (value redacted) | active | 1 | null | online |
| 35 | groups-1 | groups | https://ppyesrjlayditktmmmdq.supabase.co | present (value redacted) | active | 1 | null | online |
| 36 | hashtags-1-4 | hashtag_analytics | https://gikunqxmxpvpcterfezx.supabase.co | present (value redacted) | active | 1 | eu-central-1 | online |
| 37 | hashtags-1-2 | hashtag_follows | https://gikunqxmxpvpcterfezx.supabase.co | present (value redacted) | active | 1 | eu-central-1 | online |
| 38 | hashtags-1-3 | hashtag_links | https://gikunqxmxpvpcterfezx.supabase.co | present (value redacted) | active | 1 | eu-central-1 | online |
| 39 | hashtags-1 | hashtags | https://gikunqxmxpvpcterfezx.supabase.co | present (value redacted) | active | 1 | eu-central-1 | online |
| 40 | hidden-content-1 | hidden_content | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 41 | hidden-reels-1 | hidden_reels | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 42 | high-schools-1 | high_schools | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 43 | life-events-1 | life_events | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 44 | likes-1 | likes | https://qxvvjsamqzrwcsnoiwkl.supabase.co | present (value redacted) | active | 1 | null | online |
| 45 | lives-1 | lives | https://plpodouushpsuitqmlzy.supabase.co | present (value redacted) | active | 1 | null | online |
| 46 | locations-1 | locations | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 47 | mentions-1 | mentions | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 48 | message-poll-votes-1 | message_poll_votes | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 49 | message-polls-1 | message_polls | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 50 | message-reactions-1 | message_reactions | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 51 | message-reads-1 | message_reads | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 52 | message-reports-1 | message_reports | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 53 | message-requests-1 | message_requests | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 54 | messages-1 | messages | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 55 | music-1 | music | https://ogpgaelxuulfsdwgjmvj.supabase.co | present (value redacted) | active | 1 | eu-west-1 | offline |
| 56 | music-library-1 | music_library | https://ogpgaelxuulfsdwgjmvj.supabase.co | present (value redacted) | active | 1 | null | offline |
| 57 | muted-users-1 | muted_users | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | offline |
| 58 | notification-delivery_settings-1 | notification_delivery_settings | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 59 | notification-preferences-1 | notification_preferences | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 60 | notifications-1 | notifications | https://xzztngahelfdpgkqxenl.supabase.co | present (value redacted) | active | 1 | eu-west-1 | online |
| 61 | other-names-1 | other_names | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 62 | page_followers-1 | page_followers | https://lqczlmiyxvxtfwwaykvq.supabase.co | present (value redacted) | active | 1 | eu-central-1 | online |
| 63 | page_posts-1 | page_posts | https://lqczlmiyxvxtfwwaykvq.supabase.co | present (value redacted) | active | 1 | null | online |
| 64 | pages-1 | pages | https://lqczlmiyxvxtfwwaykvq.supabase.co | present (value redacted) | active | 1 | eu-central-1 | online |
| 65 | pinned-messages-1 | pinned_messages | https://jzjbvitxdumpnqdloteo.supabase.co | present (value redacted) | active | 1 | null | online |
| 66 | pokes-1 | pokes | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 67 | post-notifications-1 | post_notifications | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 68 | post-shares-1 | post_shares | https://qxvvjsamqzrwcsnoiwkl.supabase.co | present (value redacted) | active | 1 | null | online |
| 69 | post-tags-1 | post_tags | https://qxvvjsamqzrwcsnoiwkl.supabase.co | present (value redacted) | active | 1 | null | online |
| 70 | posts-1 | posts | https://qxvvjsamqzrwcsnoiwkl.supabase.co | present (value redacted) | active | 1 | null | online |
| 71 | privacy-settings-1 | privacy_settings | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 72 | profile-details-1 | profile_details | https://kswqecvwphalmsggtccm.supabase.co | present (value redacted) | active | 1 | null | online |
| 73 | profile-posts-1 | profile_posts | https://kswqecvwphalmsggtccm.supabase.co | present (value redacted) | active | 1 | null | online |
| 74 | profile-reports-1 | profile_reports | https://kswqecvwphalmsggtccm.supabase.co | present (value redacted) | active | 1 | null | online |
| 75 | profiles-1 | profiles | https://kswqecvwphalmsggtccm.supabase.co | present (value redacted) | active | 1 | null | online |
| 76 | reactions-1 | reactions | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 77 | reel-preference_signals-1 | reel_preference_signals | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 78 | reel-reports-1 | reel_reports | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 79 | reels-activity-1 | reels_activity | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 80 | reels-comments-1 | reels_comments | https://zkhxahlmrtvurgohlloh.supabase.co | present (value redacted) | active | 1 | null | online |
| 81 | reels-likes-1 | reels_likes | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 82 | reported-posts-1 | reported_posts | https://qxvvjsamqzrwcsnoiwkl.supabase.co | present (value redacted) | active | 1 | null | online |
| 83 | saved-ads-1 | saved_ads | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 84 | saved-posts-1 | saved_posts | https://qxvvjsamqzrwcsnoiwkl.supabase.co | present (value redacted) | active | 1 | null | online |
| 85 | search-history-1 | search_history | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 86 | shares-1 | shares | https://qxvvjsamqzrwcsnoiwkl.supabase.co | present (value redacted) | active | 1 | null | online |
| 87 | status-visibility-1 | status_visibility | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 88 | sticker-packs-1 | sticker_packs | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 89 | stickers-1 | stickers | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 90 | stories-1 | stories | https://jbwqgdzogbshrswxgtmr.supabase.co | present (value redacted) | active | 1 | null | online |
| 91 | story-highlight_items-1 | story_highlight_items | https://jbwqgdzogbshrswxgtmr.supabase.co | present (value redacted) | active | 1 | null | online |
| 92 | story-highlights-1 | story_highlights | https://jbwqgdzogbshrswxgtmr.supabase.co | present (value redacted) | active | 1 | null | online |
| 93 | story-mentions-1 | story_mentions | https://jbwqgdzogbshrswxgtmr.supabase.co | present (value redacted) | active | 1 | null | online |
| 94 | story-poll_votes-1 | story_poll_votes | https://jbwqgdzogbshrswxgtmr.supabase.co | present (value redacted) | active | 1 | null | online |
| 95 | story-polls-1 | story_polls | https://jbwqgdzogbshrswxgtmr.supabase.co | present (value redacted) | active | 1 | null | online |
| 96 | story-question_responses-1 | story_question_responses | https://jbwqgdzogbshrswxgtmr.supabase.co | present (value redacted) | active | 1 | null | online |
| 97 | story-questions-1 | story_questions | https://jbwqgdzogbshrswxgtmr.supabase.co | present (value redacted) | active | 1 | null | online |
| 98 | story-reactions-1 | story_reactions | https://jbwqgdzogbshrswxgtmr.supabase.co | present (value redacted) | active | 1 | null | online |
| 99 | story-views-1 | story_views | https://jbwqgdzogbshrswxgtmr.supabase.co | present (value redacted) | active | 1 | null | online |
| 100 | technical-feedback-1 | technical_feedback | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 101 | user-activity-1 | user_activity | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 102 | user-ad_interactions-1 | user_ad_interactions | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 103 | user-ad_partner_settings-1 | user_ad_partner_settings | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 104 | user-contacts-1 | user_contacts | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 105 | user-device_keys-1 | user_device_keys | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 106 | user-encryption_keys-1 | user_encryption_keys | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 107 | user-feedback-1 | user_feedback | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | offline |
| 108 | user-preferences-1 | user_preferences | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | null | online |
| 109 | users-1 | users | https://ojdhztcetykgvrcwlwen.supabase.co | present (value redacted) | active | 1 | eu-central-1 | online |

### A.1 Project grouping evidence

### gikunqxmxpvpcterfezx (4 domains)
- hashtag_analytics — hashtags-1-4 — health=online
- hashtag_follows — hashtags-1-2 — health=online
- hashtag_links — hashtags-1-3 — health=online
- hashtags — hashtags-1 — health=online

### jbwqgdzogbshrswxgtmr (10 domains)
- stories — stories-1 — health=online
- story_highlight_items — story-highlight_items-1 — health=online
- story_highlights — story-highlights-1 — health=online
- story_mentions — story-mentions-1 — health=online
- story_poll_votes — story-poll_votes-1 — health=online
- story_polls — story-polls-1 — health=online
- story_question_responses — story-question_responses-1 — health=online
- story_questions — story-questions-1 — health=online
- story_reactions — story-reactions-1 — health=online
- story_views — story-views-1 — health=online

### jzjbvitxdumpnqdloteo (14 domains)
- blocked_message_senders — blocked-message-senders-1 — health=online
- conversation_clears — conversation-clears-1 — health=online
- conversation_participants — conversation-participants-1 — health=online
- conversation_reports — conversation-reports-1 — health=online
- conversation_settings — conversation-settings-1 — health=online
- conversations — convrsation-1 — health=online
- message_poll_votes — message-poll-votes-1 — health=online
- message_polls — message-polls-1 — health=online
- message_reactions — message-reactions-1 — health=online
- message_reads — message-reads-1 — health=online
- message_reports — message-reports-1 — health=online
- message_requests — message-requests-1 — health=online
- messages — messages-1 — health=online
- pinned_messages — pinned-messages-1 — health=online

### kfvixrlseqifcgszgnxm (2 domains)
- blocking — blocking-1 — health=online
- blocks — blocks-1 — health=online

### kswqecvwphalmsggtccm (4 domains)
- profile_details — profile-details-1 — health=online
- profile_posts — profile-posts-1 — health=online
- profile_reports — profile-reports-1 — health=online
- profiles — profiles-1 — health=online

### lqczlmiyxvxtfwwaykvq (3 domains)
- page_followers — page_followers-1 — health=online
- page_posts — page_posts-1 — health=online
- pages — pages-1 — health=online

### ogpgaelxuulfsdwgjmvj (2 domains)
- music — music-1 — health=offline
- music_library — music-library-1 — health=offline

### ojdhztcetykgvrcwlwen (47 domains)
- audience_lists — audience-lists-1 — health=online
- bug_reports — bug-reports-1 — health=online
- call_history — call-history-1 — health=online
- colleges — colleges-1 — health=online
- companies — companies-1 — health=online
- content_preferences — content-preferences-1 — health=online
- editor_projects — editor-projects-1 — health=online
- encryption_verifications — encryption-verifications-1 — health=online
- export_requests — export-requests-1 — health=online
- family_relationships — family-relationships-1 — health=online
- followers — followers-1 — health=online
- follows — follows-1 — health=online
- friends — friends_1 — health=online
- friendships — friendships-1 — health=offline
- hidden_content — hidden-content-1 — health=online
- hidden_reels — hidden-reels-1 — health=online
- high_schools — high-schools-1 — health=online
- life_events — life-events-1 — health=online
- locations — locations-1 — health=online
- mentions — mentions-1 — health=online
- muted_users — muted-users-1 — health=offline
- notification_delivery_settings — notification-delivery_settings-1 — health=online
- notification_preferences — notification-preferences-1 — health=online
- other_names — other-names-1 — health=online
- pokes — pokes-1 — health=online
- post_notifications — post-notifications-1 — health=online
- privacy_settings — privacy-settings-1 — health=online
- reactions — reactions-1 — health=online
- reel_preference_signals — reel-preference_signals-1 — health=online
- reel_reports — reel-reports-1 — health=online
- reels_activity — reels-activity-1 — health=online
- reels_likes — reels-likes-1 — health=online
- saved_ads — saved-ads-1 — health=online
- search_history — search-history-1 — health=online
- status_visibility — status-visibility-1 — health=online
- sticker_packs — sticker-packs-1 — health=online
- stickers — stickers-1 — health=online
- technical_feedback — technical-feedback-1 — health=online
- user_activity — user-activity-1 — health=online
- user_ad_interactions — user-ad_interactions-1 — health=online
- user_ad_partner_settings — user-ad_partner_settings-1 — health=online
- user_contacts — user-contacts-1 — health=online
- user_device_keys — user-device_keys-1 — health=online
- user_encryption_keys — user-encryption_keys-1 — health=online
- user_feedback — user-feedback-1 — health=offline
- user_preferences — user-preferences-1 — health=online
- users — users-1 — health=online

### ojqywevkueltcxlbrntf (5 domains)
- ad_activity — ad-activity-1 — health=online
- ad_advertisers — ad-advertisers-1 — health=online
- ad_settings — ad-settings-1 — health=online
- ad_topics — ad-topics-1 — health=online
- advertisers — advertisers-1 — health=online

### plpodouushpsuitqmlzy (1 domains)
- lives — lives-1 — health=online

### ppyesrjlayditktmmmdq (5 domains)
- group_follows — group-follows-1 — health=online
- group_members — group-members-1 — health=online
- group_pins — group-pins-1 — health=online
- group_posts — group-posts-1 — health=online
- groups — groups-1 — health=online

### qxvvjsamqzrwcsnoiwkl (7 domains)
- likes — likes-1 — health=online
- post_shares — post-shares-1 — health=online
- post_tags — post-tags-1 — health=online
- posts — posts-1 — health=online
- reported_posts — reported-posts-1 — health=online
- saved_posts — saved-posts-1 — health=online
- shares — shares-1 — health=online

### xzztngahelfdpgkqxenl (1 domains)
- notifications — notifications-1 — health=online

### zkhxahlmrtvurgohlloh (4 domains)
- comment_reactions — comment-reactions-1 — health=offline
- comment_shares — comment-shares-1 — health=online
- comments — comments-1 — health=online
- reels_comments — reels-comments-1 — health=online

---

## 9. Confirmation

No remote Supabase data, Registry row, RLS policy, project configuration, Edge Function, Storage object, production setting, Git commit, push, or Vercel deployment was changed by this phase. The only remote actions were the read-only `GET` requests described in section 1.
