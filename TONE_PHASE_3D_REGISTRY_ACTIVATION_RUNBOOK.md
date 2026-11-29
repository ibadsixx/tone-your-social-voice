# TONE — Phase 3D Registry Activation Runbook

Status: **prepared only**. No SQL in this runbook has been executed. No Registry row, RLS policy, Supabase setting, bucket, Edge Function, Git commit, push, or deployment was changed by this preparation.

Repository: `/workspaces/codespaces-blank/tone-your-social-voice`  
Governing task: `/workspaces/codespaces-blank/do.md` (Phase 3D)  
Authoritative SQL source: `/workspaces/codespaces-blank/TONE_PHASE_2I_CORRECTED_SQL_PACKAGE.md`  
Verified package SHA-256: `aacb599e96a1b966b5787b44d8df3b38da9403d658bb8dacaa90d793f9510afb`

The Phase 2I package is unchanged. This runbook does not replace or regenerate it. The four metadata values are the exact confirmed proposals from `TONE_PHASE_3B_REGISTRY_UPDATE_PLAN.md` §5.1/§5.5. No other project or domain receives metadata.

---

## 1. Execution roles and strict boundaries

- Target: the Infrastructure Supabase project only.
- Use the normal SQL Editor session with the least privilege that can perform the reviewed operation. Do not use, request, print, or paste a service-role key, JWT secret, Management PAT, or any other privileged credential.
- Do not run these statements against application projects.
- Do not change RLS, grants, ownership, comments, buckets, policies, or project configuration outside the exact SQL supplied here.
- Do not deploy Edge Functions, commit, push, or deploy to Vercel.
- Do not claim live success from local tests or mocks.

---

## 2. Exact execution order

| Step | Phase | SQL source | Gate before continuing | Expected result |
|---:|---|---|---|---|
| 1 | Read-only preflight | `TONE_PHASE_3D_INFRASTRUCTURE_PREFLIGHT.md` §3; Phase 2I lines 685-1257 | All 23 checks `PASS`; all `REVIEW` items resolved by a named human | Baseline proven to be the expected eight-column view with no metadata columns |
| 2 | Forward migration | Phase 2I Section 1, lines 26-683, copied verbatim below | Step 1 passed and manually approved | Commit succeeds; 13-column public view with five appended metadata columns; no metadata values assigned |
| 3 | Post-migration verification | Phase 2I Section 3, lines 1259-1992, copied verbatim below | Step 2 committed | All 25 checks `PASS`; check 16 confirms metadata values remain unpopulated |
| 4 | Four metadata updates | Phase 3B plan §5.5 values, adapted below with uniqueness/count guards | Step 3 passed with no metadata values | Exactly four rows updated; transaction commits |
| 5 | Post-update verification | Included inside Step 4 SQL and repeated in §7 below | Step 4 committed | Exactly the four approved rows contain the exact Phase 3B values; no other row has metadata |
| 6 | Rollback (conditional) | Phase 2I Section 4, lines 1994-3002, copied verbatim below | Only on explicit approval; all metadata values must first be exported and returned to defaults | Eight-column view restored; metadata columns and forward constraints removed |

Critical ordering rule: Section 3 post-migration verification must run **before** the four metadata updates because its `no_metadata_values_populated` check intentionally fails once metadata is assigned.

---

## 3. Step 1 — Read-only preflight

Do not paste any migration SQL until `TONE_PHASE_3D_INFRASTRUCTURE_PREFLIGHT.md` records 23/23 `PASS`. Any `FAIL` stops the activation. Any `REVIEW` requires a written human resolution and named approval. The preflight SQL is READ ONLY with respect to `public` objects; it creates and drops only its own `pg_temp` reference view.

Forward migration SQL location in this runbook: lines 72-729.  
Post-migration verification SQL location in this runbook: lines 767-1504.  
Four-update SQL location in this runbook: lines 1530-1727.  
Rollback SQL location in this runbook: lines 1789-2797.  
Read-only preflight SQL location: `TONE_PHASE_3D_INFRASTRUCTURE_PREFLIGHT.md` lines 77-732 (Phase 3E corrected local copy).

---

## 4. Step 2 — Forward migration (unchanged Phase 2I Section 1)

The following block is copied verbatim from the authoritative package. It is a single transaction with in-transaction preflight and post-DDL assertions. Do not edit it. Do not run it unless Step 1 passed.

Expected successful result:

- No `RAISE EXCEPTION`; `COMMIT` completes.
- Five columns are appended: `responsibility`, `operation_types`, `read_destination`, `write_destination`, `partition_key`.
- The `operation_types` CHECK and two self-referencing destination FKs are added with `RESTRICT` delete behavior.
- `infrastructure_projects_public` becomes the original eight columns in the same order/types plus the five metadata columns, retaining `status = 'active'`.
- View owner is `postgres`; `security_barrier=true` is preserved and `security_invoker=true` is rejected.
- Base table remains inaccessible to frontend roles; public view remains non-grantable `SELECT` only for `anon`/`authenticated`.
- No metadata values are populated and no indexes are added.

Stop conditions:

- Any preflight `FAIL` in the SQL's own initial `DO` block.
- Any post-DDL `FAIL` assertion, lock timeout, statement timeout, or partial state.
- Any unexpected owner, ACL, reloption, source relation, dependent object, routine reference, constraint/index name collision, or populated metadata value.

```sql
================================================================================
TONE — PHASE 2I CORRECTED SQL PACKAGE (STATIC AUDIT COPY)
PRINT ONLY — NOT EXECUTED
Source package: /workspaces/codespaces-blank/TONE_PHASE_2H_CORRECTED_SQL_PACKAGE.md
Status: static corrections applied in this Phase 2I copy; no SQL executed.
================================================================================

================================================================================
SECTION 1 — COMPLETE FORWARD MIGRATION SQL
================================================================================
-- ===========================================================================
-- PHASE 2I CORRECTED FORWARD MIGRATION SQL — PRINT ONLY, NOT EXECUTED
-- Target: Infrastructure Supabase project only.
-- Behavior: strictly fails closed on any partial/unexpected state.
-- ===========================================================================

BEGIN;
  SET LOCAL lock_timeout = '5s';
  SET LOCAL statement_timeout = '120s';

  -- -------------------------------------------------------------------------
  -- A. Forward preflight: expected baseline view, table shape, owner, ACLs,
  --    catalog-verified source relation, dependencies, project_key safety,
  --    and no partial state.
  -- -------------------------------------------------------------------------
  DO $$
  DECLARE
    v_table        oid := to_regclass('public.infrastructure_projects');
    v_view         oid := to_regclass('public.infrastructure_projects_public');
    v_cols         text[];
    v_types        text[];
    v_def          text;
    v_bad          text;
    v_dependents   text;
    v_sources      oid[];
    v_source_names text;
    v_routines     text;
  BEGIN
    IF v_table IS NULL THEN
      RAISE EXCEPTION 'Preflight FAIL: public.infrastructure_projects does not exist';
    END IF;

    IF v_view IS NULL THEN
      RAISE EXCEPTION 'Preflight FAIL: public.infrastructure_projects_public does not exist';
    END IF;

    IF (SELECT relkind FROM pg_class WHERE oid = v_table) NOT IN ('r', 'p') THEN
      RAISE EXCEPTION 'Preflight FAIL: public.infrastructure_projects is not a regular/partitioned table';
    END IF;

    -- Base table owner and the eight source columns used by the public view.
    IF pg_get_userbyid((SELECT relowner FROM pg_class WHERE oid = v_table)) <> 'postgres' THEN
      RAISE EXCEPTION 'Preflight FAIL: public.infrastructure_projects owner is not postgres';
    END IF;

    SELECT string_agg(e.colname || ':' || e.expected_type, ', ' ORDER BY e.colname)
      INTO v_bad
      FROM (VALUES
              ('project_key',  'text'),
              ('domain',       'text'),
              ('project_url',  'text'),
              ('anon_key',     'text'),
              ('status',       'text'),
              ('priority',     'integer'),
              ('region',       'text'),
              ('health_status','text')
           ) AS e(colname, expected_type)
     WHERE NOT EXISTS (
             SELECT 1
               FROM pg_attribute a
              WHERE a.attrelid = v_table
                AND a.attnum > 0
                AND NOT a.attisdropped
                AND a.attname = e.colname
                AND format_type(a.atttypid, a.atttypmod) = e.expected_type
           );

    IF v_bad IS NOT NULL THEN
      RAISE EXCEPTION 'Preflight FAIL: base table source columns/types mismatch: %', v_bad;
    END IF;

    -- Exact original view shape: eight columns, exact names, order, and types.
    SELECT array_agg(a.attname ORDER BY a.attnum),
           array_agg(format_type(a.atttypid, a.atttypmod) ORDER BY a.attnum)
      INTO v_cols, v_types
      FROM pg_attribute a
     WHERE a.attrelid = v_view
       AND a.attnum > 0
       AND NOT a.attisdropped;

    IF v_cols IS DISTINCT FROM ARRAY[
         'project_key','domain','project_url','anon_key',
         'status','priority','region','health_status'
       ]::text[]
       OR
       v_types IS DISTINCT FROM ARRAY[
         'text','text','text','text','text','integer','text','text'
       ]::text[] THEN
      RAISE EXCEPTION 'Preflight FAIL: public view is not the expected 8-column shape. names=%, types=%', v_cols, v_types;
    END IF;

    IF (SELECT relkind FROM pg_class WHERE oid = v_view) <> 'v' THEN
      RAISE EXCEPTION 'Preflight FAIL: public.infrastructure_projects_public is not a view';
    END IF;

    -- Catalog-based source verification. The view's _RETURN rewrite rule must
    -- have exactly one normal relation dependency: public.infrastructure_projects.
    SELECT array_agg(s.refobjid ORDER BY s.refobjid),
           string_agg(format('%I.%I', n.nspname, c.relname), ', ' ORDER BY n.nspname, c.relname)
      INTO v_sources, v_source_names
      FROM (
        SELECT DISTINCT d.refobjid
          FROM pg_depend d
          JOIN pg_rewrite r
            ON r.oid = d.objid
           AND r.ev_class = v_view
           AND r.rulename = '_RETURN'
         WHERE d.classid = 'pg_rewrite'::regclass
           AND d.refclassid = 'pg_class'::regclass
           AND d.deptype = 'n'
           AND d.refobjid <> v_view
      ) s
      JOIN pg_class c ON c.oid = s.refobjid
      JOIN pg_namespace n ON n.oid = c.relnamespace;

    IF v_sources IS DISTINCT FROM ARRAY[v_table]::oid[] THEN
      RAISE EXCEPTION 'Preflight FAIL: view source relations are not exactly public.infrastructure_projects. sources=%', v_source_names;
    END IF;

    -- Semantic checks retained from the reviewed package.
    v_def := pg_get_viewdef(v_view, true);

    IF v_def !~* 'where[[:space:]]+.*status[[:space:]]*=[[:space:]]*''active''' THEN
      RAISE EXCEPTION 'Preflight FAIL: view is not active-only';
    END IF;

    IF v_def ~* 'service_key|jwt_secret|api_secret|management_token|management_pat' THEN
      RAISE EXCEPTION 'Preflight FAIL: view definition mentions a privileged column';
    END IF;

    IF COALESCE((SELECT reloptions @> ARRAY['security_barrier=true']::text[] FROM pg_class WHERE oid = v_view), false) IS NOT TRUE THEN
      RAISE EXCEPTION 'Preflight FAIL: view does not have security_barrier=true';
    END IF;

    IF pg_get_userbyid((SELECT relowner FROM pg_class WHERE oid = v_view)) <> 'postgres' THEN
      RAISE EXCEPTION 'Preflight FAIL: public view owner is not postgres';
    END IF;

    -- Baseline ACLs: no base-table access; SELECT-only on the view.
    IF EXISTS (
      SELECT 1
        FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS p(priv)
        CROSS JOIN unnest(ARRAY['anon','authenticated']) AS r(role)
       WHERE has_table_privilege(r.role::regrole::oid, v_table, p.priv)
    ) THEN
      RAISE EXCEPTION 'Preflight FAIL: anon/authenticated have a privilege on the base table';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM pg_attribute a
        CROSS JOIN LATERAL aclexplode(a.attacl) x
       WHERE a.attrelid = v_table
         AND a.attnum > 0
         AND NOT a.attisdropped
         AND CASE
               WHEN x.grantee = 0 THEN true
               WHEN x.grantee::regrole::text IN ('anon','authenticated') THEN true
               ELSE pg_has_role('anon'::regrole::oid, x.grantee, 'MEMBER')
                    OR pg_has_role('authenticated'::regrole::oid, x.grantee, 'MEMBER')
             END
    ) THEN
      RAISE EXCEPTION 'Preflight FAIL: anon/authenticated have column-level privileges on the base table';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS p(priv)
        CROSS JOIN unnest(ARRAY['anon','authenticated']) AS r(role)
       WHERE has_table_privilege(r.role::regrole::oid, v_view, p.priv)
           <> (p.priv = 'SELECT')
    ) THEN
      RAISE EXCEPTION 'Preflight FAIL: view privileges are not SELECT-only for anon/authenticated';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM aclexplode((SELECT relacl FROM pg_class WHERE oid = v_view)) x
       WHERE CASE
               WHEN x.grantee = 0 THEN true
               WHEN x.grantee::regrole::text IN ('anon','authenticated')
                 THEN (x.privilege_type <> 'SELECT' OR x.is_grantable)
               ELSE false
             END
    ) THEN
      RAISE EXCEPTION 'Preflight FAIL: view ACL has PUBLIC, non-SELECT, or grantable frontend privileges';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM aclexplode((SELECT relacl FROM pg_class WHERE oid = v_view)) x
       WHERE CASE
               WHEN x.grantee = 0 THEN false
               ELSE x.grantee::regrole::text NOT IN ('postgres','anon','authenticated')
             END
    ) THEN
      RAISE EXCEPTION 'Preflight FAIL: non-baseline view grantee detected; manual review required';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM pg_attribute a
       WHERE a.attrelid = v_view
         AND a.attnum > 0
         AND NOT a.attisdropped
         AND EXISTS (SELECT 1 FROM aclexplode(a.attacl) x)
    ) THEN
      RAISE EXCEPTION 'Preflight FAIL: explicit column ACL exists on the public view; any grantee would be lost or altered by a view replace/drop';
    END IF;

    -- project_key must be a safe FK target.
    IF NOT EXISTS (
      SELECT 1
        FROM pg_attribute a
        JOIN pg_constraint c
          ON c.conrelid = a.attrelid
         AND c.contype IN ('u','p')
         AND c.convalidated
         AND c.conkey = ARRAY[a.attnum]::smallint[]
       WHERE a.attrelid = v_table
         AND a.attname = 'project_key'
    ) THEN
      RAISE EXCEPTION 'Preflight FAIL: project_key has no validated single-column UNIQUE/PRIMARY KEY constraint';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM public.infrastructure_projects
       GROUP BY project_key
      HAVING project_key IS NULL OR count(*) > 1
    ) THEN
      RAISE EXCEPTION 'Preflight FAIL: project_key has NULL or duplicate values';
    END IF;

    -- Refuse a partially applied migration or a name collision.
    IF EXISTS (
      SELECT 1
        FROM pg_attribute a
       WHERE a.attrelid = v_table
         AND a.attnum > 0
         AND NOT a.attisdropped
         AND a.attname = ANY(ARRAY[
               'responsibility','operation_types','read_destination',
               'write_destination','partition_key'
             ]::text[])
    ) THEN
      RAISE EXCEPTION 'Preflight FAIL: routing metadata columns already exist; manual partial-migration review required';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM pg_constraint
       WHERE connamespace = 'public'::regnamespace
         AND conname = ANY(ARRAY[
               'infrastructure_projects_operation_types_check',
               'infrastructure_projects_read_destination_fkey',
               'infrastructure_projects_write_destination_fkey'
             ]::text[])
    ) THEN
      RAISE EXCEPTION 'Preflight FAIL: proposed constraint name already exists in public schema';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM pg_class
       WHERE relnamespace = 'public'::regnamespace
         AND relkind IN ('i','I')
         AND relname = ANY(ARRAY[
               'infrastructure_projects_domain_status_priority_idx',
               'infrastructure_projects_domain_responsibility_idx',
               'infrastructure_projects_domain_partition_idx'
             ]::text[])
    ) THEN
      RAISE EXCEPTION 'Preflight FAIL: legacy Phase 2C index names already exist; manual partial-migration review required';
    END IF;

    -- Appending columns changes SELECT * consumers. Fail if dependent objects exist.
    SELECT string_agg(format('%I.%I (%s)', n.nspname, c.relname, c.relkind), ', ')
      INTO v_dependents
      FROM (
        SELECT DISTINCT r.ev_class AS relid
          FROM pg_depend d
          JOIN pg_rewrite r
            ON r.oid = d.objid
           AND d.classid = 'pg_rewrite'::regclass
         WHERE d.refobjid = v_view
           AND d.refclassid = 'pg_class'::regclass
           AND r.ev_class <> v_view
      ) x
      JOIN pg_class c ON c.oid = x.relid
      JOIN pg_namespace n ON n.oid = c.relnamespace;

    IF v_dependents IS NOT NULL THEN
      RAISE EXCEPTION 'Preflight FAIL: dependent views/materialized views/rules on public view: %', v_dependents;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = v_view AND NOT tgisinternal) THEN
      RAISE EXCEPTION 'Preflight FAIL: trigger exists on public view';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_rewrite WHERE ev_class = v_view AND rulename <> '_RETURN') THEN
      RAISE EXCEPTION 'Preflight FAIL: non-default rule exists on public view';
    END IF;

    -- pg_depend does not track textual references inside PL/pgSQL bodies.
    SELECT string_agg(format('%I.%I', n.nspname, p.proname), ', ')
      INTO v_routines
      FROM (
        SELECT oid, proname, pronamespace
          FROM pg_proc
         WHERE prokind IN ('f', 'p')
      OFFSET 0
      ) p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE pg_get_functiondef(p.oid) ILIKE '%infrastructure_projects_public%';

    IF v_routines IS NOT NULL THEN
      RAISE EXCEPTION 'Preflight FAIL: routines textually reference public view: %', v_routines;
    END IF;
  END $$;

  -- -------------------------------------------------------------------------
  -- B. Add exactly five routing metadata columns. No values are assigned.
  -- -------------------------------------------------------------------------
  ALTER TABLE public.infrastructure_projects
    ADD COLUMN responsibility text,
    ADD COLUMN operation_types text[] NOT NULL DEFAULT '{}'::text[],
    ADD COLUMN read_destination text,
    ADD COLUMN write_destination text,
    ADD COLUMN partition_key text;

  COMMENT ON COLUMN public.infrastructure_projects.responsibility IS
    'Data responsibility owned by this project (for example: profiles, messages, group_members). Used with domain and operation type to select one project.';
  COMMENT ON COLUMN public.infrastructure_projects.operation_types IS
    'Operation types this project is allowed to serve: read, write, sync, auth.';
  COMMENT ON COLUMN public.infrastructure_projects.read_destination IS
    'project_key of the project that owns reads for this domain. Null means the project itself may be the read destination.';
  COMMENT ON COLUMN public.infrastructure_projects.write_destination IS
    'project_key of the project that owns writes/sync for this domain. Null means the project itself may be the write destination.';
  COMMENT ON COLUMN public.infrastructure_projects.partition_key IS
    'Ownership/partition value this project serves within a domain. When any project in a domain declares a partition key, the resolver requires an exact match.';

  -- -------------------------------------------------------------------------
  -- C. Table-scoped CHECK and self-referencing destination FKs.
  --    Safer delete behavior: RESTRICT, not SET NULL.
  --    Duplicate operation_types elements remain intentionally permitted;
  --    the resolver only performs membership tests. See defect log.
  -- -------------------------------------------------------------------------
  ALTER TABLE public.infrastructure_projects
    ADD CONSTRAINT infrastructure_projects_operation_types_check
    CHECK (
      operation_types IS NOT NULL
      AND operation_types <@ ARRAY['read','write','sync','auth']::text[]
      AND array_position(operation_types, NULL::text) IS NULL
    );

  ALTER TABLE public.infrastructure_projects
    ADD CONSTRAINT infrastructure_projects_read_destination_fkey
    FOREIGN KEY (read_destination)
    REFERENCES public.infrastructure_projects (project_key)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;

  ALTER TABLE public.infrastructure_projects
    ADD CONSTRAINT infrastructure_projects_write_destination_fkey
    FOREIGN KEY (write_destination)
    REFERENCES public.infrastructure_projects (project_key)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;

  -- No indexes are added. Current registry queries read the whole active view
  -- and filter domain/responsibility/partition in JavaScript; adding indexes
  -- here would be speculative.

  -- -------------------------------------------------------------------------
  -- D. Replace view: original eight columns unchanged in name/order/type;
  --    five metadata columns appended only. Active-only filter retained.
  -- -------------------------------------------------------------------------
  CREATE OR REPLACE VIEW public.infrastructure_projects_public
    WITH (security_barrier = true)
  AS
  SELECT
    p.project_key,
    p.domain,
    p.project_url,
    p.anon_key,
    p.status,
    p.priority,
    p.region,
    p.health_status,
    p.responsibility,
    p.operation_types,
    p.read_destination,
    p.write_destination,
    p.partition_key
  FROM public.infrastructure_projects p
  WHERE p.status = 'active';

  -- CREATE OR REPLACE VIEW does not reliably inherit owner, ACLs, or options.
  ALTER VIEW public.infrastructure_projects_public OWNER TO postgres;

  REVOKE ALL ON public.infrastructure_projects FROM anon, authenticated;
  REVOKE ALL ON public.infrastructure_projects_public FROM anon, authenticated;
  GRANT SELECT ON public.infrastructure_projects_public TO anon, authenticated;

  COMMENT ON VIEW public.infrastructure_projects_public IS
    'Restricted public view of active infrastructure projects. Exposes project_key, domain, project_url, anon_key, status, priority, region, health_status, responsibility, operation_types, read_destination, write_destination, partition_key. Privileged columns are never exposed.';

  -- -------------------------------------------------------------------------
  -- E. In-transaction post-DDL assertions: fail the transaction if the final
  --    shape, source, security options, ACLs, or no-values rule is not satisfied.
  -- -------------------------------------------------------------------------
  DO $$
  DECLARE
    v_cols          text[];
    v_types         text[];
    v_def           text;
    v_sources       oid[];
    v_source_names  text;
    v_meta_cols     text[];
    v_meta_types    text[];
    v_meta_nulls    boolean[];
    v_meta_defaults text[];
    v_ref_view      text;
    v_ref_def       text;
    v_live_reloptions text[];
    v_ref_reloptions  text[];
  BEGIN
    SELECT array_agg(a.attname ORDER BY a.attnum),
           array_agg(format_type(a.atttypid, a.atttypmod) ORDER BY a.attnum)
      INTO v_cols, v_types
      FROM pg_attribute a
     WHERE a.attrelid = 'public.infrastructure_projects_public'::regclass
       AND a.attnum > 0
       AND NOT a.attisdropped;

    IF v_cols IS DISTINCT FROM ARRAY[
         'project_key','domain','project_url','anon_key',
         'status','priority','region','health_status',
         'responsibility','operation_types','read_destination',
         'write_destination','partition_key'
       ]::text[]
       OR
       v_types IS DISTINCT FROM ARRAY[
         'text','text','text','text','text','integer','text','text',
         'text','text[]','text','text','text'
       ]::text[] THEN
      RAISE EXCEPTION 'Post-DDL FAIL: final view shape is incorrect. names=%, types=%', v_cols, v_types;
    END IF;

    -- Verify the exact base-table metadata column definitions, including
    -- nullability and deparsed defaults from pg_attrdef. This is the same
    -- contract that rollback re-verifies before dropping these columns.
    SELECT array_agg(a.attname ORDER BY a.attnum),
           array_agg(format_type(a.atttypid, a.atttypmod) ORDER BY a.attnum),
           array_agg(a.attnotnull ORDER BY a.attnum),
           array_agg(COALESCE(pg_get_expr(d.adbin, d.adrelid), '<NO DEFAULT>') ORDER BY a.attnum)
      INTO v_meta_cols, v_meta_types, v_meta_nulls, v_meta_defaults
      FROM pg_attribute a
      LEFT JOIN pg_attrdef d
        ON d.adrelid = a.attrelid
       AND d.adnum = a.attnum
     WHERE a.attrelid = 'public.infrastructure_projects'::regclass
       AND a.attnum > 0
       AND NOT a.attisdropped
       AND a.attname = ANY(ARRAY[
             'responsibility','operation_types','read_destination',
             'write_destination','partition_key'
           ]::text[]);

    IF v_meta_cols IS DISTINCT FROM ARRAY[
         'responsibility','operation_types','read_destination',
         'write_destination','partition_key'
       ]::text[]
       OR v_meta_types IS DISTINCT FROM ARRAY[
         'text','text[]','text','text','text'
       ]::text[]
       OR v_meta_nulls IS DISTINCT FROM ARRAY[false,true,false,false,false]::boolean[]
       OR v_meta_defaults IS DISTINCT FROM ARRAY[
         '<NO DEFAULT>','''{}''::text[]','<NO DEFAULT>','<NO DEFAULT>','<NO DEFAULT>'
       ]::text[] THEN
      RAISE EXCEPTION 'Post-DDL FAIL: metadata column definitions differ from the forward contract. names=%, types=%, not_null=%, defaults=%',
        v_meta_cols, v_meta_types, v_meta_nulls, v_meta_defaults;
    END IF;

    SELECT array_agg(s.refobjid ORDER BY s.refobjid),
           string_agg(format('%I.%I', n.nspname, c.relname), ', ' ORDER BY n.nspname, c.relname)
      INTO v_sources, v_source_names
      FROM (
        SELECT DISTINCT d.refobjid
          FROM pg_depend d
          JOIN pg_rewrite r
            ON r.oid = d.objid
           AND r.ev_class = 'public.infrastructure_projects_public'::regclass
           AND r.rulename = '_RETURN'
         WHERE d.classid = 'pg_rewrite'::regclass
           AND d.refclassid = 'pg_class'::regclass
           AND d.deptype = 'n'
           AND d.refobjid <> 'public.infrastructure_projects_public'::regclass
      ) s
      JOIN pg_class c ON c.oid = s.refobjid
      JOIN pg_namespace n ON n.oid = c.relnamespace;

    IF v_sources IS DISTINCT FROM ARRAY['public.infrastructure_projects'::regclass]::oid[] THEN
      RAISE EXCEPTION 'Post-DDL FAIL: view source relations are not exactly public.infrastructure_projects. sources=%', v_source_names;
    END IF;

    v_def := pg_get_viewdef('public.infrastructure_projects_public'::regclass, true);

    -- Canonical server-deparsed reference for the exact 13-column view.
    -- This rejects extra predicates, permissive OR conditions, additional
    -- source relations, and unintended projected expressions.
    v_ref_view := 'pg_temp.' || quote_ident('tone_2i_forward_expected_view_' || txid_current()::text);
    EXECUTE format(
      'CREATE TEMP VIEW %s WITH (security_barrier = true) AS '
      'SELECT p.project_key, p.domain, p.project_url, p.anon_key, '
      'p.status, p.priority, p.region, p.health_status, '
      'p.responsibility, p.operation_types, p.read_destination, '
      'p.write_destination, p.partition_key '
      'FROM public.infrastructure_projects p '
      'WHERE p.status = ''active''', v_ref_view);
    SELECT pg_get_viewdef(v_ref_view::regclass, true)
      INTO v_ref_def;

    IF v_def IS DISTINCT FROM v_ref_def THEN
      EXECUTE format('DROP VIEW %s', v_ref_view);
      RAISE EXCEPTION 'Post-DDL FAIL: view definition differs from canonical 13-column definition. live=%, expected=%', v_def, v_ref_def;
    END IF;

    SELECT c.reloptions
      INTO v_live_reloptions
      FROM pg_class c
     WHERE c.oid = 'public.infrastructure_projects_public'::regclass;
    SELECT c.reloptions
      INTO v_ref_reloptions
      FROM pg_class c
     WHERE c.oid = v_ref_view::regclass;

    IF v_live_reloptions IS DISTINCT FROM v_ref_reloptions
       OR COALESCE(v_live_reloptions @> ARRAY['security_barrier=true']::text[], false) IS NOT TRUE
       OR COALESCE(v_live_reloptions @> ARRAY['security_invoker=true']::text[], false) IS TRUE THEN
      EXECUTE format('DROP VIEW %s', v_ref_view);
      RAISE EXCEPTION 'Post-DDL FAIL: view reloptions differ from canonical reference. live=%, expected=%', v_live_reloptions, v_ref_reloptions;
    END IF;
    EXECUTE format('DROP VIEW %s', v_ref_view);

    -- Retain name checks as an additional failsafe; the canonical deparse
    -- comparison above is the authoritative definition proof.
    IF v_def !~* 'where[[:space:]]+.*status[[:space:]]*=[[:space:]]*''active''' THEN
      RAISE EXCEPTION 'Post-DDL FAIL: active-only filter missing';
    END IF;

    IF v_def ~* 'service_key|jwt_secret|api_secret|management_token|management_pat' THEN
      RAISE EXCEPTION 'Post-DDL FAIL: view definition mentions a privileged column';
    END IF;

    IF COALESCE((SELECT reloptions @> ARRAY['security_barrier=true']::text[]
                   FROM pg_class
                  WHERE oid = 'public.infrastructure_projects_public'::regclass), false) IS NOT TRUE THEN
      RAISE EXCEPTION 'Post-DDL FAIL: security_barrier=true missing';
    END IF;

    IF pg_get_userbyid((SELECT relowner
                          FROM pg_class
                         WHERE oid = 'public.infrastructure_projects_public'::regclass)) <> 'postgres' THEN
      RAISE EXCEPTION 'Post-DDL FAIL: view owner is not postgres';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS p(priv)
        CROSS JOIN unnest(ARRAY['anon','authenticated']) AS r(role)
       WHERE has_table_privilege(r.role::regrole::oid,
                                 'public.infrastructure_projects_public'::regclass, p.priv)
           <> (p.priv = 'SELECT')
    ) THEN
      RAISE EXCEPTION 'Post-DDL FAIL: view ACL is not SELECT-only';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM aclexplode((SELECT relacl
                           FROM pg_class
                          WHERE oid = 'public.infrastructure_projects_public'::regclass)) x
       WHERE CASE
               WHEN x.grantee = 0 THEN true
               WHEN x.grantee::regrole::text IN ('anon','authenticated')
                 THEN (x.privilege_type <> 'SELECT' OR x.is_grantable)
               ELSE false
             END
    ) THEN
      RAISE EXCEPTION 'Post-DDL FAIL: view ACL has PUBLIC, non-SELECT, or grantable frontend privileges';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM pg_attribute a
       WHERE a.attrelid = 'public.infrastructure_projects_public'::regclass
         AND a.attnum > 0
         AND NOT a.attisdropped
         AND EXISTS (SELECT 1 FROM aclexplode(a.attacl) x)
    ) THEN
      RAISE EXCEPTION 'Post-DDL FAIL: explicit column ACL exists on the public view; any grantee is preserved only when no view column ACL is present';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS p(priv)
        CROSS JOIN unnest(ARRAY['anon','authenticated']) AS r(role)
       WHERE has_table_privilege(r.role::regrole::oid,
                                 'public.infrastructure_projects'::regclass, p.priv)
    ) THEN
      RAISE EXCEPTION 'Post-DDL FAIL: base table is accessible to a frontend role';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM pg_attribute a
        CROSS JOIN LATERAL aclexplode(a.attacl) x
       WHERE a.attrelid = 'public.infrastructure_projects'::regclass
         AND a.attnum > 0
         AND NOT a.attisdropped
         AND CASE
               WHEN x.grantee = 0 THEN true
               WHEN x.grantee::regrole::text IN ('anon','authenticated') THEN true
               ELSE pg_has_role('anon'::regrole::oid, x.grantee, 'MEMBER')
                    OR pg_has_role('authenticated'::regrole::oid, x.grantee, 'MEMBER')
             END
    ) THEN
      RAISE EXCEPTION 'Post-DDL FAIL: base table has column-level privileges for a frontend role';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM public.infrastructure_projects
       WHERE responsibility IS NOT NULL
          OR operation_types <> '{}'::text[]
          OR read_destination IS NOT NULL
          OR write_destination IS NOT NULL
          OR partition_key IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Post-DDL FAIL: metadata values were populated; this migration must not assign values';
    END IF;
  END $$;

COMMIT;
```
---

## 5. Step 3 — Post-migration verification (unchanged Phase 2I Section 3)

The following block is copied verbatim from the authoritative package. Run it immediately after the forward migration commits and **before** any metadata update.

Expected successful result:

- All 25 rows return `PASS`; no `FAIL` and no `REVIEW`.
- Check 1 verifies exactly 13 view columns.
- Check 2 verifies the original eight columns remain unchanged in names, order, and types.
- Check 3 verifies the five metadata columns are appended in order with the forward contract definitions.
- Check 4 verifies the active-only definition.
- Checks 5 and 18 verify the view reads only `public.infrastructure_projects` and rows match the base table.
- Check 6 verifies `reloptions` including `security_barrier=true` and no `security_invoker=true`.
- Check 7 verifies view owner `postgres`.
- Checks 8-10 verify base-table inaccessibility and no base column privileges.
- Check 11 verifies view privileges are SELECT-only for frontend roles.
- Checks 12-13 verify exact CHECK and FK semantics.
- Check 14 verifies `project_key` remains unique.
- Check 15 verifies no speculative indexes were introduced.
- Check 16 verifies no metadata values were populated. **If this is not PASS, stop; do not perform Step 4.**
- Check 17 verifies the 13-field contract compatibility.
- Check 18 verifies view sources.
- Check 19 verifies the exact forward comment.
- Check 20 verifies no routines unexpectedly reference the view.
- Check 21 verifies metadata column definitions.
- Check 22 verifies metadata columns have no explicit ACL.
- Check 23 verifies unrelated base-column ACL inventory.
- Check 24 verifies `project_key` is still `text`.
- Check 25 verifies metadata dependency inventory.

Stop conditions: any `FAIL` or `REVIEW`; in particular any populated metadata before Step 4, missing security barrier, changed owner/grants/ACLs, non-active-only view, privileged column exposure, or unexpected dependency.

Source heading: SECTION 3 — COMPLETE POST-MIGRATION VERIFICATION SQL (READ-ONLY)  
Verification statement: 3. COMPLETE POST-MIGRATION VERIFICATION SQL (READ-ONLY)

```sql
-- Purpose: run after the forward migration. Every row returns PASS, FAIL,
-- or REVIEW. Any FAIL means the migration did not meet the approved contract.
--
-- Phase 2I verification of preserved correction: view source is verified from pg_depend -> pg_rewrite
-- (_RETURN), ACL checks include grant options and PUBLIC grants, and the exact
-- forward comment is checked because rollback depends on that precondition.

-- Build a session-local server-deparsed reference for the exact CHECK
-- expression. This is the read-only post-migration counterpart of the
-- rollback reference constraint and avoids hand-written normalization.
DO $$
DECLARE
  v_ref_relation text;
BEGIN
  DROP TABLE IF EXISTS pg_temp.tone_2i_expected_check_expression;
  CREATE TEMP TABLE pg_temp.tone_2i_expected_check_expression (expr text, source_column text);
  v_ref_relation := 'pg_temp.' || quote_ident('tone_2i_expected_constraint_' || txid_current()::text);
  EXECUTE format(
    'CREATE TEMP TABLE %s ('
    'operation_types text[] NOT NULL DEFAULT ''{}''::text[], '
    'CONSTRAINT tone_2i_expected_operation_types_check CHECK ('
    'operation_types IS NOT NULL '
    'AND operation_types <@ ARRAY[''read'',''write'',''sync'',''auth'']::text[] '
    'AND array_position(operation_types, NULL::text) IS NULL'
    '))', v_ref_relation);
  INSERT INTO pg_temp.tone_2i_expected_check_expression (expr, source_column)
  SELECT pg_get_expr(c.conbin, c.conrelid),
         (SELECT a.attname
            FROM pg_attribute a
           WHERE a.attrelid = c.conrelid
             AND a.attnum = c.conkey[1])
    FROM pg_constraint c
   WHERE c.conrelid = v_ref_relation::regclass
     AND c.conname = 'tone_2i_expected_operation_types_check'
     AND c.contype = 'c';
  -- Drop only the server-built reference constraint table after capturing its
  -- canonical deparse. The expected_check_expression table must survive until
  -- the verification SELECT below has finished; it is dropped afterward.
  EXECUTE format('DROP TABLE %s', v_ref_relation);

  DROP VIEW IF EXISTS pg_temp.tone_2i_post_expected_view;
  EXECUTE format(
    'CREATE TEMP VIEW %s WITH (security_barrier = true) AS '
    'SELECT p.project_key, p.domain, p.project_url, p.anon_key, '
    'p.status, p.priority, p.region, p.health_status, '
    'p.responsibility, p.operation_types, p.read_destination, '
    'p.write_destination, p.partition_key '
    'FROM public.infrastructure_projects p '
    'WHERE p.status = ''active''',
    'pg_temp.tone_2i_post_expected_view');
END $$;

WITH
oids AS (
  SELECT to_regclass('public.infrastructure_projects') AS table_oid,
         to_regclass('public.infrastructure_projects_public') AS view_oid
),
view_cols AS (
  SELECT o.view_oid,
         (SELECT array_agg(a.attname ORDER BY a.attnum)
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
view_meta AS (
  SELECT o.view_oid,
         c.relkind,
         pg_get_userbyid(c.relowner) AS owner_name,
         c.reloptions,
         CASE WHEN c.relkind IN ('v','m') THEN pg_get_viewdef(o.view_oid, true) END AS def
    FROM oids o
    LEFT JOIN pg_class c ON c.oid = o.view_oid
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
view_comment AS (
  SELECT o.view_oid, obj_description(o.view_oid, 'pg_class') AS comment
    FROM oids o
),
base_meta AS (
  SELECT o.table_oid,
         pg_get_userbyid(c.relowner) AS owner_name
    FROM oids o
    LEFT JOIN pg_class c ON c.oid = o.table_oid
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
                        WHEN x.grantee::regrole::text NOT IN ('postgres','anon','authenticated','service_role')
                          THEN true
                        ELSE false
                      END
                    )
               FROM aclexplode((SELECT relacl FROM pg_class WHERE oid = o.view_oid)) x
           ),
           false
         ) AS bad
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
         ) AS items
    FROM oids o
),
proposed_constraints AS (
  SELECT c.oid,
         c.conname,
         c.contype,
         c.conrelid,
         c.confrelid,
         c.conkey,
         c.confkey,
         c.confupdtype,
         c.confdeltype,
         c.convalidated,
         c.confmatchtype,
         c.condeferrable,
         c.condeferred,
         pg_get_constraintdef(c.oid) AS def,
         (SELECT a.attname
            FROM pg_attribute a
           WHERE a.attrelid = c.conrelid
             AND a.attnum = c.conkey[1]) AS source_column,
         (SELECT a.attname
            FROM pg_attribute a
           WHERE a.attrelid = c.confrelid
             AND a.attnum = c.confkey[1]) AS referenced_column
    FROM oids o
    JOIN pg_constraint c
      ON c.conrelid = o.table_oid
     AND c.conname = ANY(ARRAY[
           'infrastructure_projects_operation_types_check',
           'infrastructure_projects_read_destination_fkey',
           'infrastructure_projects_write_destination_fkey'
         ]::text[])
),
legacy_indexes AS (
  SELECT string_agg(relname, ', ') AS items
    FROM oids o
    JOIN pg_class c
      ON c.relnamespace = 'public'::regnamespace
     AND c.relkind IN ('i','I')
     AND c.relname = ANY(ARRAY[
           'infrastructure_projects_domain_status_priority_idx',
           'infrastructure_projects_domain_responsibility_idx',
           'infrastructure_projects_domain_partition_idx'
         ]::text[])
),
metadata_values AS (
  SELECT count(*)::bigint AS unexpected_rows
    FROM public.infrastructure_projects
   WHERE responsibility IS NOT NULL
      OR operation_types <> '{}'::text[]
      OR read_destination IS NOT NULL
      OR write_destination IS NOT NULL
      OR partition_key IS NOT NULL
),
active_rows AS (
  SELECT
    (SELECT count(*) FROM public.infrastructure_projects_public)
      =
    (SELECT count(*) FROM public.infrastructure_projects WHERE status = 'active')
    AND NOT EXISTS (
      SELECT 1 FROM public.infrastructure_projects_public WHERE status <> 'active'
    ) AS ok
),
metadata_columns AS (
  SELECT o.table_oid,
         array_agg(a.attname ORDER BY a.attnum) AS names,
         array_agg(format_type(a.atttypid, a.atttypmod) ORDER BY a.attnum) AS types,
         array_agg(a.attnotnull ORDER BY a.attnum) AS not_null,
         array_agg(COALESCE(pg_get_expr(d.adbin, d.adrelid), '<NO DEFAULT>') ORDER BY a.attnum) AS defaults
    FROM oids o
    LEFT JOIN pg_attribute a
      ON a.attrelid = o.table_oid
     AND a.attnum > 0
     AND NOT a.attisdropped
     AND a.attname = ANY(ARRAY[
           'responsibility','operation_types','read_destination',
           'write_destination','partition_key'
         ]::text[])
    LEFT JOIN pg_attrdef d
      ON d.adrelid = a.attrelid
     AND d.adnum = a.attnum
   GROUP BY o.table_oid
),
metadata_column_acls AS (
  SELECT o.table_oid,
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
            WHERE a.attrelid = o.table_oid
              AND a.attnum > 0
              AND NOT a.attisdropped
              AND a.attname = ANY(ARRAY[
                    'responsibility','operation_types','read_destination',
                    'write_destination','partition_key'
                  ]::text[])
         ) AS items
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
meta_attnums AS (
  SELECT o.table_oid,
         (SELECT array_agg(a.attnum ORDER BY a.attnum)
            FROM pg_attribute a
           WHERE a.attrelid = o.table_oid
             AND a.attnum > 0
             AND NOT a.attisdropped
             AND a.attname = ANY(ARRAY[
                   'responsibility','operation_types','read_destination',
                   'write_destination','partition_key'
                 ]::text[])) AS attnums
    FROM oids o
),
expected_check_expression AS (
  SELECT expr FROM pg_temp.tone_2i_expected_check_expression
),
expected_post_view AS (
  SELECT pg_get_viewdef('pg_temp.tone_2i_post_expected_view'::regclass, true) AS def,
         (SELECT reloptions
            FROM pg_class
           WHERE oid = 'pg_temp.tone_2i_post_expected_view'::regclass) AS reloptions
),
check_expression AS (
  SELECT c.oid,
         c.convalidated,
         cardinality(c.conkey) AS key_count,
         (SELECT a.attname
            FROM pg_attribute a
           WHERE a.attrelid = c.conrelid
             AND a.attnum = c.conkey[1]) AS source_column,
         pg_get_expr(c.conbin, c.conrelid) AS expr
    FROM oids o
    JOIN pg_constraint c
      ON c.conrelid = o.table_oid
     AND c.conname = 'infrastructure_projects_operation_types_check'
     AND c.contype = 'c'
),
check_probe AS (
  SELECT (xpath('//all_ok/text()',
          query_to_xml(
            format(
              'SELECT bool_and(COALESCE(CASE WHEN probe_name LIKE ''accepted%%'' THEN (%s) IS TRUE ELSE (%s) IS FALSE END, false)) AS all_ok '
              'FROM (VALUES '
              '(''accepted_empty'', ''{}''::text[]), '
              '(''accepted_all'', ARRAY[''read'',''write'',''sync'',''auth'']::text[]), '
              '(''accepted_duplicate'', ARRAY[''read'',''read'']::text[]), '
              '(''rejected_unsupported'', ARRAY[''admin'']::text[]), '
              '(''rejected_null_element'', ARRAY[''read'',NULL]::text[]), '
              '(''rejected_null_array'', NULL::text[]'
              ')) AS p(probe_name, operation_types)',
              ce.expr, ce.expr
            ),
            false, true, ''
          )
        ))[1]::text::boolean AS semantics_ok
    FROM check_expression ce
),
metadata_dependencies AS (
  SELECT o.table_oid,
         COALESCE(
           (SELECT string_agg(DISTINCT 'trigger:' || t.tgname, ', ')
              FROM pg_trigger t
             WHERE t.tgrelid = o.table_oid
               AND t.tgattr::smallint[] && COALESCE(ma.attnums, '{}'::smallint[])),
           '') ||
         COALESCE(
           (SELECT string_agg(DISTINCT 'trigger_function:' || format('%I.%I', n.nspname, p.proname), ', ')
              FROM pg_trigger t
              JOIN pg_proc p ON p.oid = t.tgfoid
              JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE t.tgrelid = o.table_oid
               AND pg_get_functiondef(p.oid) ~* '(^|[^[:alnum:]_])(responsibility|operation_types|read_destination|write_destination|partition_key)([^[:alnum:]_]|$)'),
           '') ||
         COALESCE(
           (SELECT string_agg(DISTINCT 'policy:' || pol.polname, ', ')
              FROM pg_policy pol
             WHERE pol.polrelid = o.table_oid
               AND (
                 COALESCE(pg_get_expr(pol.polqual, pol.polrelid), '') ~* '(^|[^[:alnum:]_])(responsibility|operation_types|read_destination|write_destination|partition_key)([^[:alnum:]_]|$)'
                 OR COALESCE(pg_get_expr(pol.polwithcheck, pol.polrelid), '') ~* '(^|[^[:alnum:]_])(responsibility|operation_types|read_destination|write_destination|partition_key)([^[:alnum:]_]|$)'
               )),
           '') ||
         COALESCE(
           (SELECT string_agg(DISTINCT format('dependency:%s:%s:%s', d.classid::regclass, d.objid, d.deptype), ', ')
              FROM pg_depend d
             WHERE d.refclassid = 'pg_class'::regclass
               AND d.refobjid = o.table_oid
               AND d.refobjsubid = ANY(COALESCE(ma.attnums, '{}'::smallint[]))
               AND d.classid <> 'pg_attrdef'::regclass
               AND NOT (
                 d.classid = 'pg_constraint'::regclass
                 AND d.objid IN (
                   SELECT oid FROM pg_constraint
                    WHERE conrelid = o.table_oid
                      AND conname = ANY(ARRAY[
                            'infrastructure_projects_operation_types_check',
                            'infrastructure_projects_read_destination_fkey',
                            'infrastructure_projects_write_destination_fkey'
                          ]::text[]))) 
               -- Exclude only expected _RETURN rules: the permanent public view
               -- and the temporary canonical verification view created above.
               -- Other pg_rewrite dependencies remain detected.
               AND NOT (
                 d.classid = 'pg_rewrite'::regclass
                 AND d.objid IN (
                   SELECT oid
                     FROM pg_rewrite
                    WHERE rulename = '_RETURN'
                      AND (
                            ev_class = o.view_oid
                            OR ev_class = to_regclass('pg_temp.tone_2i_post_expected_view')
                          )
                 ))),
           '') AS items
    FROM oids o
    LEFT JOIN meta_attnums ma ON ma.table_oid = o.table_oid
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
  SELECT 1, 'view_has_exactly_13_columns',
         CASE WHEN array_length(vc.names, 1) = 13 THEN 'PASS' ELSE 'FAIL' END,
         'column_count=' || COALESCE(array_length(vc.names, 1)::text, '0')
    FROM view_cols vc

  UNION ALL
  SELECT 2, 'original_8_columns_unchanged',
         CASE
           WHEN vc.names[1:8]::text[] IS DISTINCT FROM ARRAY[
                  'project_key','domain','project_url','anon_key',
                  'status','priority','region','health_status'
                ]::text[]
              OR vc.types[1:8] IS DISTINCT FROM ARRAY[
                  'text','text','text','text','text','integer','text','text'
                ]::text[]
           THEN 'FAIL' ELSE 'PASS'
         END,
         'names[1:8]=' || COALESCE(vc.names[1:8]::text, '<missing>') ||
         ' types[1:8]=' || COALESCE(vc.types[1:8]::text, '<missing>')
    FROM view_cols vc

  UNION ALL
  SELECT 3, 'five_metadata_columns_appended_in_order',
         CASE
           WHEN vc.names[9:13]::text[] IS DISTINCT FROM ARRAY[
                  'responsibility','operation_types','read_destination',
                  'write_destination','partition_key'
                ]::text[]
              OR vc.types[9:13] IS DISTINCT FROM ARRAY[
                  'text','text[]','text','text','text'
                ]::text[]
           THEN 'FAIL' ELSE 'PASS'
         END,
         'names[9:13]=' || COALESCE(vc.names[9:13]::text, '<missing>') ||
         ' types[9:13]=' || COALESCE(vc.types[9:13]::text, '<missing>')
    FROM view_cols vc

  UNION ALL
  SELECT 4, 'active_only_definition_retained',
         CASE
           WHEN vm.def IS NULL THEN 'FAIL'
           WHEN vm.def IS NOT DISTINCT FROM (SELECT def FROM expected_post_view)
            AND vm.def ~* 'where[[:space:]]+.*status[[:space:]]*=[[:space:]]*''active'''
            THEN 'PASS' ELSE 'FAIL'
         END,
         'def=' || COALESCE(left(vm.def, 500), '<missing>') ||
         ' canonical=' || COALESCE((SELECT left(def, 500) FROM expected_post_view), '<missing>')
    FROM view_meta vm

  UNION ALL
  SELECT 5, 'active_only_rows_match_base_table',
         CASE WHEN ar.ok THEN 'PASS' ELSE 'FAIL' END,
         'view rows must equal base rows WHERE status = ''active'''
    FROM active_rows ar

  UNION ALL
  SELECT 6, 'view_reloptions_match_canonical',
         CASE
           WHEN vm.reloptions IS NULL THEN 'FAIL'
           WHEN vm.reloptions IS NOT DISTINCT FROM (SELECT reloptions FROM expected_post_view)
            AND vm.reloptions @> ARRAY['security_barrier=true']::text[]
            AND NOT COALESCE(vm.reloptions @> ARRAY['security_invoker=true']::text[], false)
           THEN 'PASS' ELSE 'FAIL'
         END,
         'reloptions=' || COALESCE(vm.reloptions::text, '<null>') ||
         ' canonical=' || COALESCE((SELECT reloptions::text FROM expected_post_view), '<null>')
    FROM view_meta vm

  UNION ALL
  SELECT 7, 'view_owner_is_postgres',
         CASE WHEN vm.owner_name = 'postgres' THEN 'PASS' ELSE 'FAIL' END,
         'owner=' || COALESCE(vm.owner_name, '<missing>')
    FROM view_meta vm

  UNION ALL
  SELECT 8, 'base_table_inaccessible_to_frontend_roles',
         CASE WHEN bool_or(p.base_priv) IS FALSE THEN 'PASS' ELSE 'FAIL' END,
         'all base-table privileges false for anon/authenticated'
    FROM privs p

  UNION ALL
  SELECT 9, 'base_table_has_no_column_privileges',
         CASE WHEN o.table_oid IS NOT NULL AND cp.items IS NULL THEN 'PASS' ELSE 'FAIL' END,
         'column privileges (PUBLIC/direct/inherited)=' || COALESCE(cp.items, 'none')
    FROM oids o CROSS JOIN column_privs cp

  UNION ALL
  SELECT 10, 'view_is_select_only_for_frontend_roles',
         CASE
           WHEN bool_or(
                  p.view_priv <> (p.priv = 'SELECT')
                  OR vg.bad
                  OR vcp.items IS NOT NULL
                ) IS FALSE
           THEN 'PASS' ELSE 'FAIL'
         END,
         'SELECT true (not grantable); all other privileges false; no PUBLIC grant; no explicit column ACL (any grantee)'
    FROM privs p
    CROSS JOIN view_grants vg
    CROSS JOIN view_column_privs vcp

  UNION ALL
  SELECT 11, 'operation_types_check_exact_semantics',
          CASE WHEN EXISTS (
            SELECT 1
              FROM check_expression ce
              CROSS JOIN check_probe cp
             WHERE ce.convalidated
               AND ce.key_count = 1
               AND ce.source_column = 'operation_types'
               AND ce.expr !~* '(^|[^[:alnum:]_])OR([^[:alnum:]_]|$)'
               AND ce.expr IS NOT DISTINCT FROM (SELECT expr FROM expected_check_expression)
               AND cp.semantics_ok IS TRUE
          ) THEN 'PASS' ELSE 'FAIL' END,
          'live CHECK expression is compared to a server-deparsed reference and evaluated against accept/reject probes; replaced tokens, removed conditions, permissive OR, and altered NULL-element handling fail closed'
    FROM oids o

  UNION ALL
  SELECT 12, 'read_destination_fk_exact',
          CASE WHEN EXISTS (
            SELECT 1
              FROM proposed_constraints c
              JOIN oids o2 ON o2.table_oid = c.conrelid
             WHERE c.conname = 'infrastructure_projects_read_destination_fkey'
               AND c.contype = 'f'
               AND c.convalidated
               AND c.confrelid = o2.table_oid
               AND cardinality(c.conkey) = 1
               AND c.source_column = 'read_destination'
               AND cardinality(c.confkey) = 1
               AND c.referenced_column = 'project_key'
               AND c.confupdtype = 'c'
               AND c.confdeltype = 'r'
               AND c.confmatchtype = 's'
               AND NOT c.condeferrable
               AND NOT c.condeferred
          ) THEN 'PASS' ELSE 'FAIL' END,
          'expected validated MATCH SIMPLE non-deferrable self-FK read_destination -> project_key ON UPDATE CASCADE ON DELETE RESTRICT'
    FROM oids o

  UNION ALL
  SELECT 13, 'write_destination_fk_exact',
          CASE WHEN EXISTS (
            SELECT 1
              FROM proposed_constraints c
              JOIN oids o2 ON o2.table_oid = c.conrelid
             WHERE c.conname = 'infrastructure_projects_write_destination_fkey'
               AND c.contype = 'f'
               AND c.convalidated
               AND c.confrelid = o2.table_oid
               AND cardinality(c.conkey) = 1
               AND c.source_column = 'write_destination'
               AND cardinality(c.confkey) = 1
               AND c.referenced_column = 'project_key'
               AND c.confupdtype = 'c'
               AND c.confdeltype = 'r'
               AND c.confmatchtype = 's'
               AND NOT c.condeferrable
               AND NOT c.condeferred
          ) THEN 'PASS' ELSE 'FAIL' END,
          'expected validated MATCH SIMPLE non-deferrable self-FK write_destination -> project_key ON UPDATE CASCADE ON DELETE RESTRICT'
    FROM oids o

  UNION ALL
  SELECT 14, 'project_key_still_unique',
         CASE WHEN ku.ok THEN 'PASS' ELSE 'FAIL' END,
         'validated single-column UNIQUE/PRIMARY KEY required for FK target'
    FROM key_unique ku

  UNION ALL
  SELECT 15, 'index_policy_no_speculative_indexes',
         CASE WHEN li.items IS NULL THEN 'PASS' ELSE 'REVIEW' END,
         'final package adds no indexes; found legacy names=' || COALESCE(li.items, 'none')
    FROM legacy_indexes li

  UNION ALL
  SELECT 16, 'no_metadata_values_populated',
         CASE WHEN mv.unexpected_rows = 0 THEN 'PASS' ELSE 'FAIL' END,
         'rows with non-default metadata=' || mv.unexpected_rows
    FROM metadata_values mv

  UNION ALL
  SELECT 17, 'registry_13_field_contract_compatible',
         CASE
           WHEN vc.names::text[] IS DISTINCT FROM ARRAY[
                  'project_key','domain','project_url','anon_key',
                  'status','priority','region','health_status',
                  'responsibility','operation_types','read_destination',
                  'write_destination','partition_key'
                ]::text[]
           THEN 'FAIL' ELSE 'PASS'
         END,
         'frontend selects exactly these 13 fields in registry.ts'
    FROM view_cols vc

  UNION ALL
  SELECT 18, 'view_sources_exactly_base_table',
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
  SELECT 19, 'view_comment_matches_forward_package',
         CASE
           WHEN vcmt.comment = 'Restricted public view of active infrastructure projects. Exposes project_key, domain, project_url, anon_key, status, priority, region, health_status, responsibility, operation_types, read_destination, write_destination, partition_key. Privileged columns are never exposed.'
           THEN 'PASS' ELSE 'FAIL'
         END,
         'comment=' || COALESCE(left(vcmt.comment, 500), '<null>')
    FROM view_comment vcmt

  UNION ALL
  SELECT 20, 'routines_referencing_view',
          CASE WHEN rr.refs IS NULL THEN 'PASS' ELSE 'REVIEW' END,
          'routines=' || COALESCE(rr.refs, 'none')
    FROM routine_refs rr

  UNION ALL
  SELECT 21, 'metadata_columns_exact_definitions',
          CASE
            WHEN o.table_oid IS NOT NULL
             AND mc.names::text[] IS NOT DISTINCT FROM ARRAY[
                   'responsibility','operation_types','read_destination',
                   'write_destination','partition_key'
                 ]::text[]
             AND mc.types IS NOT DISTINCT FROM ARRAY['text','text[]','text','text','text']::text[]
             AND mc.not_null IS NOT DISTINCT FROM ARRAY[false,true,false,false,false]::boolean[]
             AND mc.defaults IS NOT DISTINCT FROM ARRAY[
                   '<NO DEFAULT>','''{}''::text[]','<NO DEFAULT>','<NO DEFAULT>','<NO DEFAULT>'
                 ]::text[]
            THEN 'PASS' ELSE 'FAIL'
          END,
          'names/types/attnotnull/pg_get_expr defaults must match the forward contract exactly'
    FROM oids o CROSS JOIN metadata_columns mc

  UNION ALL
  SELECT 22, 'metadata_columns_have_no_explicit_acl',
          CASE WHEN o.table_oid IS NOT NULL AND mac.items IS NULL THEN 'PASS' ELSE 'FAIL' END,
          'explicit metadata-column ACLs (any grantee)=' || COALESCE(mac.items, 'none')
    FROM oids o CROSS JOIN metadata_column_acls mac

  UNION ALL
  SELECT 23, 'unrelated_base_column_acl_inventory',
          CASE WHEN bai.items IS NULL OR bai.items = '[]'::jsonb THEN 'PASS' ELSE 'REVIEW' END,
          'unrelated base-table column ACLs (JSON structural inventory; preserved by rollback)=' || COALESCE(bai.items::text, 'none')
    FROM oids o CROSS JOIN base_column_acl_inventory bai

  UNION ALL
  SELECT 24, 'project_key_expected_text_type',
          CASE
            WHEN o.table_oid IS NOT NULL
             AND EXISTS (
               SELECT 1
                 FROM pg_attribute a
                WHERE a.attrelid = o.table_oid
                  AND a.attnum > 0
                  AND NOT a.attisdropped
                  AND a.attname = 'project_key'
                  AND format_type(a.atttypid, a.atttypmod) = 'text'
             )
            THEN 'PASS' ELSE 'FAIL'
          END,
          'project_key must be live and exactly text; dynamic statistics are skipped otherwise'
    FROM oids o

  UNION ALL
  SELECT 25, 'metadata_dependency_inventory',
          CASE WHEN md.items IS NULL OR md.items = '' THEN 'PASS' ELSE 'REVIEW' END,
          'triggers/trigger functions/policies/other pg_depend entries=' || COALESCE(NULLIF(md.items, ''), 'none')
    FROM oids o CROSS JOIN metadata_dependencies md
) AS checks(check_order, check_name, status, detail)
ORDER BY check_order;

DROP TABLE pg_temp.tone_2i_expected_check_expression;
DROP VIEW pg_temp.tone_2i_post_expected_view;
```
---

## 6. Step 4 — Four confirmed metadata updates

Run this as a separate transaction only after Step 3 passes with no metadata values. It updates only:

| project_key | domain | responsibility | operation_types | read_destination | write_destination | partition_key |
|---|---|---|---|---|---|---|
| `users-1` | `users` | `users` | `read, write, sync, auth` | `users-1` | `users-1` | NULL |
| `posts-1` | `posts` | `posts` | `read, write, sync` | `posts-1` | `posts-1` | NULL |
| `profiles-1` | `profiles` | `profiles` | `read, write, sync` | `profiles-1` | `profiles-1` | NULL |
| `blocking-1` | `blocking` | `blocking` | `read, write, sync` | `blocking-1` | `blocking-1` | NULL |

Safety behavior in the SQL below:

- `BEGIN`/`COMMIT` makes the operation transactional.
- `LOCK TABLE ... IN SHARE ROW EXCLUSIVE MODE` prevents concurrent row changes during validation/update.
- A pre-update `DO` block aborts unless each `(project_key, domain)` pair matches exactly one `active` row.
- A pre-update row-count `SELECT` must show four rows with `matching_rows = 1` and `is_active = true`.
- Any pre-existing metadata value on any row aborts the update; no values are overwritten.
- Each `UPDATE` uses the exact `WHERE project_key = ... AND domain = ...` pair and asserts `ROW_COUNT = 1`.
- Post-update queries verify the four exact rows through the public view and verify that no other row has metadata.

Do not adapt this block to add other domains, offline rows, `live_streams`, buckets, or channels.

```sql
-- =============================================================================
-- PHASE 3D — FOUR CONFIRMED METADATA UPDATES (PREPARED; NOT EXECUTED)
-- =============================================================================
-- Run only after:
--   1. the Phase 2I preflight has 23/23 PASS, and
--   2. the unchanged Phase 2I forward migration has committed, and
--   3. the Phase 2I Section 3 post-migration verification has 25/25 PASS
--      with no metadata values populated (check 16).
-- Target: Infrastructure project only. No other project, domain, row, policy,
-- bucket, or setting is changed. Do not use privileged credentials.
-- =============================================================================

BEGIN;
  SET LOCAL lock_timeout = '5s';
  SET LOCAL statement_timeout = '120s';

  -- Prevent concurrent row inserts/changes between identity validation and
  -- update while still allowing ordinary reads.
  LOCK TABLE public.infrastructure_projects IN SHARE ROW EXCLUSIVE MODE;

  DO $$
  DECLARE
    v_bad        text;
    v_populated  bigint;
  BEGIN
    -- No updates if any expected identity is missing, duplicated, or inactive.
    SELECT string_agg(
             format('%s/%s: matching=%s status=%s',
                    e.project_key, e.domain,
                    COALESCE(c.matching::text, '0'),
                    COALESCE(c.statuses, '<none>')),
             '; ' ORDER BY e.project_key)
      INTO v_bad
      FROM (VALUES
              ('users-1',    'users'),
              ('posts-1',    'posts'),
              ('profiles-1', 'profiles'),
              ('blocking-1', 'blocking')
           ) AS e(project_key, domain)
      LEFT JOIN LATERAL (
        SELECT count(*)::bigint AS matching,
               string_agg(DISTINCT status, ',') AS statuses
          FROM public.infrastructure_projects p
         WHERE p.project_key = e.project_key
           AND p.domain = e.domain
      ) c ON true
     WHERE COALESCE(c.matching, 0) <> 1
        OR COALESCE(c.statuses, '') <> 'active';

    IF v_bad IS NOT NULL THEN
      RAISE EXCEPTION 'Pre-update FAIL: expected row identity is not unique and active: %', v_bad;
    END IF;

    -- Never overwrite metadata that may have been independently approved.
    SELECT count(*)
      INTO v_populated
      FROM public.infrastructure_projects
     WHERE responsibility IS NOT NULL
        OR operation_types <> '{}'::text[]
        OR read_destination IS NOT NULL
        OR write_destination IS NOT NULL
        OR partition_key IS NOT NULL;

    IF v_populated <> 0 THEN
      RAISE EXCEPTION 'Pre-update FAIL: % row(s) already contain routing metadata; refusing to overwrite', v_populated;
    END IF;
  END $$;

  -- Pre-update row-count check: must return exactly four rows, each with
  -- matching_rows = 1 and is_active = true.
  SELECT e.project_key,
         e.domain,
         count(p.project_key) AS matching_rows,
         COALESCE(bool_and(p.status = 'active'), false) AS is_active
    FROM (VALUES
            ('users-1',    'users'),
            ('posts-1',    'posts'),
            ('profiles-1', 'profiles'),
            ('blocking-1', 'blocking')
         ) AS e(project_key, domain)
    LEFT JOIN public.infrastructure_projects p
      ON p.project_key = e.project_key
     AND p.domain = e.domain
   GROUP BY e.project_key, e.domain
   ORDER BY e.project_key;

  DO $$
  DECLARE
    v_count integer;
  BEGIN
    UPDATE public.infrastructure_projects
       SET responsibility = 'users',
           operation_types = ARRAY['read','write','sync','auth']::text[],
           read_destination = 'users-1',
           write_destination = 'users-1',
           partition_key = NULL
     WHERE project_key = 'users-1'
       AND domain = 'users';
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count <> 1 THEN
      RAISE EXCEPTION 'Expected exactly one users-1 update, got %', v_count;
    END IF;

    UPDATE public.infrastructure_projects
       SET responsibility = 'posts',
           operation_types = ARRAY['read','write','sync']::text[],
           read_destination = 'posts-1',
           write_destination = 'posts-1',
           partition_key = NULL
     WHERE project_key = 'posts-1'
       AND domain = 'posts';
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count <> 1 THEN
      RAISE EXCEPTION 'Expected exactly one posts-1 update, got %', v_count;
    END IF;

    UPDATE public.infrastructure_projects
       SET responsibility = 'profiles',
           operation_types = ARRAY['read','write','sync']::text[],
           read_destination = 'profiles-1',
           write_destination = 'profiles-1',
           partition_key = NULL
     WHERE project_key = 'profiles-1'
       AND domain = 'profiles';
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count <> 1 THEN
      RAISE EXCEPTION 'Expected exactly one profiles-1 update, got %', v_count;
    END IF;

    UPDATE public.infrastructure_projects
       SET responsibility = 'blocking',
           operation_types = ARRAY['read','write','sync']::text[],
           read_destination = 'blocking-1',
           write_destination = 'blocking-1',
           partition_key = NULL
     WHERE project_key = 'blocking-1'
       AND domain = 'blocking';
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count <> 1 THEN
      RAISE EXCEPTION 'Expected exactly one blocking-1 update, got %', v_count;
    END IF;
  END $$;

  -- Post-update value verification. This query must return exactly the four
  -- approved rows with the exact Phase 3B values. It does not select anon_key
  -- or any privileged column.
  SELECT project_key, domain, responsibility, operation_types,
         read_destination, write_destination, partition_key
    FROM public.infrastructure_projects_public
   WHERE project_key IN ('users-1','posts-1','profiles-1','blocking-1')
   ORDER BY project_key;

  DO $$
  DECLARE
    v_count bigint;
  BEGIN
    SELECT count(*)
      INTO v_count
      FROM (VALUES
              ('users-1',    'users',    'users',    ARRAY['read','write','sync','auth']::text[], 'users-1',    'users-1',    NULL::text),
              ('posts-1',    'posts',    'posts',    ARRAY['read','write','sync']::text[],       'posts-1',    'posts-1',    NULL::text),
              ('profiles-1', 'profiles', 'profiles', ARRAY['read','write','sync']::text[],       'profiles-1', 'profiles-1', NULL::text),
              ('blocking-1', 'blocking', 'blocking', ARRAY['read','write','sync']::text[],       'blocking-1', 'blocking-1', NULL::text)
           ) AS e(project_key, domain, responsibility, operation_types,
                  read_destination, write_destination, partition_key)
      JOIN public.infrastructure_projects_public p
        ON p.project_key = e.project_key
       AND p.domain = e.domain
       AND p.responsibility = e.responsibility
       AND p.operation_types = e.operation_types
       AND p.read_destination = e.read_destination
       AND p.write_destination = e.write_destination
       AND p.partition_key IS NOT DISTINCT FROM e.partition_key;

    IF v_count <> 4 THEN
      RAISE EXCEPTION 'Post-update FAIL: expected 4 exact metadata rows, found %', v_count;
    END IF;

    SELECT count(*)
      INTO v_count
      FROM public.infrastructure_projects p
     WHERE p.project_key NOT IN ('users-1','posts-1','profiles-1','blocking-1')
       AND (
              p.responsibility IS NOT NULL
           OR p.operation_types <> '{}'::text[]
           OR p.read_destination IS NOT NULL
           OR p.write_destination IS NOT NULL
           OR p.partition_key IS NOT NULL
       );

    IF v_count <> 0 THEN
      RAISE EXCEPTION 'Post-update FAIL: % unexpected row(s) contain routing metadata', v_count;
    END IF;
  END $$;

COMMIT;
```
---

## 7. Step 5 — Post-update verification query

Run this read-only query after Step 4 commits. It must return exactly four rows with the values shown in §6. It selects no `anon_key` or privileged column.

```sql
SELECT project_key, domain, responsibility, operation_types,
       read_destination, write_destination, partition_key
  FROM public.infrastructure_projects_public
 WHERE project_key IN ('users-1','posts-1','profiles-1','blocking-1')
 ORDER BY project_key;
```

Expected rows:

- `users-1 / users / users / {read,write,sync,auth} / users-1 / users-1 / NULL`
- `posts-1 / posts / posts / {read,write,sync} / posts-1 / posts-1 / NULL`
- `profiles-1 / profiles / profiles / {read,write,sync} / profiles-1 / profiles-1 / NULL`
- `blocking-1 / blocking / blocking / {read,write,sync} / blocking-1 / blocking-1 / NULL`

Any missing row, extra row, different value, or duplicate identity means stop. The frontend should now resolve only these four confirmed metadata mappings through the extended view; every unresolved domain remains fail-closed.

---

## 8. Step 6 — Rollback (conditional; do not execute by default)

The following block is the exact unchanged Phase 2I Section 4 rollback SQL. It is included for preparation only and must not be run unless rollback is explicitly approved.

### When rollback is appropriate

- The forward migration did not produce a passing Section 3 result and the failure cannot be corrected safely.
- A post-migration smoke test or approved operational review shows an unacceptable regression caused by the five-column view change.
- A decision is made to return to the eight-column compatibility view before assigning any routing metadata.

### Preconditions that must pass first

- The current state must be exactly the forward-contract 13-column state: exact definition, reloptions, owner, grants, comment, and no unexpected dependencies.
- No metadata value may exist on any row. The rollback SQL refuses to proceed if any row has a non-default value in any of the five columns.
- If the four Step 4 updates were applied, their values must first be exported and explicitly returned to defaults under a separate human-approved decision. This runbook does not automatically reverse them because doing so could also destroy independently approved data changes.
- No dependent views, materialized views, rules, triggers, routines, policies, indexes, or constraints may reference the five metadata columns. The SQL checks these conditions and aborts otherwise.

### What rollback restores

- The original eight-column active-only public view from migration 008, with exact column names, order, and types.
- `WITH (security_barrier = true)`, owner `postgres`, and non-grantable `SELECT` for `anon`/`authenticated` only.
- The exact migration-008 view comment.
- Removal of the five metadata columns and the three forward constraints.
- In-transaction verification that unrelated base-table column ACLs are unchanged.

### What rollback does not restore

- Any metadata values; it refuses to run while they exist.
- Independently approved data changes, later schema changes, objects created after the migration, or unknown grants/comments. It refuses many such states rather than guessing how to restore them.
- Any settings, buckets, policies, Edge Functions, or application data outside the two named relations.
- Remote success; nothing in this document has been executed.

### Why no CASCADE

PostgreSQL cannot remove view columns with `CREATE OR REPLACE VIEW`, so rollback must drop and recreate the view. `CASCADE` is deliberately not used: it could silently remove dependent views, rules, grants, or other objects and would hide exactly the state changes the safety contract requires a human to review. The SQL scans for dependencies first and then uses plain `DROP VIEW`.

```sql

================================================================================
SECTION 4 — COMPLETE ROLLBACK SQL (PRINT ONLY; NOT EXECUTED)
================================================================================
-----------------------------------------------------------------------
4. COMPLETE ROLLBACK SQL (PRINT ONLY; NOT EXECUTED)
-----------------------------------------------------------------------
-- WARNING: If any human-assigned metadata values exist, they WILL be lost when
-- the five columns are dropped. This rollback refuses to proceed if any
-- non-default metadata value is present. Export such values first.
--
-- PostgreSQL CREATE OR REPLACE VIEW cannot remove columns. Rollback therefore
-- uses DROP VIEW + CREATE VIEW. No cascading DDL is used. Execution stops if
-- dependencies, non-baseline grants, a changed comment, or metadata values
-- are detected.
--
-- Phase 2I verification of preserved correction: rollback now requires the
-- exact forward-contract post-migration comment and the exact known ACL state
-- before dropping the view. It rejects PUBLIC grants, grant options, and any
-- explicit grantee other than postgres/anon/authenticated, because DROP VIEW +
-- CREATE VIEW would otherwise silently discard those grants. The exact
-- migration-008 comment is restored.

BEGIN;
  SET LOCAL lock_timeout = '5s';
  SET LOCAL statement_timeout = '120s';

  DO $$
  DECLARE
    v_table               oid := to_regclass('public.infrastructure_projects');
    v_view                oid := to_regclass('public.infrastructure_projects_public');
    v_cols                text[];
    v_types               text[];
    v_def                 text;
    v_deps                text;
    v_comment             text;
    v_sources             oid[];
    v_source_names        text;
    v_routines            text;
    v_meta_cols           text[];
    v_meta_types          text[];
    v_meta_nulls          boolean[];
    v_meta_defaults       text[];
    v_ref_cols            text[];
    v_ref_types           text[];
    v_ref_nulls           boolean[];
    v_ref_defaults        text[];
    v_meta_attnums        smallint[];
    v_ref_relation        text;
    v_ref_expr            text;
    v_live_expr           text;
    v_test_value          text[];
    v_probe_rejected      boolean;
    v_ref_view            text;
    v_ref_def             text;
    v_live_reloptions     text[];
    v_ref_reloptions      text[];
    v_live_acl            text;
    v_ref_acl             text;
    v_grant_details       text;
    v_other_acls_before   jsonb;
    v_acl_baseline_relation text;
    v_expected_post_comment text :=
      'Restricted public view of active infrastructure projects. Exposes project_key, domain, project_url, anon_key, status, priority, region, health_status, responsibility, operation_types, read_destination, write_destination, partition_key. Privileged columns are never exposed.';
  BEGIN
    IF v_table IS NULL THEN
      RAISE EXCEPTION 'Refusing rollback: public.infrastructure_projects does not exist';
    END IF;

    IF v_view IS NULL THEN
      RAISE EXCEPTION 'Refusing rollback: public.infrastructure_projects_public does not exist';
    END IF;

    -- Hold both relations stable from this point through destructive DDL so
    -- the checked state cannot change between verification and DROP/ALTER.
    LOCK TABLE public.infrastructure_projects,
               public.infrastructure_projects_public IN ACCESS EXCLUSIVE MODE;

    IF pg_get_userbyid((SELECT relowner FROM pg_class WHERE oid = v_table)) <> 'postgres' THEN
      RAISE EXCEPTION 'Refusing rollback: base table owner is not postgres';
    END IF;

    IF pg_get_userbyid((SELECT relowner FROM pg_class WHERE oid = v_view)) <> 'postgres' THEN
      RAISE EXCEPTION 'Refusing rollback: view owner is not postgres';
    END IF;

    -- Preserve only the exact comment set by the forward migration contract.
    v_comment := obj_description(v_view, 'pg_class');
    IF v_comment IS DISTINCT FROM v_expected_post_comment THEN
      RAISE EXCEPTION 'Refusing rollback: view comment is not the exact forward-contract comment; capture it manually before rollback';
    END IF;

    -- Preserve only the exact known ACL state. DROP VIEW discards relacl;
    -- unknown grants cannot be restored safely without explicit capture.
    IF EXISTS (
      SELECT 1
        FROM aclexplode((SELECT relacl FROM pg_class WHERE oid = v_view)) x
       WHERE CASE
               WHEN x.grantee = 0 THEN true
               WHEN x.grantee::regrole::text IN ('anon','authenticated')
                 THEN (x.privilege_type <> 'SELECT' OR x.is_grantable)
               WHEN x.grantee::regrole::text NOT IN ('postgres','anon','authenticated')
                 THEN true
               ELSE false
             END
    ) THEN
      RAISE EXCEPTION 'Refusing rollback: view ACL is not exactly owner postgres plus non-grantable SELECT for anon/authenticated';
    END IF;

    IF NOT has_table_privilege('anon'::regrole::oid, v_view, 'SELECT')
       OR NOT has_table_privilege('authenticated'::regrole::oid, v_view, 'SELECT') THEN
      RAISE EXCEPTION 'Refusing rollback: anon/authenticated do not both have SELECT on the view';
    END IF;

    SELECT string_agg(
             format('%I:%s:%s%s',
                    a.attname,
                    CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE x.grantee::regrole::text END,
                    x.privilege_type,
                    CASE WHEN x.is_grantable THEN ':GRANT_OPTION' ELSE '' END),
             ', ' ORDER BY a.attname, x.privilege_type)
      INTO v_grant_details
      FROM pg_attribute a
      CROSS JOIN LATERAL aclexplode(a.attacl) x
     WHERE a.attrelid = v_view
       AND a.attnum > 0
       AND NOT a.attisdropped;

    IF v_grant_details IS NOT NULL THEN
      RAISE EXCEPTION 'Refusing rollback: explicit column ACLs on the public view would be discarded by DROP VIEW: %', v_grant_details;
    END IF;

    IF EXISTS (
      SELECT 1
        FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS p(priv)
        CROSS JOIN unnest(ARRAY['anon','authenticated']) AS r(role)
       WHERE has_table_privilege(r.role::regrole::oid, v_table, p.priv)
    ) THEN
      RAISE EXCEPTION 'Refusing rollback: anon/authenticated have a privilege on the base table';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM pg_attribute a
        CROSS JOIN LATERAL aclexplode(a.attacl) x
       WHERE a.attrelid = v_table
         AND a.attnum > 0
         AND NOT a.attisdropped
         AND CASE
               WHEN x.grantee = 0 THEN true
               WHEN x.grantee::regrole::text IN ('anon','authenticated') THEN true
               ELSE pg_has_role('anon'::regrole::oid, x.grantee, 'MEMBER')
                    OR pg_has_role('authenticated'::regrole::oid, x.grantee, 'MEMBER')
             END
    ) THEN
      RAISE EXCEPTION 'Refusing rollback: anon/authenticated have column-level privileges on the base table';
    END IF;

    SELECT string_agg(
             format('%I:%s:%s%s',
                    a.attname,
                    CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE x.grantee::regrole::text END,
                    x.privilege_type,
                    CASE WHEN x.is_grantable THEN ':GRANT_OPTION' ELSE '' END),
             ', ' ORDER BY a.attname, x.privilege_type)
      INTO v_grant_details
      FROM pg_attribute a
      CROSS JOIN LATERAL aclexplode(a.attacl) x
     WHERE a.attrelid = v_table
       AND a.attnum > 0
       AND NOT a.attisdropped
       AND a.attname = ANY(ARRAY[
             'responsibility','operation_types','read_destination',
             'write_destination','partition_key'
           ]::text[]);

    IF v_grant_details IS NOT NULL THEN
      RAISE EXCEPTION 'Refusing rollback: explicit ACLs on metadata columns would be discarded by DROP COLUMN: %', v_grant_details;
    END IF;

    -- Require the exact 13-column post-migration shape before dropping.
    SELECT array_agg(a.attname ORDER BY a.attnum),
           array_agg(format_type(a.atttypid, a.atttypmod) ORDER BY a.attnum)
      INTO v_cols, v_types
      FROM pg_attribute a
     WHERE a.attrelid = v_view
       AND a.attnum > 0
       AND NOT a.attisdropped;

    IF v_cols IS DISTINCT FROM ARRAY[
         'project_key','domain','project_url','anon_key',
         'status','priority','region','health_status',
         'responsibility','operation_types','read_destination',
         'write_destination','partition_key'
       ]::text[]
       OR
       v_types IS DISTINCT FROM ARRAY[
         'text','text','text','text','text','integer','text','text',
         'text','text[]','text','text','text'
       ]::text[] THEN
      RAISE EXCEPTION 'Refusing rollback: view is not the expected 13-column shape. names=%, types=%', v_cols, v_types;
    END IF;

    -- Verify the current view source from the catalog, not from rendered SQL.
    SELECT array_agg(s.refobjid ORDER BY s.refobjid),
           string_agg(format('%I.%I', n.nspname, c.relname), ', ' ORDER BY n.nspname, c.relname)
      INTO v_sources, v_source_names
      FROM (
        SELECT DISTINCT d.refobjid
          FROM pg_depend d
          JOIN pg_rewrite r
            ON r.oid = d.objid
           AND r.ev_class = v_view
           AND r.rulename = '_RETURN'
         WHERE d.classid = 'pg_rewrite'::regclass
           AND d.refclassid = 'pg_class'::regclass
           AND d.deptype = 'n'
           AND d.refobjid <> v_view
      ) s
      JOIN pg_class c ON c.oid = s.refobjid
      JOIN pg_namespace n ON n.oid = c.relnamespace;

    IF v_sources IS DISTINCT FROM ARRAY[v_table]::oid[] THEN
      RAISE EXCEPTION 'Refusing rollback: view source relations are not exactly public.infrastructure_projects. sources=%', v_source_names;
    END IF;

    -- H-03: re-verify the remaining post-migration view properties before
    -- DROP VIEW using a server-deparsed canonical reference view. A canonical
    -- pg_get_viewdef() comparison proves the active-only filter and that only
    -- the expected 13 source columns are exposed; it is not a substring test.
    -- The reference view is session-local and is dropped before any
    -- dependency scan or destructive DDL.
    v_def := pg_get_viewdef(v_view, true);
    v_ref_view := 'pg_temp.' || quote_ident('tone_2i_reference_view_' || txid_current()::text);
    EXECUTE format(
      'CREATE TEMP VIEW %s WITH (security_barrier = true) AS '
      'SELECT p.project_key, p.domain, p.project_url, p.anon_key, '
      'p.status, p.priority, p.region, p.health_status, '
      'p.responsibility, p.operation_types, p.read_destination, '
      'p.write_destination, p.partition_key '
      'FROM public.infrastructure_projects p '
      'WHERE p.status = ''active''', v_ref_view);
    EXECUTE format('GRANT SELECT ON %s TO anon, authenticated', v_ref_view);

    SELECT pg_get_viewdef(v_ref_view::regclass, true)
      INTO v_ref_def;

    IF v_def IS DISTINCT FROM v_ref_def THEN
      RAISE EXCEPTION 'Refusing rollback: public view definition differs from the exact forward 13-column definition. live=%, expected=%', v_def, v_ref_def;
    END IF;

    SELECT c.reloptions
      INTO v_live_reloptions
      FROM pg_class c
     WHERE c.oid = v_view;
    SELECT c.reloptions
      INTO v_ref_reloptions
      FROM pg_class c
     WHERE c.oid = v_ref_view::regclass;

    IF v_live_reloptions IS DISTINCT FROM v_ref_reloptions
       OR COALESCE(v_live_reloptions @> ARRAY['security_barrier=true']::text[], false) IS NOT TRUE
       OR COALESCE(v_live_reloptions @> ARRAY['security_invoker=true']::text[], false) IS TRUE THEN
      RAISE EXCEPTION 'Refusing rollback: public view reloptions differ from canonical reference. live=%, expected=%', v_live_reloptions, v_ref_reloptions;
    END IF;

    -- Compare the complete relacl representation, including grantor, rather
    -- than relying only on privilege predicates. The reference view carries
    -- the exact owner-plus-two-SELECT-grants ACL state.
    SELECT string_agg(
             format('%s:%s:%s:%s',
                    CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE x.grantee::regrole::text END,
                    CASE WHEN x.grantor = 0 THEN 'PUBLIC' ELSE x.grantor::regrole::text END,
                    x.privilege_type,
                    x.is_grantable::text),
             ', ' ORDER BY x.grantee, x.grantor, x.privilege_type, x.is_grantable)
      INTO v_live_acl
      FROM aclexplode((SELECT relacl FROM pg_class WHERE oid = v_view)) x;

    SELECT string_agg(
             format('%s:%s:%s:%s',
                    CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE x.grantee::regrole::text END,
                    CASE WHEN x.grantor = 0 THEN 'PUBLIC' ELSE x.grantor::regrole::text END,
                    x.privilege_type,
                    x.is_grantable::text),
             ', ' ORDER BY x.grantee, x.grantor, x.privilege_type, x.is_grantable)
      INTO v_ref_acl
      FROM aclexplode((SELECT relacl FROM pg_class WHERE oid = v_ref_view::regclass)) x;

    IF v_live_acl IS DISTINCT FROM v_ref_acl THEN
      RAISE EXCEPTION 'Refusing rollback: public view ACL state differs from the exact expected state. live=%, expected=%', v_live_acl, v_ref_acl;
    END IF;

    EXECUTE format('DROP VIEW %s', v_ref_view);

    -- Retain conservative name checks as an additional failsafe; the canonical
    -- viewdef comparison above is the authoritative structural check.
    IF v_def !~* 'where[[:space:]]+.*status[[:space:]]*=[[:space:]]*''active''' THEN
      RAISE EXCEPTION 'Refusing rollback: public view is not active-only';
    END IF;

    IF v_def ~* 'service_key|jwt_secret|api_secret|management_token|management_pat' THEN
      RAISE EXCEPTION 'Refusing rollback: public view definition mentions a privileged column';
    END IF;

    IF COALESCE((SELECT reloptions @> ARRAY['security_barrier=true']::text[] FROM pg_class WHERE oid = v_view), false) IS NOT TRUE THEN
      RAISE EXCEPTION 'Refusing rollback: public view does not have security_barrier=true';
    END IF;

    -- No dependent views/materialized views/rules/triggers on the public view.
    SELECT string_agg(format('%I.%I (%s)', n.nspname, c.relname, c.relkind), ', ')
      INTO v_deps
      FROM (
        SELECT DISTINCT r.ev_class AS relid
          FROM pg_depend d
          JOIN pg_rewrite r
            ON r.oid = d.objid
           AND d.classid = 'pg_rewrite'::regclass
         WHERE d.refobjid = v_view
           AND d.refclassid = 'pg_class'::regclass
           AND r.ev_class <> v_view
      ) x
      JOIN pg_class c ON c.oid = x.relid
      JOIN pg_namespace n ON n.oid = c.relnamespace;

    IF v_deps IS NOT NULL THEN
      RAISE EXCEPTION 'Refusing rollback: dependent views/materialized views/rules on public view: %', v_deps;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = v_view AND NOT tgisinternal) THEN
      RAISE EXCEPTION 'Refusing rollback: trigger exists on public view';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_rewrite WHERE ev_class = v_view AND rulename <> '_RETURN') THEN
      RAISE EXCEPTION 'Refusing rollback: non-default rule exists on public view';
    END IF;

    -- pg_depend tracks parse-tree dependencies for views/rules, but not
    -- textual references inside PL/pgSQL function bodies.
    SELECT string_agg(format('%I.%I', n.nspname, p.proname), ', ')
      INTO v_routines
      FROM (
        SELECT oid, proname, pronamespace
          FROM pg_proc
         WHERE prokind IN ('f', 'p')
      OFFSET 0
      ) p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE pg_get_functiondef(p.oid) ILIKE '%infrastructure_projects_public%';

    IF v_routines IS NOT NULL THEN
      RAISE EXCEPTION 'Refusing rollback: routines textually reference public view: %', v_routines;
    END IF;

    -- No other object may depend directly on the five metadata columns.
    SELECT string_agg(format('%I.%I (%s)', n.nspname, c.relname, c.relkind), ', ')
      INTO v_deps
      FROM (
        SELECT DISTINCT r.ev_class AS relid
          FROM pg_depend d
          JOIN pg_rewrite r
            ON r.oid = d.objid
           AND d.classid = 'pg_rewrite'::regclass
          JOIN pg_attribute a
            ON a.attrelid = d.refobjid
           AND a.attnum = d.refobjsubid
         WHERE d.refobjid = v_table
           AND d.refclassid = 'pg_class'::regclass
           AND a.attname = ANY(ARRAY[
                 'responsibility','operation_types','read_destination',
                 'write_destination','partition_key'
               ]::text[])
           AND r.ev_class <> v_view
      ) x
      JOIN pg_class c ON c.oid = x.relid
      JOIN pg_namespace n ON n.oid = c.relnamespace;

    IF v_deps IS NOT NULL THEN
      RAISE EXCEPTION 'Refusing rollback: dependent objects on metadata columns: %', v_deps;
    END IF;

    -- Build a session-local reference carrying the exact forward definitions.
    -- This lets PostgreSQL itself deparse the intended expression/defaults on
    -- the same server version, avoiding hand-written substring assumptions.
    v_ref_relation := 'pg_temp.' || quote_ident('tone_2i_reference_' || txid_current()::text);
    EXECUTE format(
      'CREATE TEMP TABLE %s ('
      'responsibility text, '
      'operation_types text[] NOT NULL DEFAULT ''{}''::text[], '
      'read_destination text, '
      'write_destination text, '
      'partition_key text, '
      'CONSTRAINT tone_2i_reference_operation_types_check CHECK ('
      'operation_types IS NOT NULL '
      'AND operation_types <@ ARRAY[''read'',''write'',''sync'',''auth'']::text[] '
      'AND array_position(operation_types, NULL::text) IS NULL'
      ')) ON COMMIT DROP',
      v_ref_relation);

    SELECT array_agg(a.attname ORDER BY a.attnum),
           array_agg(format_type(a.atttypid, a.atttypmod) ORDER BY a.attnum),
           array_agg(a.attnotnull ORDER BY a.attnum),
           array_agg(COALESCE(pg_get_expr(d.adbin, d.adrelid), '<NO DEFAULT>') ORDER BY a.attnum)
      INTO v_ref_cols, v_ref_types, v_ref_nulls, v_ref_defaults
      FROM pg_attribute a
      LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
     WHERE a.attrelid = v_ref_relation::regclass
       AND a.attnum > 0
       AND NOT a.attisdropped;

    SELECT array_agg(a.attname ORDER BY a.attnum),
           array_agg(format_type(a.atttypid, a.atttypmod) ORDER BY a.attnum),
           array_agg(a.attnotnull ORDER BY a.attnum),
           array_agg(COALESCE(pg_get_expr(d.adbin, d.adrelid), '<NO DEFAULT>') ORDER BY a.attnum),
           array_agg(a.attnum ORDER BY a.attnum)
      INTO v_meta_cols, v_meta_types, v_meta_nulls, v_meta_defaults, v_meta_attnums
      FROM pg_attribute a
      LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
     WHERE a.attrelid = v_table
       AND a.attnum > 0
       AND NOT a.attisdropped
       AND a.attname = ANY(ARRAY[
             'responsibility','operation_types','read_destination',
             'write_destination','partition_key'
           ]::text[]);

    IF v_meta_cols IS DISTINCT FROM v_ref_cols
       OR v_meta_types IS DISTINCT FROM v_ref_types
       OR v_meta_nulls IS DISTINCT FROM v_ref_nulls
       OR v_meta_defaults IS DISTINCT FROM v_ref_defaults THEN
      RAISE EXCEPTION 'Refusing rollback: metadata columns differ from the exact forward definitions. names=%, types=%, not_null=%, defaults=%',
        v_meta_cols, v_meta_types, v_meta_nulls, v_meta_defaults;
    END IF;

    SELECT pg_get_expr(c.conbin, c.conrelid)
      INTO v_ref_expr
      FROM pg_constraint c
     WHERE c.conrelid = v_ref_relation::regclass
       AND c.conname = 'tone_2i_reference_operation_types_check';

    SELECT pg_get_expr(c.conbin, c.conrelid)
      INTO v_live_expr
      FROM pg_constraint c
     WHERE c.conrelid = v_table
       AND c.conname = 'infrastructure_projects_operation_types_check'
       AND c.contype = 'c'
       AND c.convalidated
       AND cardinality(c.conkey) = 1
       AND (SELECT a.attname
              FROM pg_attribute a
             WHERE a.attrelid = c.conrelid
               AND a.attnum = c.conkey[1]) = 'operation_types';

    IF v_live_expr IS NULL OR v_ref_expr IS NULL OR v_live_expr IS DISTINCT FROM v_ref_expr THEN
      RAISE EXCEPTION 'Refusing rollback: operation_types CHECK is missing or semantically changed; canonical deparse mismatch';
    END IF;

    -- Functional probes use independent one-row-per-value test sets. Each
    -- PL/pgSQL loop variable is a text[] scalar, so differently sized arrays
    -- are never assembled into a rectangular multidimensional array. Accepted
    -- probes convert only expected constraint violations into FAIL; unexpected
    -- errors propagate. Rejection probes set a flag only on expected
    -- check_violation or not_null_violation and raise their own FAIL outside the
    -- exception handler, so a test failure cannot be suppressed.
    FOR v_test_value IN
      VALUES
        ('{}'::text[]),
        (ARRAY['read','write','sync','auth']::text[]),
        (ARRAY['read','read']::text[])
    LOOP
      BEGIN
        EXECUTE format('INSERT INTO %s (operation_types) VALUES ($1)', v_ref_relation) USING v_test_value;
      EXCEPTION WHEN check_violation OR not_null_violation THEN
        RAISE EXCEPTION 'Refusing rollback: reference CHECK rejected an allowed value %', v_test_value;
      END;
    END LOOP;

    FOR v_test_value IN
      VALUES
        (ARRAY['admin']::text[]),
        (ARRAY['read',NULL]::text[]),
        (NULL::text[])
    LOOP
      v_probe_rejected := false;
      BEGIN
        EXECUTE format('INSERT INTO %s (operation_types) VALUES ($1)', v_ref_relation) USING v_test_value;
      EXCEPTION WHEN check_violation OR not_null_violation THEN
        v_probe_rejected := true;
      END;

      IF NOT v_probe_rejected THEN
        RAISE EXCEPTION 'Refusing rollback: reference CHECK accepted a forbidden value %', v_test_value;
      END IF;
    END LOOP;

    IF NOT EXISTS (
      SELECT 1
        FROM pg_constraint c
       WHERE c.conrelid = v_table
         AND c.conname = 'infrastructure_projects_read_destination_fkey'
         AND c.contype = 'f'
         AND c.convalidated
         AND c.confrelid = v_table
         AND cardinality(c.conkey) = 1
         AND cardinality(c.confkey) = 1
         AND c.conkey = ARRAY[(SELECT a.attnum FROM pg_attribute a
                                WHERE a.attrelid = v_table
                                  AND a.attname = 'read_destination')]::smallint[]
         AND c.confkey = ARRAY[(SELECT a.attnum FROM pg_attribute a
                                 WHERE a.attrelid = v_table
                                   AND a.attname = 'project_key')]::smallint[]
         AND c.confupdtype = 'c'
         AND c.confdeltype = 'r'
         AND c.confmatchtype = 's'
         AND NOT c.condeferrable
         AND NOT c.condeferred
    ) THEN
      RAISE EXCEPTION 'Refusing rollback: read_destination self-FK is missing or not the exact expected semantics';
    END IF;

    IF NOT EXISTS (
      SELECT 1
        FROM pg_constraint c
       WHERE c.conrelid = v_table
         AND c.conname = 'infrastructure_projects_write_destination_fkey'
         AND c.contype = 'f'
         AND c.convalidated
         AND c.confrelid = v_table
         AND cardinality(c.conkey) = 1
         AND cardinality(c.confkey) = 1
         AND c.conkey = ARRAY[(SELECT a.attnum FROM pg_attribute a
                                WHERE a.attrelid = v_table
                                  AND a.attname = 'write_destination')]::smallint[]
         AND c.confkey = ARRAY[(SELECT a.attnum FROM pg_attribute a
                                 WHERE a.attrelid = v_table
                                   AND a.attname = 'project_key')]::smallint[]
         AND c.confupdtype = 'c'
         AND c.confdeltype = 'r'
         AND c.confmatchtype = 's'
         AND NOT c.condeferrable
         AND NOT c.condeferred
    ) THEN
      RAISE EXCEPTION 'Refusing rollback: write_destination self-FK is missing or not the exact expected semantics';
    END IF;

    -- Conservative additional dependency review before any destructive DDL.
    SELECT string_agg(DISTINCT 'trigger:' || t.tgname, ', ')
      INTO v_deps
      FROM pg_trigger t
     WHERE t.tgrelid = v_table
       AND t.tgattr::smallint[] && COALESCE(v_meta_attnums, '{}'::smallint[]);
    IF v_deps IS NOT NULL THEN
      RAISE EXCEPTION 'Refusing rollback: base-table triggers use metadata columns: %', v_deps;
    END IF;

    SELECT string_agg(DISTINCT format('%I.%I', n.nspname, p.proname), ', ')
      INTO v_deps
      FROM pg_trigger t
      JOIN pg_proc p ON p.oid = t.tgfoid
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE t.tgrelid = v_table
       AND pg_get_functiondef(p.oid) ~* '(^|[^[:alnum:]_])(responsibility|operation_types|read_destination|write_destination|partition_key)([^[:alnum:]_]|$)';
    IF v_deps IS NOT NULL THEN
      RAISE EXCEPTION 'Refusing rollback: trigger functions textually reference metadata columns: %', v_deps;
    END IF;

    SELECT string_agg(DISTINCT 'policy:' || pol.polname, ', ')
      INTO v_deps
      FROM pg_policy pol
     WHERE pol.polrelid = v_table
       AND (
         COALESCE(pg_get_expr(pol.polqual, pol.polrelid), '') ~* '(^|[^[:alnum:]_])(responsibility|operation_types|read_destination|write_destination|partition_key)([^[:alnum:]_]|$)'
         OR COALESCE(pg_get_expr(pol.polwithcheck, pol.polrelid), '') ~* '(^|[^[:alnum:]_])(responsibility|operation_types|read_destination|write_destination|partition_key)([^[:alnum:]_]|$)'
       );
    IF v_deps IS NOT NULL THEN
      RAISE EXCEPTION 'Refusing rollback: RLS policies reference metadata columns: %', v_deps;
    END IF;

    SELECT string_agg(DISTINCT format('dependency:%s:%s:%s', d.classid::regclass, d.objid, d.deptype), ', ')
      INTO v_deps
      FROM pg_depend d
     WHERE d.refclassid = 'pg_class'::regclass
       AND d.refobjid = v_table
       AND d.refobjsubid = ANY(COALESCE(v_meta_attnums, '{}'::smallint[]))
       AND d.classid <> 'pg_attrdef'::regclass
       AND NOT (
         d.classid = 'pg_constraint'::regclass
         AND d.objid IN (
           SELECT oid FROM pg_constraint
            WHERE conrelid = v_table
              AND conname = ANY(ARRAY[
                    'infrastructure_projects_operation_types_check',
                    'infrastructure_projects_read_destination_fkey',
                    'infrastructure_projects_write_destination_fkey'
                  ]::text[])))
       AND NOT (
         d.classid = 'pg_rewrite'::regclass
         AND d.objid IN (SELECT oid FROM pg_rewrite WHERE ev_class = v_view));
    IF v_deps IS NOT NULL THEN
      RAISE EXCEPTION 'Refusing rollback: non-whitelisted dependencies on metadata columns: %', v_deps;
    END IF;

    -- Record ACLs on base-table columns unrelated to the five metadata columns
    -- so rollback verification can prove they were neither dropped nor changed.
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
      INTO v_other_acls_before
      FROM pg_attribute a
      CROSS JOIN LATERAL aclexplode(a.attacl) x
     WHERE a.attrelid = v_table
       AND a.attnum > 0
       AND NOT a.attisdropped
       AND a.attname <> ALL(ARRAY[
             'responsibility','operation_types','read_destination',
             'write_destination','partition_key'
           ]::text[]);

    v_acl_baseline_relation := 'pg_temp.' || quote_ident('tone_2i_acl_baseline_' || txid_current()::text);
    EXECUTE format('CREATE TEMP TABLE %s (other_acls jsonb) ON COMMIT DROP', v_acl_baseline_relation);
    EXECUTE format('INSERT INTO %s (other_acls) VALUES ($1)', v_acl_baseline_relation) USING v_other_acls_before;

    IF EXISTS (
      SELECT 1
        FROM pg_constraint c
       WHERE c.conrelid = v_table
         AND c.conname <> ALL(ARRAY[
               'infrastructure_projects_operation_types_check',
               'infrastructure_projects_read_destination_fkey',
               'infrastructure_projects_write_destination_fkey'
             ]::text[])
         AND (c.conkey && v_meta_attnums
          OR COALESCE(c.confkey, '{}'::smallint[]) && v_meta_attnums)
    ) THEN
      RAISE EXCEPTION 'Refusing rollback: unexpected constraint depends on a metadata column';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM pg_index i
        JOIN pg_class idx ON idx.oid = i.indexrelid
       WHERE i.indrelid = v_table
         AND pg_get_indexdef(idx.oid) ~* '(responsibility|operation_types|read_destination|write_destination|partition_key)'
    ) THEN
      RAISE EXCEPTION 'Refusing rollback: unexpected index depends on a metadata column';
    END IF;

    -- Refuse to discard human-assigned routing metadata.
    IF EXISTS (
      SELECT 1
        FROM public.infrastructure_projects
       WHERE responsibility IS NOT NULL
          OR operation_types <> '{}'::text[]
          OR read_destination IS NOT NULL
          OR write_destination IS NOT NULL
          OR partition_key IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Refusing rollback: metadata values detected; export them before dropping columns';
    END IF;
  END $$;

 -- DROP VIEW, not CREATE OR REPLACE VIEW: the appended columns must be removed.
  -- No cascading DDL is used anywhere in this rollback.
  DROP VIEW public.infrastructure_projects_public;

  ALTER TABLE public.infrastructure_projects
    DROP CONSTRAINT IF EXISTS infrastructure_projects_write_destination_fkey,
    DROP CONSTRAINT IF EXISTS infrastructure_projects_read_destination_fkey,
    DROP CONSTRAINT IF EXISTS infrastructure_projects_operation_types_check;

  -- No DROP INDEX statements: the approved forward migration introduced no
  -- indexes. Only indexes introduced by this migration may be removed here.

  ALTER TABLE public.infrastructure_projects
    DROP COLUMN IF EXISTS partition_key,
    DROP COLUMN IF EXISTS write_destination,
    DROP COLUMN IF EXISTS read_destination,
    DROP COLUMN IF EXISTS operation_types,
    DROP COLUMN IF EXISTS responsibility;

  -- Recreate the original eight-column active-only view from migration 008.
  CREATE VIEW public.infrastructure_projects_public
    WITH (security_barrier = true)
  AS
  SELECT
    p.project_key,
    p.domain,
    p.project_url,
    p.anon_key,
    p.status,
    p.priority,
    p.region,
    p.health_status
  FROM public.infrastructure_projects p
  WHERE p.status = 'active';

  ALTER VIEW public.infrastructure_projects_public OWNER TO postgres;

  REVOKE ALL ON public.infrastructure_projects FROM anon, authenticated;
  REVOKE ALL ON public.infrastructure_projects_public FROM anon, authenticated;
  GRANT SELECT ON public.infrastructure_projects_public TO anon, authenticated;

  -- Exact comment from gateway/migrations/008_infrastructure_projects_public_view.sql.
  COMMENT ON VIEW public.infrastructure_projects_public IS
    'Restricted public view of active infrastructure projects. Exposes only
  project_key, domain, project_url, anon_key, status, priority, region,
  health_status. service_key, jwt_secret and other privileged columns are
  never exposed. Frontend uses this view for domain-project configuration
  discovery. Deploy only with explicit approval.';

  DO $$
  DECLARE
    v_cols          text[];
    v_types         text[];
    v_def           text;
    v_sources       oid[];
    v_source_names  text;
    v_comment       text;
    v_grant_details text;
    v_other_acls_before jsonb;
    v_other_acls_after jsonb;
    v_acl_baseline_relation text;
    v_ref_view            text;
    v_ref_def             text;
    v_live_reloptions     text[];
    v_ref_reloptions      text[];
    v_live_acl            text;
    v_ref_acl             text;
    v_original_comment text :=
      'Restricted public view of active infrastructure projects. Exposes only
  project_key, domain, project_url, anon_key, status, priority, region,
  health_status. service_key, jwt_secret and other privileged columns are
  never exposed. Frontend uses this view for domain-project configuration
  discovery. Deploy only with explicit approval.';
  BEGIN
    SELECT array_agg(a.attname ORDER BY a.attnum),
           array_agg(format_type(a.atttypid, a.atttypmod) ORDER BY a.attnum)
      INTO v_cols, v_types
      FROM pg_attribute a
     WHERE a.attrelid = 'public.infrastructure_projects_public'::regclass
       AND a.attnum > 0
       AND NOT a.attisdropped;

    IF v_cols IS DISTINCT FROM ARRAY[
         'project_key','domain','project_url','anon_key',
         'status','priority','region','health_status'
       ]::text[]
       OR
       v_types IS DISTINCT FROM ARRAY[
         'text','text','text','text','text','integer','text','text'
       ]::text[] THEN
      RAISE EXCEPTION 'Rollback verification FAIL: final view shape is not the original 8 columns';
    END IF;

    SELECT array_agg(s.refobjid ORDER BY s.refobjid),
           string_agg(format('%I.%I', n.nspname, c.relname), ', ' ORDER BY n.nspname, c.relname)
      INTO v_sources, v_source_names
      FROM (
        SELECT DISTINCT d.refobjid
          FROM pg_depend d
          JOIN pg_rewrite r
            ON r.oid = d.objid
           AND r.ev_class = 'public.infrastructure_projects_public'::regclass
           AND r.rulename = '_RETURN'
         WHERE d.classid = 'pg_rewrite'::regclass
           AND d.refclassid = 'pg_class'::regclass
           AND d.deptype = 'n'
           AND d.refobjid <> 'public.infrastructure_projects_public'::regclass
      ) s
      JOIN pg_class c ON c.oid = s.refobjid
      JOIN pg_namespace n ON n.oid = c.relnamespace;

    IF v_sources IS DISTINCT FROM ARRAY['public.infrastructure_projects'::regclass]::oid[] THEN
      RAISE EXCEPTION 'Rollback verification FAIL: view source relations are not exactly public.infrastructure_projects. sources=%', v_source_names;
    END IF;

    v_def := pg_get_viewdef('public.infrastructure_projects_public'::regclass, true);

    -- Compare the recreated view to a server-deparsed canonical reference
    -- for the migration-008 eight-column definition and exact ACL state.
    v_ref_view := 'pg_temp.' || quote_ident('tone_2i_reference_view_' || txid_current()::text);
    EXECUTE format(
      'CREATE TEMP VIEW %s WITH (security_barrier = true) AS '
      'SELECT p.project_key, p.domain, p.project_url, p.anon_key, '
      'p.status, p.priority, p.region, p.health_status '
      'FROM public.infrastructure_projects p '
      'WHERE p.status = ''active''', v_ref_view);
    EXECUTE format('GRANT SELECT ON %s TO anon, authenticated', v_ref_view);

    SELECT pg_get_viewdef(v_ref_view::regclass, true)
      INTO v_ref_def;

    IF v_def IS DISTINCT FROM v_ref_def THEN
      RAISE EXCEPTION 'Rollback verification FAIL: final view definition differs from canonical migration-008 definition. live=%, expected=%', v_def, v_ref_def;
    END IF;

    SELECT c.reloptions
      INTO v_live_reloptions
      FROM pg_class c
     WHERE c.oid = 'public.infrastructure_projects_public'::regclass;
    SELECT c.reloptions
      INTO v_ref_reloptions
      FROM pg_class c
     WHERE c.oid = v_ref_view::regclass;

    IF v_live_reloptions IS DISTINCT FROM v_ref_reloptions
       OR COALESCE(v_live_reloptions @> ARRAY['security_barrier=true']::text[], false) IS NOT TRUE
       OR COALESCE(v_live_reloptions @> ARRAY['security_invoker=true']::text[], false) IS TRUE THEN
      RAISE EXCEPTION 'Rollback verification FAIL: final view reloptions differ from canonical reference. live=%, expected=%', v_live_reloptions, v_ref_reloptions;
    END IF;

    SELECT string_agg(
             format('%s:%s:%s:%s',
                    CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE x.grantee::regrole::text END,
                    CASE WHEN x.grantor = 0 THEN 'PUBLIC' ELSE x.grantor::regrole::text END,
                    x.privilege_type,
                    x.is_grantable::text),
             ', ' ORDER BY x.grantee, x.grantor, x.privilege_type, x.is_grantable)
      INTO v_live_acl
      FROM aclexplode((SELECT relacl
                         FROM pg_class
                        WHERE oid = 'public.infrastructure_projects_public'::regclass)) x;

    SELECT string_agg(
             format('%s:%s:%s:%s',
                    CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE x.grantee::regrole::text END,
                    CASE WHEN x.grantor = 0 THEN 'PUBLIC' ELSE x.grantor::regrole::text END,
                    x.privilege_type,
                    x.is_grantable::text),
             ', ' ORDER BY x.grantee, x.grantor, x.privilege_type, x.is_grantable)
      INTO v_ref_acl
      FROM aclexplode((SELECT relacl FROM pg_class WHERE oid = v_ref_view::regclass)) x;

    IF v_live_acl IS DISTINCT FROM v_ref_acl THEN
      RAISE EXCEPTION 'Rollback verification FAIL: final view ACL differs from canonical expected state. live=%, expected=%', v_live_acl, v_ref_acl;
    END IF;

    EXECUTE format('DROP VIEW %s', v_ref_view);

    IF v_def !~* 'where[[:space:]]+.*status[[:space:]]*=[[:space:]]*''active''' THEN
      RAISE EXCEPTION 'Rollback verification FAIL: active-only filter missing';
    END IF;

    IF v_def ~* 'service_key|jwt_secret|api_secret|management_token|management_pat' THEN
      RAISE EXCEPTION 'Rollback verification FAIL: view definition mentions a privileged column';
    END IF;

    IF COALESCE((SELECT reloptions @> ARRAY['security_barrier=true']::text[]
                   FROM pg_class
                  WHERE oid = 'public.infrastructure_projects_public'::regclass), false) IS NOT TRUE THEN
      RAISE EXCEPTION 'Rollback verification FAIL: security_barrier=true missing';
    END IF;

    IF pg_get_userbyid((SELECT relowner
                          FROM pg_class
                         WHERE oid = 'public.infrastructure_projects_public'::regclass)) <> 'postgres' THEN
      RAISE EXCEPTION 'Rollback verification FAIL: view owner is not postgres';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM aclexplode((SELECT relacl
                           FROM pg_class
                          WHERE oid = 'public.infrastructure_projects_public'::regclass)) x
       WHERE CASE
               WHEN x.grantee = 0 THEN true
               WHEN x.grantee::regrole::text IN ('anon','authenticated')
                 THEN (x.privilege_type <> 'SELECT' OR x.is_grantable)
               WHEN x.grantee::regrole::text NOT IN ('postgres','anon','authenticated')
                 THEN true
               ELSE false
             END
    ) THEN
      RAISE EXCEPTION 'Rollback verification FAIL: view ACL is not exactly owner postgres plus non-grantable SELECT for anon/authenticated';
    END IF;

    IF NOT has_table_privilege('anon'::regrole::oid,
                               'public.infrastructure_projects_public'::regclass, 'SELECT')
       OR NOT has_table_privilege('authenticated'::regrole::oid,
                                  'public.infrastructure_projects_public'::regclass, 'SELECT') THEN
      RAISE EXCEPTION 'Rollback verification FAIL: anon/authenticated do not both have SELECT on the view';
    END IF;

    SELECT string_agg(
             format('%I:%s:%s%s',
                    a.attname,
                    CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE x.grantee::regrole::text END,
                    x.privilege_type,
                    CASE WHEN x.is_grantable THEN ':GRANT_OPTION' ELSE '' END),
             ', ' ORDER BY a.attname, x.privilege_type)
      INTO v_grant_details
      FROM pg_attribute a
      CROSS JOIN LATERAL aclexplode(a.attacl) x
     WHERE a.attrelid = 'public.infrastructure_projects_public'::regclass
       AND a.attnum > 0
       AND NOT a.attisdropped;

    IF v_grant_details IS NOT NULL THEN
      RAISE EXCEPTION 'Rollback verification FAIL: explicit column ACLs exist on the recreated view: %', v_grant_details;
    END IF;

    IF EXISTS (
      SELECT 1
        FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS p(priv)
        CROSS JOIN unnest(ARRAY['anon','authenticated']) AS r(role)
       WHERE has_table_privilege(r.role::regrole::oid,
                                 'public.infrastructure_projects'::regclass, p.priv)
    ) THEN
      RAISE EXCEPTION 'Rollback verification FAIL: base table is accessible to a frontend role';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM pg_attribute a
        CROSS JOIN LATERAL aclexplode(a.attacl) x
       WHERE a.attrelid = 'public.infrastructure_projects'::regclass
         AND a.attnum > 0
         AND NOT a.attisdropped
         AND CASE
               WHEN x.grantee = 0 THEN true
               WHEN x.grantee::regrole::text IN ('anon','authenticated') THEN true
               ELSE pg_has_role('anon'::regrole::oid, x.grantee, 'MEMBER')
                    OR pg_has_role('authenticated'::regrole::oid, x.grantee, 'MEMBER')
             END
    ) THEN
      RAISE EXCEPTION 'Rollback verification FAIL: base table has column-level privileges for a frontend role';
    END IF;

    -- Prove that ACLs on base-table columns outside the five dropped columns
    -- are unchanged. The baseline temp table was created before destructive DDL.
    v_acl_baseline_relation := 'pg_temp.' || quote_ident('tone_2i_acl_baseline_' || txid_current()::text);
    EXECUTE format('SELECT other_acls FROM %s', v_acl_baseline_relation) INTO v_other_acls_before;
    v_other_acls_before := COALESCE(v_other_acls_before, '[]'::jsonb);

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
      INTO v_other_acls_after
      FROM pg_attribute a
      CROSS JOIN LATERAL aclexplode(a.attacl) x
     WHERE a.attrelid = 'public.infrastructure_projects'::regclass
       AND a.attnum > 0
       AND NOT a.attisdropped
       AND a.attname <> ALL(ARRAY[
             'responsibility','operation_types','read_destination',
             'write_destination','partition_key'
           ]::text[]);

    v_other_acls_after := COALESCE(v_other_acls_after, '[]'::jsonb);

    IF v_other_acls_after IS DISTINCT FROM v_other_acls_before THEN
      RAISE EXCEPTION 'Rollback verification FAIL: unrelated base-table column ACLs changed. before=%, after=%',
        v_other_acls_before, v_other_acls_after;
    END IF;

    v_comment := obj_description('public.infrastructure_projects_public'::regclass, 'pg_class');
    IF v_comment IS DISTINCT FROM v_original_comment THEN
      RAISE EXCEPTION 'Rollback verification FAIL: original migration-008 comment was not restored exactly';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM pg_attribute a
       WHERE a.attrelid = 'public.infrastructure_projects'::regclass
         AND a.attnum > 0
         AND NOT a.attisdropped
         AND a.attname = ANY(ARRAY[
               'responsibility','operation_types','read_destination',
               'write_destination','partition_key'
             ]::text[])
    ) THEN
      RAISE EXCEPTION 'Rollback verification FAIL: metadata columns were not removed';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM pg_constraint
       WHERE conrelid = 'public.infrastructure_projects'::regclass
         AND conname = ANY(ARRAY[
               'infrastructure_projects_operation_types_check',
               'infrastructure_projects_read_destination_fkey',
               'infrastructure_projects_write_destination_fkey'
             ]::text[])
    ) THEN
      RAISE EXCEPTION 'Rollback verification FAIL: forward constraints were not removed';
    END IF;
  END $$;

COMMIT;
```
---

## 9. Frontend compatibility verification (no Phase 3D code changes)

The current implementation is compatible with both the existing eight-column view and the extended 13-column view:

- `src/lib/supabase/registry.ts` selects the eight base fields first. On a missing-column error (`42703`/`PGRST204`) it falls back once per cache generation to `BASE_FIELDS`, remembers `schemaMode = 'base'`, and does not repeat the failed extended query on later cache misses. `refreshRegistry()` is the explicit re-detection boundary.
- `src/lib/supabase/types.ts` models the five metadata fields as optional, so the eight-column view remains valid.
- `src/lib/supabase/routing.ts` accepts a route only with an explicit approved `projectKey` or validated extended metadata. Priority and domain name alone never select a project; conflicting metadata, missing partition keys, and ambiguity fail closed.
- `src/lib/supabase/projects.ts` contains exactly four confirmed registry keys: `users-1`, `posts-1`, `profiles-1`, `blocking-1`. Supabase project refs are kept separate and used only as host identity checks.
- `src/lib/supabase/dataClient.ts` routes verified Storage buckets through `users-1` with expected host `ojdhztcetykgvrcwlwen`; private buckets use authenticated signed URLs. Realtime uses exact/narrow routes only; unsupported or broad-prefix channels fail closed.
- Unresolved domains (`media_library`, `trusted_devices`, `music`, `music_library`, `conversations`, `messages`, `message_reads`, `conversation_participants`, `groups`, `friends`, `editor_projects`, `report-evidence`, `stories`, `live_streams`, and the other matrix rows) remain fail-closed. No routing architecture change was made to force them to resolve.

Focused frontend verification result (local, mocked): `npx vitest run src/lib/supabase/__tests__/registry.test.ts src/lib/supabase/__tests__/routing.test.ts src/lib/supabase/__tests__/clientFactory.test.ts src/lib/supabase/__tests__/dataClientStorage.test.ts src/lib/supabase/__tests__/dataClientRealtime.test.ts src/__tests__/privateStorage.test.ts` — 6 files, 79 tests passed. No live Supabase behavior is claimed.

After the four metadata updates, re-run the application's registry/routing checks and confirm that only the four approved domains gain validated metadata routing. Do not treat offline Registry rows, bucket host findings, or unproven Realtime publications as approved metadata mappings.

---

## 10. Production preconditions still unresolved

The following are not resolved by this preparation and require human decision before or after activation:

- Approval of the four confirmed metadata updates in §6.
- The offline-row policy for `music`, `music_library`, `friendships`, `user_feedback`, `comment_reactions`, and `muted_users`.
- The `live_streams` vs `lives` row-name mismatch; no silent alias is approved.
- A reachable owner or safe verification path for `ogpgaelxuulfsdwgjmvj`.
- Storage bucket ownership/public-status approval where bucket findings conflict with earlier mappings; six buckets were not found live.
- Realtime publication proof for most channels, including `profile-changes` and `followed-hashtags-posts`; broad prefixes were removed and remain unapproved.
- RPC operation model for gateway-computed paths, cross-project `auth.uid()` calls, `get_or_create_dm`, and poll/group/music splits.
- A safe isolated Supabase test project. None was available in this Codespace; local PostgreSQL or mocks do not validate Supabase catalog behavior.

---

## 11. Restrictions observed

No SQL was executed. No migration was applied. No Registry row was updated. No RLS policy, Supabase setting, bucket, or project configuration was changed. No Edge Function was deployed. No secret was printed. No commit, push, or Vercel deployment was performed. Phase 2I remains unchanged with the hash shown at the top of this runbook.

All artifacts are saved inside the repository so they survive Codespaces closure.
