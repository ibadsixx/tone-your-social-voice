// Phase 3G-AL3: every About subpage must render the signed-in owner's saved
// data from the single zero-argument owner RPC, while visitors keep the
// fail-closed path. These tests exercise the real AboutSection parent so the
// shared-context flow (one secure read per page load) is covered, not just the
// individual adapters.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const hoisted = vi.hoisted(() => ({
  loadOwnerAboutFields: vi.fn(),
  loadSecureAboutFields: vi.fn(),
  getCompanyById: vi.fn(),
  getCollegeById: vi.fn(),
  getHighSchoolById: vi.fn(),
  toast: vi.fn(),
  profileBio: null as string | null,
  authUser: { id: 'p-owner' } as { id: string } | null,
  profileDetailsResult: { data: [] as unknown, error: null as unknown },
  placeResult: { data: null as unknown, error: null as unknown },
  familyResult: { data: [] as unknown, error: null as unknown },
  lifeEvents: [] as Array<Record<string, unknown>>,
}));

vi.mock('@/api/profileAbout', () => ({
  loadOwnerAboutFields: (...args: unknown[]) => hoisted.loadOwnerAboutFields(...args),
  loadSecureAboutFields: (...args: unknown[]) => hoisted.loadSecureAboutFields(...args),
}));

vi.mock('@/api/users', () => ({
  getCompanyById: (...args: unknown[]) => hoisted.getCompanyById(...args),
  getCollegeById: (...args: unknown[]) => hoisted.getCollegeById(...args),
  getHighSchoolById: (...args: unknown[]) => hoisted.getHighSchoolById(...args),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: hoisted.authUser, loading: false }),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: hoisted.toast }),
}));

vi.mock('@/hooks/useProfile', () => ({
  useProfile: () => ({
    profile: { id: 'p-owner', username: 'owner', display_name: 'Owner', bio: hoisted.profileBio },
    loading: false,
  }),
}));

vi.mock('@/hooks/useOtherNames', () => ({
  useOtherNames: () => ({ otherNames: [], loading: false }),
}));

vi.mock('@/hooks/useLifeEvents', () => {
  const group = (events: Array<Record<string, unknown>>) =>
    events.reduce<Record<string, Array<Record<string, unknown>>>>((acc, event) => {
      const category = String(event.category ?? 'Other');
      acc[category] = [...(acc[category] ?? []), event];
      return acc;
    }, {});
  return {
    LIFE_EVENT_CATEGORIES: [
      'Work & Education',
      'Family & Relationships',
      'Travel & Living',
      'Health & Wellness',
      'Milestones & Achievements',
    ],
    useLifeEvents: () => ({
      lifeEvents: hoisted.lifeEvents,
      loading: false,
      createLifeEvent: vi.fn(),
      updateLifeEvent: vi.fn(),
      deleteLifeEvent: vi.fn(),
      getEventsByCategory: () => group(hoisted.lifeEvents),
      refreshEvents: vi.fn(),
    }),
  };
});

vi.mock('@/components/ProfileDetailsDiagnostic', () => ({
  default: () => null,
}));

vi.mock('@/lib/supabase/dataClient', () => {
  const makeQuery = (table: string, selected?: string) => {
    const result = () => {
      if (table === 'profile_details') {
        return selected === 'field_value' ? hoisted.placeResult : hoisted.profileDetailsResult;
      }
      if (table === 'family_relationships') return hoisted.familyResult;
      return { data: null, error: null };
    };
    const query: Record<string, unknown> = {};
    query.select = (columns: string) => makeQuery(table, columns);
    query.eq = () => query;
    query.order = () => query;
    query.limit = () => query;
    query.maybeSingle = () => Promise.resolve(result());
    query.insert = () => Promise.resolve({ data: null, error: null });
    query.update = () => query;
    query.delete = () => query;
    query.then = (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
      Promise.resolve(result()).then(onFulfilled, onRejected);
    return query;
  };

  return {
    dataClient: {
      from: (table: string) => makeQuery(table),
      auth: {
        getUser: () => Promise.resolve({ data: { user: hoisted.authUser }, error: null }),
      },
    },
  };
});

import AboutSection from '@/components/AboutSection';
import {
  OWNER_ABOUT_FIELD_KEYS,
  OWNER_ABOUT_VISIBILITY_COLUMNS,
} from '@/lib/profileAboutPrivacy';

const SRC = resolve(__dirname, '..');
const COMPANY_ID = '11111111-1111-4111-8111-111111111111';
const COLLEGE_ID = '22222222-2222-4222-8222-222222222222';
const HIGH_SCHOOL_ID = '33333333-3333-4333-8333-333333333333';

const OWNER_FIELDS: Record<string, unknown> = {
  about_you: 'OWNER_ABOUT_YOU',
  name_pronunciation: 'OWNER_PRONUNCIATION',
  email: ['owner@example.test'],
  phone_country_code: '+1',
  phone_number: '5550100',
  websites_social_links: [{ type: 'website', url: 'https://owner.example.test' }],
  gender: 'Female',
  pronouns: 'They/Them',
  birthday: '1990-05-04',
  birth_date: '1990-05-04',
  birth_year: 1990,
  function: 'OWNER_FUNCTION',
  company_id: COMPANY_ID,
  college_id: COLLEGE_ID,
  college: 'OWNER_COLLEGE',
  high_school_id: HIGH_SCHOOL_ID,
  high_school: 'OWNER_HIGH_SCHOOL',
  relationship_status: 'married',
  relationship: 'OWNER_LEGACY_RELATIONSHIP',
};

function ownerReady(
  overrides: Partial<Record<string, unknown>> = {},
  visibilityValue: string | null = 'private'
) {
  const visibilitySettings: Record<string, string | null> = {};
  for (const column of OWNER_ABOUT_VISIBILITY_COLUMNS) {
    visibilitySettings[column] = visibilityValue;
  }
  return {
    status: 'ready' as const,
    fields: { ...OWNER_FIELDS, ...overrides },
    visibleFields: [...OWNER_ABOUT_FIELD_KEYS],
    visibilitySettings,
  };
}

function unavailable() {
  return { status: 'unavailable' as const, fields: {}, visibleFields: [], visibilitySettings: {} };
}

function renderAbout(activeSection: Parameters<typeof AboutSection>[0]['activeSection'], isOwnProfile = true) {
  return render(
    <AboutSection profileId="p-owner" isOwnProfile={isOwnProfile} activeSection={activeSection} />
  );
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

beforeEach(() => {
  cleanup();
  hoisted.loadOwnerAboutFields.mockReset();
  hoisted.loadSecureAboutFields.mockReset();
  hoisted.getCompanyById.mockReset();
  hoisted.getCollegeById.mockReset();
  hoisted.getHighSchoolById.mockReset();
  hoisted.toast.mockReset();
  hoisted.profileBio = null;
  hoisted.authUser = { id: 'p-owner' };
  hoisted.profileDetailsResult = { data: [], error: null };
  hoisted.placeResult = { data: null, error: null };
  hoisted.familyResult = { data: [], error: null };
  hoisted.lifeEvents = [];

  hoisted.getCompanyById.mockResolvedValue({ data: { name: 'OWNER_COMPANY' }, error: null });
  hoisted.getCollegeById.mockResolvedValue({ data: { name: 'OWNER_COLLEGE_NAME' }, error: null });
  hoisted.getHighSchoolById.mockResolvedValue({ data: { name: 'OWNER_HIGH_SCHOOL_NAME' }, error: null });
});

describe('Phase 3G-AL3 About subpages owner connection', () => {
  it('renders Work and Education from the owner RPC values (workandeducation)', async () => {
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady());

    renderAbout('work_education');

    expect(await screen.findByText('OWNER_FUNCTION at OWNER_COMPANY')).toBeTruthy();
    expect(screen.getByText('Study in OWNER_COLLEGE_NAME')).toBeTruthy();
    expect(screen.getByText('Postgraduate studies in OWNER_HIGH_SCHOOL_NAME')).toBeTruthy();
    expect(hoisted.loadOwnerAboutFields).toHaveBeenCalledTimes(1);
    expect(hoisted.loadOwnerAboutFields).toHaveBeenCalledWith();
  });

  it('renders Contact Information from the owner RPC values (contactInformation)', async () => {
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady());

    renderAbout('contact');

    expect(await screen.findByDisplayValue('owner@example.test')).toBeTruthy();
    expect(screen.getByDisplayValue('5550100')).toBeTruthy();
    expect(screen.getByDisplayValue('1990')).toBeTruthy();
    expect(hoisted.loadOwnerAboutFields).toHaveBeenCalledWith();
  });

  it('renders Family and Relationships from the owner RPC values (relationships)', async () => {
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady());

    renderAbout('family');

    expect(await screen.findByText('Married')).toBeTruthy();
  });

  it('renders Details About You from the owner RPC values (details)', async () => {
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady());

    renderAbout('details');

    expect(await screen.findByText('OWNER_ABOUT_YOU')).toBeTruthy();
    expect(screen.getByText('OWNER_PRONUNCIATION')).toBeTruthy();
  });

  it('renders Life Events from its existing approved source (events)', async () => {
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady());
    hoisted.lifeEvents = [
      {
        id: 'event-1',
        user_id: 'p-owner',
        category: 'Travel & Living',
        title: 'OWNER_EVENT_TITLE',
        extra_info: 'OWNER_EVENT_INFO',
        visibility: 'public',
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ];

    renderAbout('life_events');

    expect(await screen.findByText('OWNER_EVENT_TITLE')).toBeTruthy();
    expect(screen.getByText('OWNER_EVENT_INFO')).toBeTruthy();
    // Events have no columns in the 19-field RPC; the parent read still runs
    // once for the other About fields, and no id/username is ever supplied.
    expect(hoisted.loadOwnerAboutFields).toHaveBeenCalledTimes(1);
    expect(hoisted.loadOwnerAboutFields).toHaveBeenCalledWith();
  });

  it('performs exactly one owner read across subpages and reuses the shared snapshot', async () => {
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady());

    const view = renderAbout('contact');
    expect(await screen.findByDisplayValue('owner@example.test')).toBeTruthy();

    view.rerender(
      <AboutSection profileId="p-owner" isOwnProfile activeSection="work_education" />
    );
    expect(await screen.findByText('OWNER_FUNCTION at OWNER_COMPANY')).toBeTruthy();

    expect(hoisted.loadOwnerAboutFields).toHaveBeenCalledTimes(1);
  });

  it('shows private owner values regardless of every visibility setting', async () => {
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady({}, 'private'));

    renderAbout('details');

    expect(await screen.findByText('OWNER_ABOUT_YOU')).toBeTruthy();
    expect(screen.getByText('OWNER_PRONUNCIATION')).toBeTruthy();
    // Visibility is a separate annotation, never a read gate for the owner:
    // private values render and nothing says they are withheld from the owner.
    expect(screen.queryByText('Not visible to you.')).toBeNull();
  });

  it('never treats an unknown visibility setting as public', async () => {
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady({}, 'mystery_value'));

    renderAbout('overview');

    expect(await screen.findByText('OWNER_ABOUT_YOU')).toBeTruthy();
    expect(screen.getAllByText('Not set').length).toBeGreaterThan(0);
    expect(screen.queryByText('Public')).toBeNull();
  });

  it('never invokes the owner RPC for a visitor', async () => {
    hoisted.loadSecureAboutFields.mockResolvedValue(unavailable());

    renderAbout('contact', false);

    expect(await screen.findByTestId('contact-secure-data-unavailable')).toBeTruthy();
    expect(hoisted.loadOwnerAboutFields).not.toHaveBeenCalled();
    expect(hoisted.loadSecureAboutFields).toHaveBeenCalledWith('p-owner');
    expect(screen.queryByDisplayValue('owner@example.test')).toBeNull();
  });

  it('keeps rendering owner RPC values when the auxiliary table fails', async () => {
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady());
    hoisted.profileDetailsResult = { data: null, error: { message: 'auxiliary failure' } };

    renderAbout('work_education');

    expect(await screen.findByText('OWNER_FUNCTION at OWNER_COMPANY')).toBeTruthy();
    expect(hoisted.toast).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Failed to load some profile details' })
    );
  });

  it('keeps public profile behavior unchanged for visitors', async () => {
    hoisted.profileBio = 'PUBLIC_BIO';
    hoisted.placeResult = { data: { field_value: 'PUBLIC_CITY' }, error: null };
    hoisted.loadSecureAboutFields.mockResolvedValue(unavailable());

    renderAbout('overview', false);

    expect(await screen.findByText('PUBLIC_BIO')).toBeTruthy();
    expect(screen.getByText('PUBLIC_CITY')).toBeTruthy();
    expect(hoisted.loadOwnerAboutFields).not.toHaveBeenCalled();
  });

  it('keeps the development diagnostic separate from the production adapter', () => {
    for (const path of [
      'components/AboutSection.tsx',
      'components/OverviewSection.tsx',
      'components/ContactBasicInfoForm.tsx',
      'components/DetailsAboutYouSection.tsx',
      'components/FamilyAndRelationships.tsx',
    ]) {
      const source = stripComments(readFileSync(resolve(SRC, path), 'utf8'));
      expect(source, path).not.toMatch(/\.from\(['"]profiles['"]\)\s*\.select\(/);
      expect(source, path).not.toMatch(/get_profile_about_fields/);
    }
  });
});
