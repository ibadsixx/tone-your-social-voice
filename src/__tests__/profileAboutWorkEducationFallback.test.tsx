// Phase 3G-AL7: Work and Education must combine profile_details with the
// owner-only RPC, treating null, undefined, empty and whitespace-only values as
// missing. It must also never render a raw institution id as a display name.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const hoisted = vi.hoisted(() => ({
  loadOwnerAboutFields: vi.fn(),
  loadSecureAboutFields: vi.fn(),
  getCompanyById: vi.fn(),
  getCollegeById: vi.fn(),
  getHighSchoolById: vi.fn(),
  toast: vi.fn(),
  profileDetailsResult: { data: [] as unknown, error: null as unknown },
  placeResult: { data: null as unknown, error: null as unknown },
  familyResult: { data: [] as unknown, error: null as unknown },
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
  useAuth: () => ({ user: { id: 'p-owner' }, loading: false }),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: hoisted.toast }),
}));

vi.mock('@/hooks/useProfile', () => ({
  useProfile: () => ({ profile: { id: 'p-owner', username: 'owner', display_name: 'Owner', bio: null }, loading: false }),
}));

vi.mock('@/hooks/useOtherNames', () => ({
  useOtherNames: () => ({ otherNames: [], loading: false }),
}));

vi.mock('@/hooks/useLifeEvents', () => ({
  LIFE_EVENT_CATEGORIES: [
    'Work & Education',
    'Family & Relationships',
    'Travel & Living',
    'Health & Wellness',
    'Milestones & Achievements',
  ],
  useLifeEvents: () => ({
    lifeEvents: [],
    loading: false,
    createLifeEvent: vi.fn(),
    updateLifeEvent: vi.fn(),
    deleteLifeEvent: vi.fn(),
    getEventsByCategory: () => ({}),
    refreshEvents: vi.fn(),
  }),
}));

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
        getUser: () => Promise.resolve({ data: { user: { id: 'p-owner' } }, error: null }),
      },
    },
  };
});

import AboutSection from '@/components/AboutSection';

const COMPANY_ID = '11111111-1111-4111-8111-111111111111';
const COLLEGE_ID = '22222222-2222-4222-8222-222222222222';
const HIGH_SCHOOL_ID = '33333333-3333-4333-8333-333333333333';

function detail(fieldName: string, value: unknown) {
  return {
    id: `detail-${fieldName}`,
    section: 'work_education',
    field_name: fieldName,
    field_value: value,
    profile_id: 'p-owner',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };
}

function ownerReady(fields: Record<string, unknown>) {
  return {
    status: 'ready' as const,
    fields,
    visibleFields: [],
    visibilitySettings: {},
  };
}

function renderWork() {
  return render(
    <AboutSection profileId="p-owner" isOwnProfile activeSection="work_education" />
  );
}

beforeEach(() => {
  cleanup();
  hoisted.loadOwnerAboutFields.mockReset();
  hoisted.loadSecureAboutFields.mockReset();
  hoisted.getCompanyById.mockReset();
  hoisted.getCollegeById.mockReset();
  hoisted.getHighSchoolById.mockReset();
  hoisted.toast.mockReset();
  hoisted.profileDetailsResult = { data: [], error: null };
  hoisted.placeResult = { data: null, error: null };
  hoisted.familyResult = { data: [], error: null };

  // Institution lookups resolve to no row unless a test overrides them.
  hoisted.getCompanyById.mockResolvedValue({ data: null, error: null });
  hoisted.getCollegeById.mockResolvedValue({ data: null, error: null });
  hoisted.getHighSchoolById.mockResolvedValue({ data: null, error: null });
});

describe('Phase 3G-AL7 Work and Education fallback', () => {
  it('uses the RPC value when profile_details holds an empty string', async () => {
    hoisted.profileDetailsResult = { data: [detail('job_function', '')], error: null };
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady({ function: 'RPC_FUNCTION' }));

    renderWork();

    expect(await screen.findByText('RPC_FUNCTION')).toBeTruthy();
    expect(screen.queryByText('Add information to your work and education section')).toBeNull();
  });

  it('uses the RPC value when profile_details holds a whitespace-only string', async () => {
    hoisted.profileDetailsResult = { data: [detail('job_function', '   ')], error: null };
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady({ function: 'RPC_FUNCTION' }));

    renderWork();

    expect(await screen.findByText('RPC_FUNCTION')).toBeTruthy();
    expect(screen.queryByText('Add information to your work and education section')).toBeNull();
  });

  it('uses the RPC value when profile_details holds null', async () => {
    hoisted.profileDetailsResult = { data: [detail('job_function', null)], error: null };
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady({ function: 'RPC_FUNCTION' }));

    renderWork();

    expect(await screen.findByText('RPC_FUNCTION')).toBeTruthy();
    expect(screen.queryByText('Add information to your work and education section')).toBeNull();
  });

  it('shows the empty state only when both sources have no displayable value', async () => {
    hoisted.profileDetailsResult = { data: [detail('job_function', '')], error: null };
    hoisted.loadOwnerAboutFields.mockResolvedValue(
      ownerReady({ function: null, college: null, high_school: null })
    );

    renderWork();

    expect(
      await screen.findByText('Add information to your work and education section')
    ).toBeTruthy();
  });

  it('uses the profile_details value when the RPC value is null', async () => {
    hoisted.profileDetailsResult = { data: [detail('job_function', 'DETAIL_TITLE')], error: null };
    hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady({ function: null }));

    renderWork();

    expect(await screen.findByText('DETAIL_TITLE')).toBeTruthy();
    expect(screen.queryByText('Add information to your work and education section')).toBeNull();
  });

  it('never renders raw institution ids when names cannot be resolved', async () => {
    hoisted.loadOwnerAboutFields.mockResolvedValue(
      ownerReady({
        function: 'ROLE_ONLY',
        company_id: COMPANY_ID,
        college_id: COLLEGE_ID,
        high_school_id: HIGH_SCHOOL_ID,
      })
    );

    renderWork();

    expect(await screen.findByText('ROLE_ONLY')).toBeTruthy();
    expect(screen.queryByText(COMPANY_ID)).toBeNull();
    expect(screen.queryByText(COLLEGE_ID)).toBeNull();
    expect(screen.queryByText(HIGH_SCHOOL_ID)).toBeNull();
    expect(screen.queryByText(/Study in/)).toBeNull();
    expect(screen.queryByText(/Postgraduate studies in/)).toBeNull();
  });
});
