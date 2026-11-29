// Phase 3G-S: the authenticated owner must read their own About data through a
// no-argument Profiles RPC. These tests cover the browser adapter, the routed
// client boundary, the UI wiring, and the unexecuted SQL proposal. All values
// below are synthetic fixtures; no real profile value is reproduced.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  loadOwnerAboutFields,
  readOwnerAboutFieldsFromClient,
} from '@/api/profileAbout';
import {
  MY_PROFILE_ABOUT_READ_RPC,
  OWNER_ABOUT_FIELD_KEYS,
  OWNER_ABOUT_VISIBILITY_COLUMNS,
  PROFILE_VISIBILITY_OPTIONS,
  SECURE_ABOUT_OUTPUT_COLUMNS,
  SECURE_ABOUT_FIELD_READ_AVAILABLE,
  SECURE_OWNER_ABOUT_FIELD_READ_AVAILABLE,
  SECURE_VISITOR_ABOUT_FIELD_READ_AVAILABLE,
} from '@/lib/profileAboutPrivacy';

const SRC = resolve(__dirname, '..');
const SQL_PATH = resolve(
  __dirname,
  '..',
  '..',
  '..',
  'TONE_PHASE_3G_S_OWNER_PROFILE_ABOUT_READ_PROPOSAL.sql'
);
const OWNER_UUID = '33333333-3333-4333-8333-333333333333';
const OTHER_UUID = '44444444-4444-4444-8444-444444444444';

const UNAVAILABLE = {
  status: 'unavailable',
  fields: {},
  visibleFields: [],
  visibilitySettings: {},
};

const SYNTHETIC_VALUES: Record<string, unknown> = {
  about_you: 'TEST_VALUE_ABOUT',
  name_pronunciation: 'TEST_VALUE_PRONUNCIATION',
  email: ['TEST_ONLY_ARRAY_ENTRY'],
  phone_country_code: '+000',
  phone_number: 'TEST_ONLY_PHONE',
  websites_social_links: [{ type: 'website', url: 'https://example.test' }],
  gender: 'TEST_VALUE_GENDER',
  pronouns: 'TEST_VALUE_PRONOUNS',
  birthday: '1990-01-01',
  birth_date: '1990-01-01',
  birth_year: 1990,
  function: 'TEST_VALUE_FUNCTION',
  company_id: OTHER_UUID,
  college_id: OTHER_UUID,
  college: 'TEST_VALUE_COLLEGE',
  high_school_id: OTHER_UUID,
  high_school: 'TEST_VALUE_HIGH_SCHOOL',
  relationship_status: 'TEST_VALUE_RELATIONSHIP',
  relationship: 'TEST_VALUE_LEGACY_RELATIONSHIP',
};

interface RpcCall {
  name: string;
  args?: unknown;
}

function fakeClient(
  response: { data: unknown; error: unknown },
  calls: RpcCall[] = []
) {
  return {
    rpc(name: string, args?: unknown) {
      calls.push({ name, args });
      return Promise.resolve(response);
    },
  };
}

function ownerRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const column of SECURE_ABOUT_OUTPUT_COLUMNS) {
    values[column] = SYNTHETIC_VALUES[column] ?? null;
  }
  const visibility: Record<string, string | null> = {};
  for (const column of OWNER_ABOUT_VISIBILITY_COLUMNS) {
    visibility[column] = 'private';
  }
  return {
    result_status: 'ready',
    profile_id: OWNER_UUID,
    visible_fields: [...OWNER_ABOUT_FIELD_KEYS],
    visibility_settings: visibility,
    ...values,
    ...overrides,
  };
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('Phase 3G-S owner-only adapter', () => {
  it('enables only the owner flag and keeps the visitor flag disabled', () => {
    expect(SECURE_OWNER_ABOUT_FIELD_READ_AVAILABLE).toBe(true);
    expect(SECURE_VISITOR_ABOUT_FIELD_READ_AVAILABLE).toBe(false);
    expect(SECURE_ABOUT_FIELD_READ_AVAILABLE).toBe(false);
  });

  it('calls the no-argument owner RPC and sends no id or authorization assertion', async () => {
    const calls: RpcCall[] = [];
    const client = fakeClient({ data: [ownerRow()], error: null }, calls);

    const result = await readOwnerAboutFieldsFromClient(client);

    expect(result.status).toBe('ready');
    expect(calls).toEqual([{ name: MY_PROFILE_ABOUT_READ_RPC, args: undefined }]);
    expect(MY_PROFILE_ABOUT_READ_RPC).toBe('get_my_profile_about_fields');
  });

  it('returns all 19 value columns, all 18 authorized keys, and all 14 settings', async () => {
    expect(SECURE_ABOUT_OUTPUT_COLUMNS).toHaveLength(19);
    expect(OWNER_ABOUT_FIELD_KEYS).toHaveLength(18);
    expect(OWNER_ABOUT_VISIBILITY_COLUMNS).toHaveLength(14);

    const client = fakeClient({ data: [ownerRow()], error: null });
    const result = await readOwnerAboutFieldsFromClient(client);

    expect(result.status).toBe('ready');
    expect(Object.keys(result.fields).sort()).toEqual([...SECURE_ABOUT_OUTPUT_COLUMNS].sort());
    expect(result.visibleFields).toEqual([...OWNER_ABOUT_FIELD_KEYS]);
    expect(Object.keys(result.visibilitySettings).sort()).toEqual(
      [...OWNER_ABOUT_VISIBILITY_COLUMNS].sort()
    );
    expect(result.fields.email).toEqual(['TEST_ONLY_ARRAY_ENTRY']);
    expect(result.fields.birth_year).toBe(1990);
    expect(result.fields.company_id).toBe(OTHER_UUID);
  });

  it('gives the owner their own values for every saved visibility spelling', async () => {
    const spellings: Array<string | null> = [
      'public',
      'friends',
      'private',
      null,
      'only_me',
      'custom',
      'unknown-value',
    ];

    for (const spelling of spellings) {
      const visibilitySettings: Record<string, string | null> = {};
      for (const column of OWNER_ABOUT_VISIBILITY_COLUMNS) {
        visibilitySettings[column] = spelling;
      }
      const client = fakeClient({
        data: [ownerRow({ visibility_settings: visibilitySettings })],
        error: null,
      });
      const result = await readOwnerAboutFieldsFromClient(client);
      expect(result.status, String(spelling)).toBe('ready');
      expect(result.fields.about_you, String(spelling)).toBe('TEST_VALUE_ABOUT');
      expect(result.fields.relationship_status, String(spelling)).toBe(
        'TEST_VALUE_RELATIONSHIP'
      );
      expect(result.visibleFields, String(spelling)).toEqual([...OWNER_ABOUT_FIELD_KEYS]);
    }
  });

  it('keeps a genuinely empty value distinct from an authorization failure', async () => {
    const emptyValues: Record<string, unknown> = {};
    for (const column of SECURE_ABOUT_OUTPUT_COLUMNS) emptyValues[column] = null;
    const client = fakeClient({ data: [ownerRow(emptyValues)], error: null });

    const result = await readOwnerAboutFieldsFromClient(client);

    expect(result.status).toBe('ready');
    expect(result.visibleFields).toEqual([...OWNER_ABOUT_FIELD_KEYS]);
    for (const column of SECURE_ABOUT_OUTPUT_COLUMNS) {
      expect(result.fields[column], column).toBeNull();
    }
  });

  it('reports unauthenticated callers and missing owner rows distinctly', async () => {
    const unauthenticated = fakeClient({
      data: [ownerRow({ result_status: 'unauthenticated' })],
      error: null,
    });
    await expect(readOwnerAboutFieldsFromClient(unauthenticated)).resolves.toEqual({
      status: 'unauthenticated',
      fields: {},
      visibleFields: [],
      visibilitySettings: {},
    });

    const missing = fakeClient({
      data: [ownerRow({ result_status: 'profile_missing' })],
      error: null,
    });
    await expect(readOwnerAboutFieldsFromClient(missing)).resolves.toEqual({
      status: 'missing_profile',
      fields: {},
      visibleFields: [],
      visibilitySettings: {},
    });
  });

  it('fails closed on malformed, partial, wrong-typed, and failed responses', async () => {
    const cases: unknown[] = [
      { data: null, error: null },
      { data: [{ ...ownerRow(), result_status: 'unknown' }], error: null },
      { data: [{ ...ownerRow(), visible_fields: OWNER_ABOUT_FIELD_KEYS.slice(0, -1) }], error: null },
      { data: [{ ...ownerRow(), visible_fields: [...OWNER_ABOUT_FIELD_KEYS, 'unknown'] }], error: null },
      {
        data: [
          ownerRow({
            visibility_settings: {
              ...Object.fromEntries(
                OWNER_ABOUT_VISIBILITY_COLUMNS.map((column) => [column, 'private'])
              ),
              vault_pin: 'TEST_ONLY_EXTRA_KEY',
            },
          }),
        ],
        error: null,
      },
      { data: [{ ...ownerRow(), email: 'not-an-array' }], error: null },
      { data: [{ ...ownerRow(), company_id: 'not-a-uuid' }], error: null },
    ];
    for (const response of cases) {
      const client = fakeClient(response as { data: unknown; error: unknown });
      await expect(readOwnerAboutFieldsFromClient(client)).resolves.toEqual(UNAVAILABLE);
    }

    const missingColumn = ownerRow();
    delete missingColumn.relationship;
    await expect(
      readOwnerAboutFieldsFromClient(fakeClient({ data: [missingColumn], error: null }))
    ).resolves.toEqual(UNAVAILABLE);

    const errorClient = fakeClient({ data: [ownerRow()], error: { message: 'rpc failed' } });
    await expect(readOwnerAboutFieldsFromClient(errorClient)).resolves.toEqual(UNAVAILABLE);

    const throwingClient = {
      rpc(): Promise<{ data: unknown; error: unknown }> {
        return Promise.reject(new Error('network unavailable'));
      },
    };
    await expect(readOwnerAboutFieldsFromClient(throwingClient)).resolves.toEqual(UNAVAILABLE);
  });

  it('uses the routed Profiles client without reading a token or private column itself', () => {
    const source = stripComments(
      readFileSync(resolve(SRC, 'api', 'profileAbout.ts'), 'utf8')
    );
    expect(source).toContain('getProjectClient({ domain: \'profiles\', operation: \'read\' })');
    expect(source).toContain('client.rpc(MY_PROFILE_ABOUT_READ_RPC)');
    expect(source).not.toMatch(/\.from\(['"]profiles['"]\)/);
    expect(source).not.toMatch(/p_profile_id: profileId[\s\S]{0,120}MY_PROFILE_ABOUT_READ_RPC/);
    for (const forbidden of [
      /callEdgeFunction/,
      /supabase\.functions/,
      /service_role/,
      /SERVICE_ROLE/i,
      /fetch\(\s*['"]http/,
      /gateway/i,
      /proxy/i,
      /getAccessToken/i,
      /auth\.uid\(\)/,
    ]) {
      expect(source, String(forbidden)).not.toMatch(forbidden);
    }
  });

  it('routes both About RPCs to Profiles without changing the public projection', () => {
    const routing = readFileSync(resolve(SRC, 'lib', 'supabase', 'routing.ts'), 'utf8');
    expect(routing).toMatch(/get_my_profile_about_fields:\s*['"]profiles['"]/);
    expect(routing).toMatch(/get_profile_about_fields:\s*['"]profiles['"]/);

    const profilesSource = stripComments(readFileSync(resolve(SRC, 'api', 'profiles.ts'), 'utf8'));
    expect(profilesSource).toMatch(
      /id,\s*username,\s*display_name,\s*profile_pic,\s*cover_pic,\s*bio/
    );
    expect(profilesSource).not.toMatch(/select\s*\(\s*['"`]\*['"`]\s*\)/i);
  });

  it('is callable without arguments through loadOwnerAboutFields', async () => {
    const ownerFlag = SECURE_OWNER_ABOUT_FIELD_READ_AVAILABLE;
    expect(ownerFlag).toBe(true);
    expect(typeof loadOwnerAboutFields).toBe('function');
    expect(loadOwnerAboutFields.length).toBe(0);
  });
});

describe('Phase 3G-S owner UI wiring', () => {
  const OWNER_COMPONENTS = [
    'components/AboutSection.tsx',
    'components/ContactBasicInfoForm.tsx',
    'components/DetailsAboutYouSection.tsx',
    'components/FamilyAndRelationships.tsx',
  ];

  it('selects the owner path before the disabled visitor path in every owner-aware section', () => {
    for (const path of OWNER_COMPONENTS) {
      const source = stripComments(readFileSync(resolve(SRC, path), 'utf8'));
      expect(source, path).toContain('loadOwnerAboutFields()');
      expect(source, path).toContain('loadSecureAboutFields(profileId)');
      expect(source, path).toMatch(
        /isOwnProfile\s*\?\s*await loadOwnerAboutFields\(\)\s*:\s*await loadSecureAboutFields\(profileId\)/
      );
      expect(source, path).not.toMatch(/\.from\(['"]profiles['"]\)\s*\.select\(/);
    }
  });

  it('keeps all 14 owner visibility selectors with only public, friends, and private choices', () => {
    const selectorFiles = [
      'components/AboutSection.tsx',
      'components/ContactBasicInfoForm.tsx',
      'components/AboutYouForm.tsx',
      'components/NamePronunciationForm.tsx',
      'components/RelationshipSelector.tsx',
    ];
    const selectorSources = selectorFiles
      .map((path) => stripComments(readFileSync(resolve(SRC, path), 'utf8')))
      .join('\n');
    // Work/education selectors use a dynamic fieldKey map, so accept either a
    // literal fieldKey or the mapped column constant.
    const missingSelectors = OWNER_ABOUT_VISIBILITY_COLUMNS.filter(
      (column) =>
        !selectorSources.includes(`fieldKey="${column}"`) &&
        !selectorSources.includes(`'${column}'`)
    );
    expect(missingSelectors).toEqual([]);
    expect(PROFILE_VISIBILITY_OPTIONS.map((option) => option.value)).toEqual([
      'public',
      'friends',
      'private',
    ]);
  });

  it('populates owner edit forms from the secure response', () => {
    const contact = stripComments(
      readFileSync(resolve(SRC, 'components', 'ContactBasicInfoForm.tsx'), 'utf8')
    );
    expect(contact).toContain('setFormData({');
    expect(contact).toContain('secure.fields.phone_country_code');
    expect(contact).toContain('secure.fields.websites_social_links');
    expect(contact).toContain('setBirthDateParts(formatBirthDate(birthDate))');
    expect(contact).toContain('setVisibilitySettings(prev => ({ ...prev,');

    const details = stripComments(
      readFileSync(resolve(SRC, 'components', 'DetailsAboutYouSection.tsx'), 'utf8')
    );
    expect(details).toContain("initialValue={secureText('about_you')}");
    expect(details).toContain("initialValue={secureText('name_pronunciation')}");

    const family = stripComments(
      readFileSync(resolve(SRC, 'components', 'FamilyAndRelationships.tsx'), 'utf8')
    );
    expect(family).toContain('setEditForm({ relationship_status: status, relationship_visibility: visibility })');

    const about = stripComments(
      readFileSync(resolve(SRC, 'components', 'AboutSection.tsx'), 'utf8')
    );
    expect(about).toContain('setProfileData(secureProfile)');
    expect(about).toContain('setSecureVisibilitySettings({ ...secureFields.visibilitySettings })');
  });
});

describe('Phase 3G-S SQL proposal', () => {
  const raw = readFileSync(SQL_PATH, 'utf8');
  const executable = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');

  it('is explicitly proposal-only with no executable DDL', () => {
    expect(raw).toContain('DO NOT EXECUTE — PROPOSAL ONLY');
    expect(raw).toContain('NO SQL IN THIS FILE HAS BEEN EXECUTED');
    const executableDdlLines = executable
      .split('\n')
      .filter((line) =>
        /^\s*(CREATE|ALTER|DROP|GRANT|REVOKE|INSERT|UPDATE|DELETE|BEGIN|COMMIT)\b/i.test(line)
      );
    expect(executableDdlLines).toEqual([]);
  });

  it('contains read-only preflight and exact type verification', () => {
    expect(raw).toContain('READ-ONLY PREFLIGHT');
    expect(raw).toContain("('email',                  'ARRAY',   '_text')");
    expect(raw).toContain("('birth_year',             'integer', 'int4')");
    expect(raw).toContain("('websites_social_links',  'jsonb',   'jsonb')");
    expect(raw).toContain('type_check');
    for (const column of SECURE_ABOUT_OUTPUT_COLUMNS) {
      expect(raw, column).toContain(`'${column}'`);
    }
    for (const column of OWNER_ABOUT_VISIBILITY_COLUMNS) {
      expect(raw, column).toContain(`'${column}'`);
    }
  });

  it('uses only valid information_schema views and detects PUBLIC grants', () => {
    expect(raw).not.toContain('information_schema.routine_grants');
    expect(raw).not.toContain('information_schema.role_column_grants');
    expect(raw).not.toContain('information_schema.role_table_grants');
    expect(raw).toContain('FROM information_schema.routine_privileges');
    expect(raw).toContain('FROM information_schema.column_privileges');
    expect(raw).toContain('FROM information_schema.table_privileges');
    expect(raw).toContain("grantee IN ('PUBLIC', 'anon', 'authenticated')");
    expect(raw).toContain('is_grantable');
    expect(raw).toContain(
      "routine_name IN ('get_my_profile_about_fields', 'get_profile_about_fields')"
    );
  });

  it('verifies SECURITY DEFINER owner privileges and identity enforcement', () => {
    expect(raw).toContain('function_owner_can_select');
    expect(raw).toContain(
      "pg_catalog.has_column_privilege(\n         '<TRUSTED_NON_BROWSER_FUNCTION_OWNER>',\n         'public.profiles',"
    );
    expect(raw).toContain('rolsuper');
    expect(raw).toContain('rolbypassrls');
    expect(raw).toContain('rolcanlogin');
    expect(raw).toContain('rolcreaterole');
    expect(raw).toContain('rolcreatedb');
    expect(raw).toContain('rolreplication');
    expect(raw).toContain("pg_catalog.has_function_privilege(r.rolname, 'auth.uid()', 'EXECUTE')");
    expect(raw).toContain("pg_catalog.has_schema_privilege(r.rolname, 'public', 'USAGE')");
    expect(raw).toContain("pg_catalog.has_schema_privilege(r.rolname, 'auth', 'USAGE')");
    expect(raw).toContain('relforcerowsecurity');
    expect(raw).toContain(
      "pg_catalog.has_column_privilege(\n         'anon', 'public.profiles', s.column_name, 'SELECT'\n       )"
    );
    expect(raw).toContain(
      "pg_catalog.has_column_privilege(\n         'authenticated', 'public.profiles', s.column_name, 'SELECT'\n       )"
    );
    expect(raw).toContain("pg_catalog.has_table_privilege('anon', 'public.profiles', 'SELECT')");
    expect(raw).toContain(
      "pg_catalog.has_table_privilege('authenticated', 'public.profiles', 'SELECT')"
    );
    expect(raw).toContain("('username'),\n    ('display_name'),\n    ('profile_pic'),\n    ('cover_pic'),\n    ('bio'),");
    expect(raw).toContain('WHERE p.id = v_owner_id');
    expect(raw).not.toMatch(/WHERE\s+p\.id\s*=\s*[^;]*\$[12]/i);
  });

  it('defines a hardened, read-only, owner-derived function', () => {
    expect(raw).toContain('public.get_my_profile_about_fields()');
    expect(raw).toContain('RETURNS TABLE (');
    expect(raw).toContain('v_owner_id uuid := auth.uid()');
    expect(raw).toContain('WHERE p.id = v_owner_id');
    expect(raw).toContain("SET search_path = ''");
    expect(raw).toContain('SECURITY DEFINER');
    expect(raw).toContain('LANGUAGE plpgsql');
    expect(raw).toContain('STABLE');
    expect(raw).toContain('REVOKE ALL ON FUNCTION public.get_my_profile_about_fields()');
    expect(raw).toContain('GRANT EXECUTE ON FUNCTION public.get_my_profile_about_fields()');
    expect(raw).toContain('OWNER-ONLY TEST MATRIX');
    expect(raw).toContain('POST-INSTALL READ-ONLY VERIFICATION');
    expect(raw).toContain('-- DROP FUNCTION IF EXISTS public.get_my_profile_about_fields();');
  });

  it('does not authorize visitor reads or a browser id argument', () => {
    expect(raw).not.toMatch(/CREATE OR REPLACE FUNCTION public\.get_my_profile_about_fields\(\s*p_/i);
    expect(raw).toContain('future general visitor RPC');
    expect(raw).toContain('no target id is');
  });
});
