# TONE — Phase 3D Infrastructure Preflight (Phase 3E corrected local copy)

Status: **prepared only**. This document does not execute SQL and does not authorize the forward migration by itself.

Repository: `/workspaces/codespaces-blank/tone-your-social-voice`  
Governing tasks: `/workspaces/codespaces-blank/do.md` (Phase 3D, corrected locally under Phase 3E)  
Authoritative SQL source: `/workspaces/codespaces-blank/TONE_PHASE_2I_CORRECTED_SQL_PACKAGE.md`  
Verified SHA-256: `aacb599e96a1b966b5787b44d8df3b38da9403d658bb8dacaa90d793f9510afb`

The Phase 2I package was read only. It was not modified, regenerated, or executed. The SQL in this artifact is a corrected local preflight copy derived from Phase 2I Section 2; it is not byte-identical to the authoritative package. No Registry row, RLS policy, bucket, project setting, Edge Function, Git commit, push, or deployment was changed by this preparation.

---

## 1. Purpose and target

Run the exact SQL in section 3 manually in the Infrastructure Supabase SQL Editor before approving the Phase 2I forward migration. The target is the Infrastructure project only (`lwtzhnrvobiovdnzbthg` as the Registry host). Do not run this against application projects.

Use the normal SQL Editor session with the least privilege that can read catalog metadata. Do not use, request, print, or paste a service-role key, JWT secret, Management PAT, or any other privileged credential.

The Phase 3B read-only REST probe already observed the deployed public view as eight-column and found `responsibility` absent (HTTP 400 / `42703`). The SQL below is the authoritative catalog-level preflight; it must still be run manually and all results recorded.

---

## 2. Safety review of the corrected preflight SQL

Source location in the unchanged package: lines 685-1257, `SECTION 2 — COMPLETE PRE-MIGRATION PREFLIGHT SQL (READ-ONLY)`. The local copy below preserves all 23 checks and their intent; Phase 3E corrections are limited to type-safe column-name comparison, alias-independent normalized view-definition checks, and frontend-role ACL checks that allow legitimate `postgres`/`service_role` privileges.

| Review item | Finding |
|---|---|
| Read-only behavior | **Safe.** The only DDL/DML is against `pg_temp`: `DROP VIEW IF EXISTS pg_temp.tone_2i_preflight_expected_view`, creation of that temp view, and its final `DROP VIEW`. The main statement is a `WITH ... SELECT` over catalogs. `query_to_xml()` is used only to read row counts from the base table. No `public` table or view is inserted, updated, deleted, altered, or dropped. |
| Existing eight-column view | Enforced by checks 3-9 and 22. The live view must be a normal view with exactly `project_key, domain, project_url, anon_key, status, priority, region, health_status` in that order and with exact types; it must read exactly `public.infrastructure_projects`; its normalized definition must exactly match the alias-free active-only canonical definition; `security_barrier=true` reloptions must match; owner must be `postgres`. Column qualifiers/aliases are normalized, so no specific alias is required. |
| Ownership | Checks 1 and 9 require both base table and public view owners to be `postgres`. |
| Grants and ACLs | Checks 11-13 require no `anon`/`authenticated` privilege on the base table and no base-table column ACLs. For the view, frontend roles must have effective `SELECT=true` and all other checked privileges false, with direct non-grantable `SELECT` ACL entries for both roles. `PUBLIC`, frontend-role privilege escalation, and unapproved grantees/column ACLs are rejected; legitimate `postgres` and `service_role` privileges are allowed. Check 23 reports unrelated base-column ACLs as `REVIEW` so rollback preservation can be reviewed. |
| Comments | This preflight does not directly compare the view comment. The canonical temp view comparison proves the expected projection/filter. After the forward migration, Section 3 check 19 verifies the exact forward comment, and the rollback requires that exact comment. A pre-existing unexpected comment must be handled by a human before rollback if it matters. |
| Dependencies | Checks 14, 15, 20, and 21 require no conflicting constraint/index names, no dependent views/materialized views/rules/triggers on the public view, and no routines whose bodies textually reference `infrastructure_projects_public`. |
| RLS | The preflight does not modify RLS and does not enumerate every policy. The forward SQL appends columns and recreates only the view; it does not alter base-table policies. Section 3 and the rollback detect policies/triggers/dependencies that reference the five new metadata columns. Human review of RLS is still required before execution. |
| Constraints and FK safety | Checks 14, 16, 17, 18, and 19 require free target constraint names, `project_key` NOT NULL, a validated single-column UNIQUE/PRIMARY KEY, no NULL/duplicate keys, and a safe self-FK target before metadata columns exist. |
| Partial migration state | Check 10 requires all five metadata columns to be absent. Checks 14 and 15 require the proposed constraint names and legacy Phase 2C index names to be free. Any existing metadata column or name collision stops the migration. |
| Privileged-field exposure | Check 7 validates the exact eight catalog columns/types and compares the normalized view definition to the canonical eight-column definition, then rejects names matching `service_key|jwt_secret|api_secret|management_token|management_pat`. No secret value is selected or printed. |

### Required result

Every row must return `PASS`. A `FAIL` means **do not run** the forward migration. A `REVIEW` means a human must inspect and explicitly resolve the condition before execution; it is not an automatic approval.

Checks that can report `REVIEW` are:

- `19 destination_references_can_be_enforced`
- `20 dependent_objects_on_view`
- `21 routines_referencing_view`
- `23 unrelated_base_column_acl_inventory`

All other checks report `PASS` or `FAIL`.

### Human-intervention triggers

Stop and investigate any of the following:

- Any `FAIL` in any row.
- Any `REVIEW`, unless a named human owner documents why it is safe.
- A non-empty `unrelated_base_column_acl_inventory`; changing it during rollback would violate the preservation contract.
- Any metadata column already present, any partial migration artifact, or any conflicting constraint/index name.
- Any view source, normalized definition, reloptions, owner, frontend grant, or ACL difference from the canonical baseline. `postgres` and `service_role` privileges are not treated as frontend-role violations.
- Any dependent object or routine referencing the public view.
- Any `project_key` that is NULL, duplicated, not `text`, not NOT NULL, or not covered by a validated single-column UNIQUE/PRIMARY KEY.

Record the 23-row result and the named approval before moving to the runbook.

---

## 3. Corrected READ ONLY preflight SQL

The following block is the Phase 3E corrected local copy derived from `TONE_PHASE_2I_CORRECTED_SQL_PACKAGE.md` lines 685-1257. It is not byte-identical to that source because of the four corrections required by `/workspaces/codespaces-blank/do.md`. Run it manually in the Supabase SQL Editor. It is READ ONLY with respect to `public` objects.

Source heading: SECTION 2 — COMPLETE PRE-MIGRATION PREFLIGHT SQL (READ-ONLY)  
Preflight statement: 2. COMPLETE PRE-MIGRATION PREFLIGHT SQL (READ-ONLY; RUN BEFORE APPROVAL)

```sql
-- Purpose: human-executable evidence that the live state matches the expected
-- baseline. Every row returns PASS, FAIL, or REVIEW. Any FAIL means do not run
-- the forward migration; any REVIEW requires human explanation.
--
-- Phase 2I verification of preserved correction: meta_cols is a LEFT JOIN aggregate over the guaranteed
-- one-row oids CTE, so it returns exactly one row even when zero metadata
-- columns exist. A missing base table is reported as FAIL, not as no row.
-- View source detection is catalog-based (pg_depend -> pg_rewrite._RETURN),
-- not dependent on how pg_get_viewdef() happens to qualify the relation.
--
-- Phase 3E local correction: the canonical temp view is alias-free, view
-- definitions are normalized before comparison, and frontend ACL checks allow
-- legitimate postgres/service_role privileges while enforcing exact frontend
-- privileges.

-- Session-local canonical reference for the approved migration-008 view.
-- It remains available through the verification SELECT and is dropped
-- immediately afterward.
DO $$
BEGIN
  DROP VIEW IF EXISTS pg_temp.tone_2i_preflight_expected_view;
  EXECUTE format(
    'CREATE TEMP VIEW %s WITH (security_barrier = true) AS '
    'SELECT project_key, domain, project_url, anon_key, '
    'status, priority, region, health_status '
    'FROM public.infrastructure_projects '
    'WHERE status = ''active''::text',
    'pg_temp.tone_2i_preflight_expected_view');
END $$;

WITH
oids AS (
  SELECT to_regclass('public.infrastructure_projects') AS table_oid,
         to_regclass('public.infrastructure_projects_public') AS view_oid
),
base_meta AS (
  SELECT o.table_oid,
         pg_get_userbyid(c.relowner) AS owner_name,
         c.relkind
    FROM oids o
    LEFT JOIN pg_class c ON c.oid = o.table_oid
),
view_meta AS (
  SELECT o.view_oid,
         c.relkind,
         pg_get_userbyid(c.relowner) AS owner_name,
         c.reloptions,
         CASE WHEN c.relkind IN ('v','m') THEN pg_get_viewdef(o.view_oid, true) END AS def
    FROM oids o
    LEFT JOIN pg_class c ON c.oid = o.view_oid
),
expected_preflight_view AS (
  SELECT pg_get_viewdef('pg_temp.tone_2i_preflight_expected_view'::regclass, true) AS def,
         (SELECT reloptions
            FROM pg_class
           WHERE oid = 'pg_temp.tone_2i_preflight_expected_view'::regclass) AS reloptions
),
raw_defs AS (
  SELECT 'live'::text AS kind, o.view_oid, vm.def
    FROM oids o
    LEFT JOIN view_meta vm ON vm.view_oid = o.view_oid
  UNION ALL
  SELECT 'expected'::text AS kind, NULL::oid AS view_oid, ep.def
    FROM expected_preflight_view ep
),
normalized_defs AS (
  SELECT kind,
         view_oid,
         btrim(
           lower(
             regexp_replace(
               regexp_replace(
                 regexp_replace(
                   regexp_replace(
                     regexp_replace(
                       regexp_replace(x.def, '[[:space:]]+', ' ', 'g'),
                       ';[[:space:]]*$', ''),
                   '\ypublic[.]infrastructure_projects\y', 'infrastructure_projects', 'gi'),
                 'from[[:space:]]+infrastructure_projects[[:space:]]+(as[[:space:]]+)?(?!where\y|join\y|union\y|intersect\y|except\y|group\y|order\y|limit\y|offset\y|having\y|window\y)([a-z_][a-z0-9_$]*)\y', 'from infrastructure_projects', 'gi'),
                 '\y([a-z_][a-z0-9_$]*[.])*(project_key|domain|project_url|anon_key|status|priority|region|health_status)\y', '\2', 'gi'),
               '''active''::text', '''active''', 'gi')
           )
         ) AS def_norm
    FROM raw_defs x
),
view_def_normalized AS (
  SELECT view_oid, def_norm
    FROM normalized_defs
   WHERE kind = 'live'
),
expected_view_def_normalized AS (
  SELECT def_norm
    FROM normalized_defs
   WHERE kind = 'expected'
),
base_source_check AS (
  SELECT bool_and(
           EXISTS (
             SELECT 1
               FROM pg_attribute a
              WHERE a.attrelid = o.table_oid
                AND a.attnum > 0
                AND NOT a.attisdropped
                AND a.attname = e.colname
                AND format_type(a.atttypid, a.atttypmod) = e.expected_type
           )
         ) AS ok
    FROM oids o
    CROSS JOIN (VALUES
       ('project_key','text'), ('domain','text'), ('project_url','text'),
       ('anon_key','text'), ('status','text'), ('priority','integer'),
       ('region','text'), ('health_status','text')
     ) AS e(colname, expected_type)
),
view_cols AS (
  SELECT o.view_oid,
         (SELECT array_agg(a.attname::text ORDER BY a.attnum)
            FROM pg_attribute a
           WHERE a.attrelid = o.view_oid
             AND a.attnum > 0
             AND NOT a.attisdropped) AS names,
         (SELECT array_agg(format_type(a.atttypid, a.atttypmod) ORDER BY a.attnum)
            FROM pg_attribute a
           WHERE a.attrelid = o.view_oid
             AND a.attnum > 0
             AND NOT a.attisdropped) AS types
    FROM oids o
),
meta_cols AS (
  SELECT o.table_oid,
         count(a.attnum)::int AS n
    FROM oids o
    LEFT JOIN pg_attribute a
      ON a.attrelid = o.table_oid
     AND a.attnum > 0
     AND NOT a.attisdropped
     AND a.attname = ANY(ARRAY[
           'responsibility','operation_types','read_destination',
           'write_destination','partition_key'
         ]::text[])
   GROUP BY o.table_oid
),
view_sources AS (
  SELECT o.view_oid,
         array_agg(s.refobjid ORDER BY s.refobjid)
           FILTER (WHERE s.refobjid IS NOT NULL) AS source_oids,
         string_agg(format('%I.%I', n.nspname, c.relname), ', ' ORDER BY n.nspname, c.relname)
           FILTER (WHERE s.refobjid IS NOT NULL) AS source_names
    FROM oids o
    LEFT JOIN LATERAL (
      SELECT DISTINCT d.refobjid
        FROM pg_depend d
        JOIN pg_rewrite r
          ON r.oid = d.objid
         AND r.ev_class = o.view_oid
         AND r.rulename = '_RETURN'
       WHERE d.classid = 'pg_rewrite'::regclass
         AND d.refclassid = 'pg_class'::regclass
         AND d.deptype = 'n'
         AND d.refobjid <> o.view_oid
    ) s ON true
    LEFT JOIN pg_class c ON c.oid = s.refobjid
    LEFT JOIN pg_namespace n ON n.oid = c.relnamespace
   GROUP BY o.view_oid
),
key_stats_raw AS (
  SELECT o.table_oid,
         CASE
           WHEN o.table_oid IS NULL
             OR NOT EXISTS (
                  SELECT 1
                    FROM pg_attribute a
                   WHERE a.attrelid = o.table_oid
                     AND a.attnum > 0
                     AND NOT a.attisdropped
                     AND a.attname = 'project_key'
                    AND format_type(a.atttypid, a.atttypmod) = 'text'
                ) THEN NULL::xml
           ELSE query_to_xml(
                  format(
                    'SELECT count(*)::bigint AS total_rows, count(project_key)::bigint AS non_null_keys, count(DISTINCT project_key)::bigint AS distinct_keys FROM %s',
                    o.table_oid::regclass::text
                  ),
                  false, true, ''
                )
         END AS x
    FROM oids o
),
key_stats AS (
  SELECT table_oid,
         (xpath('//total_rows/text()', x))[1]::text::bigint AS total_rows,
         (xpath('//non_null_keys/text()', x))[1]::text::bigint AS non_null_keys,
         (xpath('//distinct_keys/text()', x))[1]::text::bigint AS distinct_keys
    FROM key_stats_raw
),
key_not_null AS (
  SELECT COALESCE(
           (SELECT bool_or(a.attnotnull)
              FROM pg_attribute a
             WHERE a.attrelid = o.table_oid
               AND a.attname = 'project_key'),
           false
         ) AS ok
    FROM oids o
),
key_unique AS (
  SELECT EXISTS (
    SELECT 1
      FROM oids o
      JOIN pg_attribute a
        ON a.attrelid = o.table_oid
       AND a.attname = 'project_key'
      JOIN pg_constraint c
        ON c.conrelid = o.table_oid
       AND c.contype IN ('u','p')
       AND c.convalidated
       AND c.conkey = ARRAY[a.attnum]::smallint[]
  ) AS ok
),
privs AS (
  SELECT r.role,
         p.priv,
         has_table_privilege(r.role::regrole::oid, o.table_oid, p.priv) AS base_priv,
         has_table_privilege(r.role::regrole::oid, o.view_oid, p.priv) AS view_priv
    FROM oids o
    CROSS JOIN unnest(ARRAY['anon','authenticated']) AS r(role)
    CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS p(priv)
),
view_grants AS (
  SELECT o.view_oid,
         COALESCE(
           (
             SELECT bool_or(
                      CASE
                        WHEN x.grantee = 0 THEN true
                        WHEN x.grantee::regrole::text IN ('anon','authenticated')
                          THEN (x.privilege_type <> 'SELECT' OR x.is_grantable)
                        WHEN x.grantee::regrole::text IN ('postgres','service_role')
                          THEN false
                        ELSE true
                      END
                    )
               FROM aclexplode((SELECT relacl FROM pg_class WHERE oid = o.view_oid)) x
           ),
           false
         ) AS bad,
         COALESCE(
           (
             SELECT bool_and(
                      EXISTS (
                        SELECT 1
                          FROM aclexplode((SELECT relacl FROM pg_class WHERE oid = o.view_oid)) x
                         WHERE x.grantee = r.role::regrole::oid
                           AND x.privilege_type = 'SELECT'
                           AND NOT x.is_grantable
                      )
                      AND NOT EXISTS (
                        SELECT 1
                          FROM aclexplode((SELECT relacl FROM pg_class WHERE oid = o.view_oid)) x
                         WHERE x.grantee = r.role::regrole::oid
                           AND (x.privilege_type <> 'SELECT' OR x.is_grantable)
                      )
                    )
               FROM unnest(ARRAY['anon','authenticated']) AS r(role)
           ),
           false
         ) AS frontend_ok
    FROM oids o
),
column_privs AS (
  SELECT o.table_oid,
         (
           SELECT string_agg(DISTINCT x.grantee::text || ':' || x.privilege_type, ', ')
             FROM pg_attribute a
             CROSS JOIN LATERAL aclexplode(a.attacl) x
            WHERE a.attrelid = o.table_oid
              AND a.attnum > 0
              AND NOT a.attisdropped
              AND CASE
                    WHEN x.grantee = 0 THEN true
                    WHEN x.grantee::regrole::text IN ('anon','authenticated') THEN true
                    ELSE pg_has_role('anon'::regrole::oid, x.grantee, 'MEMBER')
                         OR pg_has_role('authenticated'::regrole::oid, x.grantee, 'MEMBER')
                  END
         ) AS items
    FROM oids o
),
view_column_privs AS (
  SELECT o.view_oid,
         (
           SELECT string_agg(
                    DISTINCT format('%I:%s:%s%s',
                                    a.attname,
                                    CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE x.grantee::regrole::text END,
                                    x.privilege_type,
                                    CASE WHEN x.is_grantable THEN ':GRANT_OPTION' ELSE '' END),
                    ', ')
             FROM pg_attribute a
             CROSS JOIN LATERAL aclexplode(a.attacl) x
            WHERE a.attrelid = o.view_oid
              AND a.attnum > 0
              AND NOT a.attisdropped
              AND CASE
                    WHEN x.grantee = 0 THEN true
                    WHEN x.grantee::regrole::text IN ('anon','authenticated') THEN true
                    WHEN x.grantee::regrole::text IN ('postgres','service_role') THEN false
                    ELSE true
                  END
         ) AS items
    FROM oids o
),
project_key_type AS (
  SELECT o.table_oid,
         EXISTS (
           SELECT 1
             FROM pg_attribute a
            WHERE a.attrelid = o.table_oid
              AND a.attnum > 0
              AND NOT a.attisdropped
              AND a.attname = 'project_key'
              AND format_type(a.atttypid, a.atttypmod) = 'text'
         ) AS ok
    FROM oids o
),
base_column_acl_inventory AS (
  SELECT o.table_oid,
         (
           SELECT COALESCE(
                    jsonb_agg(
                      jsonb_build_object(
                        'column', a.attname,
                        'grantee', CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE x.grantee::regrole::text END,
                        'grantor', CASE WHEN x.grantor = 0 THEN 'PUBLIC' ELSE x.grantor::regrole::text END,
                        'privilege', x.privilege_type,
                        'grant_option', x.is_grantable
                      )
                      ORDER BY a.attname, x.grantee, x.grantor, x.privilege_type, x.is_grantable
                    ),
                    '[]'::jsonb)
             FROM pg_attribute a
             CROSS JOIN LATERAL aclexplode(a.attacl) x
            WHERE a.attrelid = o.table_oid
              AND a.attnum > 0
              AND NOT a.attisdropped
              AND a.attname <> ALL(ARRAY[
                    'responsibility','operation_types','read_destination',
                    'write_destination','partition_key'
                  ]::text[])
         ) AS items
    FROM oids o
),
conflicts AS (
  SELECT
    (SELECT string_agg(conname, ', ')
       FROM pg_constraint
      WHERE connamespace = 'public'::regnamespace
        AND conname = ANY(ARRAY[
              'infrastructure_projects_operation_types_check',
              'infrastructure_projects_read_destination_fkey',
              'infrastructure_projects_write_destination_fkey'
            ]::text[])) AS constraint_conflicts,
    (SELECT string_agg(relname, ', ')
       FROM pg_class
      WHERE relnamespace = 'public'::regnamespace
        AND relkind IN ('i','I')
        AND relname = ANY(ARRAY[
              'infrastructure_projects_domain_status_priority_idx',
              'infrastructure_projects_domain_responsibility_idx',
              'infrastructure_projects_domain_partition_idx'
            ]::text[])) AS index_conflicts
),
view_dependents AS (
  SELECT o.view_oid,
         (
           SELECT string_agg(format('%I.%I (%s)', n.nspname, c.relname, c.relkind), ', ')
             FROM (
               SELECT DISTINCT r.ev_class AS relid
                 FROM pg_depend d
                 JOIN pg_rewrite r
                   ON r.oid = d.objid
                  AND d.classid = 'pg_rewrite'::regclass
                WHERE d.refobjid = o.view_oid
                  AND d.refclassid = 'pg_class'::regclass
                  AND r.ev_class <> o.view_oid
             ) x
             JOIN pg_class c ON c.oid = x.relid
             JOIN pg_namespace n ON n.oid = c.relnamespace
         ) AS deps
    FROM oids o
),
view_extra AS (
  SELECT o.view_oid,
         EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid = o.view_oid AND NOT t.tgisinternal) AS has_trigger,
         EXISTS (SELECT 1 FROM pg_rewrite r WHERE r.ev_class = o.view_oid AND r.rulename <> '_RETURN') AS has_extra_rule
    FROM oids o
),
routine_refs AS (
  SELECT string_agg(format('%I.%I', n.nspname, p.proname), ', ') AS refs
    FROM (
      SELECT oid, proname, pronamespace
        FROM pg_proc
       WHERE prokind IN ('f', 'p')
    OFFSET 0
    ) p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE pg_get_functiondef(p.oid) ILIKE '%infrastructure_projects_public%'
)
SELECT check_order, check_name, status, detail
FROM (
  SELECT 1 AS check_order, 'base_table_owner' AS check_name,
         CASE WHEN bm.owner_name = 'postgres' THEN 'PASS' ELSE 'FAIL' END AS status,
         'owner=' || COALESCE(bm.owner_name, '<missing>') AS detail
    FROM oids o CROSS JOIN base_meta bm

  UNION ALL
  SELECT 2, 'base_table_source_columns',
         CASE WHEN o.table_oid IS NOT NULL AND bsc.ok IS TRUE THEN 'PASS' ELSE 'FAIL' END,
         'expected project_key/domain/project_url/anon_key/status/priority/region/health_status with exact types'
    FROM oids o CROSS JOIN base_source_check bsc

  UNION ALL
  SELECT 3, 'view_exists_as_view',
         CASE WHEN vm.relkind = 'v' THEN 'PASS' ELSE 'FAIL' END,
         'relkind=' || COALESCE(vm.relkind::text, '<missing>')
    FROM view_meta vm

  UNION ALL
  SELECT 4, 'view_exact_8_column_shape',
         CASE
           WHEN vc.names IS DISTINCT FROM ARRAY[
                  'project_key','domain','project_url','anon_key',
                  'status','priority','region','health_status'
                ]::text[]
             OR vc.types IS DISTINCT FROM ARRAY[
                  'text','text','text','text','text','integer','text','text'
                ]::text[]
           THEN 'FAIL' ELSE 'PASS'
         END,
         'names=' || COALESCE(vc.names::text, '<missing>') || ' types=' || COALESCE(vc.types::text, '<missing>')
    FROM view_cols vc

  UNION ALL
  SELECT 5, 'view_reads_base_table_catalog',
         CASE
           WHEN o.table_oid IS NOT NULL
            AND vm.relkind = 'v'
            AND (SELECT relkind FROM pg_class WHERE oid = o.table_oid) IN ('r','p')
            AND vs.source_oids IS NOT DISTINCT FROM ARRAY[o.table_oid]::oid[]
           THEN 'PASS' ELSE 'FAIL'
         END,
         'source_oids=' || COALESCE(vs.source_oids::text, '<none>') ||
         ' source_names=' || COALESCE(vs.source_names, '<none>')
    FROM oids o
    CROSS JOIN view_meta vm
    CROSS JOIN view_sources vs

  UNION ALL
  SELECT 6, 'view_active_only_filter',
         CASE
           WHEN vm.def IS NULL OR vn.def_norm IS NULL OR evn.def_norm IS NULL THEN 'FAIL'
           WHEN vn.def_norm = evn.def_norm
            AND vn.def_norm = 'select project_key, domain, project_url, anon_key, status, priority, region, health_status from infrastructure_projects where status = ''active'''
            AND vn.def_norm !~* '\y(union|intersect|except|join|with|values|case|distinct|having|window)\y'
            AND vn.def_norm !~* '\y(group|order)[[:space:]]+by\y'
            AND vn.def_norm !~* '\y(limit|offset)\y'
            THEN 'PASS' ELSE 'FAIL'
         END,
         'def=' || COALESCE(left(vm.def, 500), '<missing>') ||
         ' normalized=' || COALESCE(vn.def_norm, '<missing>') ||
         ' canonical=' || COALESCE(evn.def_norm, '<missing>')
    FROM view_meta vm
    CROSS JOIN view_def_normalized vn
    CROSS JOIN expected_view_def_normalized evn

  UNION ALL
  SELECT 7, 'view_has_no_privileged_columns',
         CASE
           WHEN vm.def IS NULL OR vn.def_norm IS NULL OR evn.def_norm IS NULL THEN 'FAIL'
           WHEN vc.names IS DISTINCT FROM ARRAY[
                   'project_key','domain','project_url','anon_key',
                   'status','priority','region','health_status'
                 ]::text[]
              OR vc.types IS DISTINCT FROM ARRAY[
                   'text','text','text','text','text','integer','text','text'
                 ]::text[]
             THEN 'FAIL'
           WHEN vn.def_norm IS DISTINCT FROM evn.def_norm THEN 'FAIL'
           WHEN vm.def ~* 'service_key|jwt_secret|api_secret|management_token|management_pat'
             OR vn.def_norm ~* 'service_key|jwt_secret|api_secret|management_token|management_pat'
             THEN 'FAIL'
           ELSE 'PASS'
         END,
         'exact catalog columns/types, normalized canonical definition, and privileged-name checks must all pass'
    FROM view_meta vm
    CROSS JOIN view_cols vc
    CROSS JOIN view_def_normalized vn
    CROSS JOIN expected_view_def_normalized evn

  UNION ALL
  SELECT 8, 'view_reloptions_match_canonical',
         CASE
           WHEN vm.reloptions IS NULL THEN 'FAIL'
           WHEN vm.reloptions IS NOT DISTINCT FROM (SELECT reloptions FROM expected_preflight_view)
            AND vm.reloptions @> ARRAY['security_barrier=true']::text[]
            AND NOT COALESCE(vm.reloptions @> ARRAY['security_invoker=true']::text[], false)
           THEN 'PASS' ELSE 'FAIL'
         END,
         'reloptions=' || COALESCE(vm.reloptions::text, '<null>') ||
         ' canonical=' || COALESCE((SELECT reloptions::text FROM expected_preflight_view), '<null>')
    FROM view_meta vm

  UNION ALL
  SELECT 9, 'view_owner',
         CASE WHEN vm.owner_name = 'postgres' THEN 'PASS' ELSE 'FAIL' END,
         'owner=' || COALESCE(vm.owner_name, '<missing>')
    FROM view_meta vm

  UNION ALL
  SELECT 10, 'metadata_columns_absent',
         CASE
           WHEN o.table_oid IS NULL THEN 'FAIL'
           WHEN mc.n = 0 THEN 'PASS'
           ELSE 'FAIL'
         END,
         'existing metadata columns=' ||
         CASE WHEN o.table_oid IS NULL THEN '<table missing>' ELSE mc.n::text END
    FROM oids o CROSS JOIN meta_cols mc

  UNION ALL
  SELECT 11, 'base_has_no_anon_authenticated_privileges',
         CASE
           WHEN o.table_oid IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM privs p WHERE p.base_priv)
           THEN 'PASS' ELSE 'FAIL'
         END,
         'all table privileges must be false for anon/authenticated'
    FROM oids o

  UNION ALL
  SELECT 12, 'base_has_no_column_privileges',
         CASE WHEN o.table_oid IS NOT NULL AND cp.items IS NULL THEN 'PASS' ELSE 'FAIL' END,
         'column privileges (PUBLIC/direct/inherited)=' || COALESCE(cp.items, 'none')
    FROM oids o CROSS JOIN column_privs cp

  UNION ALL
  SELECT 13, 'view_is_select_only_for_frontend_roles',
         CASE
           WHEN vm.relkind = 'v'
            AND COALESCE((SELECT bool_or(p.view_priv <> (p.priv = 'SELECT'))
                            FROM privs p), true) = false
            AND COALESCE(vg.frontend_ok, false)
            AND vg.bad = false
            AND vcp.items IS NULL
           THEN 'PASS' ELSE 'FAIL'
         END,
         'SELECT true and non-grantable for both frontend roles; INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER false; no PUBLIC or unapproved grant; postgres/service_role allowed; no unapproved column ACL'
    FROM oids o
    CROSS JOIN view_meta vm
    CROSS JOIN view_grants vg
    CROSS JOIN view_column_privs vcp

  UNION ALL
  SELECT 14, 'constraint_names_free',
         CASE WHEN c.constraint_conflicts IS NULL THEN 'PASS' ELSE 'FAIL' END,
         'conflicts=' || COALESCE(c.constraint_conflicts, 'none')
    FROM conflicts c

  UNION ALL
  SELECT 15, 'legacy_index_names_free',
         CASE WHEN c.index_conflicts IS NULL THEN 'PASS' ELSE 'FAIL' END,
         'conflicts=' || COALESCE(c.index_conflicts, 'none')
    FROM conflicts c

  UNION ALL
  SELECT 16, 'project_key_not_null',
         CASE WHEN o.table_oid IS NOT NULL AND kn.ok THEN 'PASS' ELSE 'FAIL' END,
         'attnotnull must be true'
    FROM oids o CROSS JOIN key_not_null kn

  UNION ALL
  SELECT 17, 'project_key_unique_constraint',
         CASE WHEN o.table_oid IS NOT NULL AND ku.ok THEN 'PASS' ELSE 'FAIL' END,
         'validated single-column UNIQUE/PRIMARY KEY required for FK target'
    FROM oids o CROSS JOIN key_unique ku

  UNION ALL
  SELECT 18, 'project_key_unique_and_populated_values',
         CASE
           WHEN o.table_oid IS NOT NULL
            AND ks.total_rows IS NOT NULL
            AND ks.non_null_keys = ks.total_rows
            AND ks.distinct_keys = ks.non_null_keys
           THEN 'PASS' ELSE 'FAIL'
         END,
         'rows=' || COALESCE(ks.total_rows::text, '?') ||
         ' non_null=' || COALESCE(ks.non_null_keys::text, '?') ||
         ' distinct=' || COALESCE(ks.distinct_keys::text, '?')
    FROM oids o CROSS JOIN key_stats ks

  UNION ALL
  SELECT 19, 'destination_references_can_be_enforced',
         CASE
           WHEN o.table_oid IS NULL THEN 'FAIL'
           WHEN mc.n = 0
            AND kn.ok
            AND ku.ok
            AND ks.total_rows IS NOT NULL
            AND ks.non_null_keys = ks.total_rows
            AND ks.distinct_keys = ks.non_null_keys
           THEN 'PASS' ELSE 'REVIEW'
         END,
         'metadata absent and project_key is a safe FK target'
    FROM oids o
    CROSS JOIN meta_cols mc
    CROSS JOIN key_not_null kn
    CROSS JOIN key_unique ku
    CROSS JOIN key_stats ks

  UNION ALL
  SELECT 20, 'dependent_objects_on_view',
         CASE
           WHEN o.view_oid IS NOT NULL
            AND vd.deps IS NULL
            AND ve.has_trigger IS NOT TRUE
            AND ve.has_extra_rule IS NOT TRUE
           THEN 'PASS' ELSE 'REVIEW'
         END,
         'dependents=' || COALESCE(vd.deps, 'none') ||
         ' trigger=' || ve.has_trigger || ' extra_rule=' || ve.has_extra_rule
    FROM oids o
    CROSS JOIN view_dependents vd
    CROSS JOIN view_extra ve

  UNION ALL
  SELECT 21, 'routines_referencing_view',
         CASE WHEN o.view_oid IS NOT NULL AND rr.refs IS NULL THEN 'PASS' ELSE 'REVIEW' END,
         'routines=' || COALESCE(rr.refs, 'none')
    FROM oids o CROSS JOIN routine_refs rr

  UNION ALL
  SELECT 22, 'project_key_expected_text_type',
         CASE WHEN o.table_oid IS NOT NULL AND pkt.ok THEN 'PASS' ELSE 'FAIL' END,
         'project_key must be live and exactly text; dynamic statistics are skipped otherwise'
    FROM oids o CROSS JOIN project_key_type pkt

  UNION ALL
  SELECT 23, 'unrelated_base_column_acl_inventory',
         CASE WHEN bai.items IS NULL OR bai.items = '[]'::jsonb THEN 'PASS' ELSE 'REVIEW' END,
         'unrelated base-table column ACLs (JSON structural inventory; not dropped by rollback)=' || COALESCE(bai.items::text, 'none')
    FROM oids o CROSS JOIN base_column_acl_inventory bai
) AS checks
ORDER BY check_order;

DROP VIEW pg_temp.tone_2i_preflight_expected_view;
```
---

## 4. Result recording template

| Field | Value |
|---|---|
| Executed by | ____________________ |
| Timestamp (UTC) | ____________________ |
| Infrastructure project ref | `lwtzhnrvobiovdnzbthg` |
| Package SHA-256 verified | `aacb599e96a1b966b5787b44d8df3b38da9403d658bb8dacaa90d793f9510afb` |
| All 23 checks `PASS` | yes / no |
| Any `REVIEW` resolved with named approval | n/a / ____________________ |
| Forward migration approved by | ____________________ |

If any field is incomplete or any result is not `PASS`, stop. Do not proceed to `TONE_PHASE_3D_REGISTRY_ACTIVATION_RUNBOOK.md`.

No SQL has been executed by this preparation artifact.
