// Phase 3G-R / 3G-S — browser entry point for field-level private About reads.
//
// Security boundary statement:
//   This module never SELECTs private `public.profiles` columns. It calls only
//   narrow, reviewed Profiles RPCs. The database derives identity from the
//   Central Auth JWT and returns only authorized columns.
//
//   The Phase 3G-S owner path sends no arguments at all. The database resolves
//   auth.uid() to the owner's own row and returns every saved value regardless
//   of visibility. The future visitor path remains disabled until authoritative
//   Friends/Blocking authorization is verified. Missing RPCs, errors, and
//   malformed rows fail closed; the browser never makes an authorization
//   decision or substitutes blank data for an unknown result.

import { getProjectClient } from '@/lib/supabase/clientFactory';
import {
  ABOUT_PROFILE_FIELDS,
  MY_PROFILE_ABOUT_READ_RPC,
  OWNER_ABOUT_FIELD_KEYS,
  OWNER_ABOUT_VISIBILITY_COLUMNS,
  PROFILE_ABOUT_READ_RPC,
  SECURE_OWNER_ABOUT_FIELD_READ_AVAILABLE,
  SECURE_VISITOR_ABOUT_FIELD_READ_AVAILABLE,
  SECURE_ABOUT_OUTPUT_COLUMNS,
} from '@/lib/profileAboutPrivacy';

export type AboutSecureDataStatus =
  | 'loading'
  | 'unavailable'
  | 'denied'
  | 'missing_profile'
  | 'unauthenticated'
  | 'ready';

export interface AboutSecureDataResult {
  status: Exclude<AboutSecureDataStatus, 'loading'>;
  /** Authorized values only. Absent keys were not authorized by the database. */
  fields: Readonly<Record<string, unknown>>;
  /**
   * Logical field keys the database explicitly authorized. A key present here
   * with a null value is genuinely missing; a key absent here is denied. An
   * `unavailable` status means neither conclusion is possible yet.
   */
  visibleFields: readonly string[];
  /** Owner-only saved settings; never returned to a visitor by the RPC. */
  visibilitySettings: Readonly<Record<string, string | null>>;
}

interface SecureAboutRpcClient {
  rpc(
    name: string,
    args?: Readonly<Record<string, string>>
  ): PromiseLike<{ data: unknown; error: unknown }>;
}

const SECURE_FIELD_KEYS: readonly string[] = OWNER_ABOUT_FIELD_KEYS;

const COLUMN_OWNERS: Readonly<Record<string, readonly string[]>> = Object.freeze(
  ABOUT_PROFILE_FIELDS.filter((field) => field.requiresSecureRead).reduce<
    Record<string, string[]>
  >((owners, field) => {
    for (const column of field.valueColumns) {
      owners[column] = Array.from(new Set([...(owners[column] ?? []), field.key]));
    }
    return owners;
  }, {})
);

const COLUMN_TYPES: Readonly<Record<string, readonly string[]>> = Object.freeze(
  ABOUT_PROFILE_FIELDS.filter((field) => field.requiresSecureRead).reduce<
    Record<string, string[]>
  >((types, field) => {
    for (const column of field.valueColumns) {
      types[column] = Array.from(new Set([...(types[column] ?? []), ...field.sqlTypes]));
    }
    return types;
  }, {})
);

const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function statusResult(
  status: Extract<
    AboutSecureDataStatus,
    'unavailable' | 'denied' | 'missing_profile' | 'unauthenticated'
  >
): AboutSecureDataResult {
  return Object.freeze({
    status,
    fields: Object.freeze({}),
    visibleFields: Object.freeze([]),
    visibilitySettings: Object.freeze({}),
  });
}

function unavailable(): AboutSecureDataResult {
  return statusResult('unavailable');
}

function denied(): AboutSecureDataResult {
  return statusResult('denied');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function matchesDeclaredType(column: string, value: unknown): boolean {
  if (value === null) return true;
  const types = COLUMN_TYPES[column] ?? [];

  if (types.includes('integer') || types.includes('number')) {
    return typeof value === 'number' && Number.isFinite(value);
  }
  if (types.includes('jsonb')) {
    return typeof value === 'object';
  }
  if (types.some((type) => type.includes('[]'))) {
    return (
      Array.isArray(value) &&
      value.every((entry) => typeof entry === 'string' || entry === null)
    );
  }
  if (types.includes('uuid')) {
    return typeof value === 'string' && UUID_PATTERN.test(value);
  }
  return typeof value === 'string';
}

function normalizeVisibleFields(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const allowed = new Set(SECURE_FIELD_KEYS);
  const unique = new Set<string>();
  for (const value of raw) {
    if (typeof value !== 'string' || !allowed.has(value)) return null;
    unique.add(value);
  }
  return [...unique];
}

function normalizeVisibilitySettings(
  raw: unknown
): Record<string, string | null> | null {
  if (raw === null || raw === undefined) return {};
  if (!isRecord(raw)) return null;

  const allowed = new Set(OWNER_ABOUT_VISIBILITY_COLUMNS);
  const settings: Record<string, string | null> = {};
  for (const [column, value] of Object.entries(raw)) {
    if (!allowed.has(column)) return null;
    if (value === null) {
      settings[column] = null;
    } else if (typeof value === 'string') {
      settings[column] = value;
    } else {
      return null;
    }
  }
  return settings;
}

/**
 * The owner-only RPC must authorize all 18 logical fields (19 explicit value
 * columns). A partial list is a malformed database response, not a legitimate
 * partial denial.
 */
function normalizeOwnerVisibleFields(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const allowed = new Set(OWNER_ABOUT_FIELD_KEYS);
  const seen = new Set<string>();
  for (const value of raw) {
    if (typeof value !== 'string' || !allowed.has(value)) return null;
    seen.add(value);
  }
  if (seen.size !== allowed.size) return null;
  return OWNER_ABOUT_FIELD_KEYS.filter((key) => seen.has(key));
}

/** The owner UI needs every saved visibility setting, including null values. */
function normalizeOwnerVisibilitySettings(
  raw: unknown
): Record<string, string | null> | null {
  const settings = normalizeVisibilitySettings(raw);
  if (settings === null) return null;
  if (Object.keys(settings).length !== OWNER_ABOUT_VISIBILITY_COLUMNS.length) return null;
  return settings;
}

/**
 * Parse and allow-list one RPC response. Exported for focused tests; it takes
 * an already-routed Profiles client and never accepts a viewer identity.
 */
export async function readSecureAboutFieldsFromClient(
  client: SecureAboutRpcClient,
  profileId: string
): Promise<AboutSecureDataResult> {
  if (typeof profileId !== 'string' || !UUID_PATTERN.test(profileId)) {
    return unavailable();
  }

  let response: { data: unknown; error: unknown };
  try {
    // The only argument is the target profile resolved from the public route.
    // No viewer id, friendship assertion, block flag, or decision is sent.
    response = await client.rpc(PROFILE_ABOUT_READ_RPC, { p_profile_id: profileId });
  } catch {
    return unavailable();
  }

  if (response.error) return unavailable();

  const row = Array.isArray(response.data) ? response.data[0] : response.data;
  if (!isRecord(row)) return denied();

  const visibleFields = normalizeVisibleFields(row.visible_fields);
  if (visibleFields === null) return unavailable();
  if (visibleFields.length === 0) return denied();

  const visibilitySettings = normalizeVisibilitySettings(row.visibility_settings);
  if (visibilitySettings === null) return unavailable();

  const visible = new Set(visibleFields);
  const fields: Record<string, unknown> = {};

  for (const column of SECURE_ABOUT_OUTPUT_COLUMNS) {
    if (!Object.prototype.hasOwnProperty.call(row, column)) continue;
    const owners = COLUMN_OWNERS[column] ?? [];
    if (!owners.some((key) => visible.has(key))) continue;

    const value = row[column];
    if (!matchesDeclaredType(column, value)) return unavailable();
    fields[column] = value;
  }

  return Object.freeze({
    status: 'ready' as const,
    fields: Object.freeze(fields),
    visibleFields: Object.freeze(visibleFields),
    visibilitySettings: Object.freeze(visibilitySettings),
  });
}

/**
 * Phase 3G-S owner-only adapter. Exported for focused tests. It takes no profile
 * id, no viewer id, and no authorization assertion; the database resolves the
 * owner from auth.uid(). The explicit outcome distinguishes an unauthenticated
 * caller, a missing owner row, and a genuinely empty field value.
 */
export async function readOwnerAboutFieldsFromClient(
  client: SecureAboutRpcClient
): Promise<AboutSecureDataResult> {
  let response: { data: unknown; error: unknown };
  try {
    response = await client.rpc(MY_PROFILE_ABOUT_READ_RPC);
  } catch {
    return unavailable();
  }

  if (response.error) return unavailable();

  const row = Array.isArray(response.data) ? response.data[0] : response.data;
  if (!isRecord(row)) return unavailable();

  if (row.result_status === 'unauthenticated') return statusResult('unauthenticated');
  if (row.result_status === 'profile_missing') return statusResult('missing_profile');
  if (row.result_status !== 'ready') return unavailable();

  const visibleFields = normalizeOwnerVisibleFields(row.visible_fields);
  if (visibleFields === null) return unavailable();

  const visibilitySettings = normalizeOwnerVisibilitySettings(row.visibility_settings);
  if (visibilitySettings === null) return unavailable();

  const fields: Record<string, unknown> = {};
  for (const column of SECURE_ABOUT_OUTPUT_COLUMNS) {
    if (!Object.prototype.hasOwnProperty.call(row, column)) return unavailable();
    const value = row[column];
    if (!matchesDeclaredType(column, value)) return unavailable();
    fields[column] = value;
  }

  return Object.freeze({
    status: 'ready' as const,
    fields: Object.freeze(fields),
    visibleFields: Object.freeze(visibleFields),
    visibilitySettings: Object.freeze(visibilitySettings),
  });
}

/**
 * Load the authenticated owner's own About fields through the routed Profiles
 * client. No profile id is supplied; the existing client factory attaches the
 * Central Auth JWT. This path is independent of future visitor authorization.
 */
export async function loadOwnerAboutFields(): Promise<AboutSecureDataResult> {
  if (!SECURE_OWNER_ABOUT_FIELD_READ_AVAILABLE) return unavailable();

  try {
    const { client } = await getProjectClient({ domain: 'profiles', operation: 'read' });
    return await readOwnerAboutFieldsFromClient(client as unknown as SecureAboutRpcClient);
  } catch {
    return unavailable();
  }
}

/**
 * Load future visitor/friend fields through the routed Profiles client. It stays
 * fail-closed while SECURE_VISITOR_ABOUT_FIELD_READ_AVAILABLE is false.
 */
export async function loadSecureAboutFields(profileId: string): Promise<AboutSecureDataResult> {
  if (!SECURE_VISITOR_ABOUT_FIELD_READ_AVAILABLE) return unavailable();

  try {
    const { client } = await getProjectClient({ domain: 'profiles', operation: 'read' });
    return await readSecureAboutFieldsFromClient(
      client as unknown as SecureAboutRpcClient,
      profileId
    );
  } catch {
    return unavailable();
  }
}
