// High School selection persistence regression coverage.
//
// This drives the real AboutSection Work and Education editor, the real
// HighSchoolAutocomplete and the real useHighSchools hook. The data layer is
// mocked so the test can assert exactly what is sent to `profiles` and what the
// form displays after the save-triggered reload.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const hoisted = vi.hoisted(() => ({
  loadOwnerAboutFields: vi.fn(),
  loadSecureAboutFields: vi.fn(),
  getCompanyById: vi.fn(),
  getCollegeById: vi.fn(),
  getHighSchoolById: vi.fn(),
  toast: vi.fn(),
  highSchoolRows: [] as Array<{ id: string; name: string }>,
  inserts: [] as unknown[],
  profileUpdates: [] as Array<Record<string, unknown>>,
  detailsResult: { data: [] as unknown, error: null as unknown },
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
  useProfile: () => ({
    profile: { id: 'p-owner', username: 'owner', display_name: 'Owner', bio: null },
    loading: false,
  }),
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
  type Hoisted = typeof hoisted;
  const makeQuery = (table: string, state: Hoisted) => {
    let operation: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let payload: unknown = null;

    const value = () => {
      if (table === 'high_schools') {
        if (operation === 'insert') {
          state.inserts.push(payload);
          const name = (payload as Array<{ name: string }> | null)?.[0]?.name ?? '';
          const row = { id: '33333333-3333-4333-8333-333333333333', name };
          state.highSchoolRows.push(row);
          return { data: row, error: null };
        }
        return { data: state.highSchoolRows, error: null };
      }
      if (table === 'profiles' && operation === 'update') {
        state.profileUpdates.push(payload as Record<string, unknown>);
        return { data: null, error: null };
      }
      if (table === 'profile_details') return state.detailsResult;
      return { data: null, error: null };
    };

    const query: Record<string, unknown> = {};
    query.select = () => query;
    query.insert = (data: unknown) => {
      operation = 'insert';
      payload = data;
      return query;
    };
    query.update = (data: unknown) => {
      operation = 'update';
      payload = data;
      return query;
    };
    query.delete = () => {
      operation = 'delete';
      return query;
    };
    query.eq = () => query;
    query.ilike = () => query;
    query.order = () => query;
    query.limit = () => query;
    query.maybeSingle = () => query;
    query.single = () => query;
    query.then = (
      onFulfilled: (v: unknown) => unknown,
      onRejected?: (reason: unknown) => unknown
    ) => Promise.resolve(value()).then(onFulfilled, onRejected);

    return query;
  };

  return {
    dataClient: {
      from: (table: string) => makeQuery(table, hoisted),
      auth: {
        getUser: () => Promise.resolve({ data: { user: { id: 'p-owner' } }, error: null }),
      },
    },
  };
});

import AboutSection from '@/components/AboutSection';

const HIGH_SCHOOL_ID = '33333333-3333-4333-8333-333333333333';
const HIGH_SCHOOL_NAME = 'Lycée Dr Benzerdjeb';

function ownerReady(fields: Record<string, unknown>) {
  return {
    status: 'ready' as const,
    fields,
    visibleFields: [],
    visibilitySettings: {},
  };
}

beforeEach(() => {
  cleanup();
  hoisted.loadOwnerAboutFields.mockReset();
  hoisted.loadSecureAboutFields.mockReset();
  hoisted.getCompanyById.mockReset();
  hoisted.getCollegeById.mockReset();
  hoisted.getHighSchoolById.mockReset();
  hoisted.toast.mockReset();
  hoisted.highSchoolRows = [];
  hoisted.inserts = [];
  hoisted.profileUpdates = [];
  hoisted.detailsResult = { data: [], error: null };

  hoisted.getCompanyById.mockResolvedValue({ data: null, error: null });
  hoisted.getCollegeById.mockResolvedValue({ data: null, error: null });
  // A reload only knows the saved foreign key; the display name must come from
  // this lookup, never from the UUID.
  hoisted.getHighSchoolById.mockImplementation((id: string) =>
    Promise.resolve({
      data: id === HIGH_SCHOOL_ID ? { id: HIGH_SCHOOL_ID, name: HIGH_SCHOOL_NAME } : null,
      error: null,
    })
  );
});

describe('High School selection save and reload', () => {
  it('assigns the created school id to high_school_id and restores it after reload', async () => {
    hoisted.loadOwnerAboutFields
      // Initial load: nothing saved yet.
      .mockResolvedValueOnce(ownerReady({ function: null }))
      // Post-save reload: the database now returns the saved foreign key.
      .mockResolvedValue(ownerReady({ function: null, high_school_id: HIGH_SCHOOL_ID }));

    render(<AboutSection profileId="p-owner" isOwnProfile activeSection="work_education" />);

    expect(await screen.findByText('Add information to your work and education section')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /edit/i }));

    const input = await screen.findByLabelText('High School');
    fireEvent.change(input, { target: { value: HIGH_SCHOOL_NAME } });

    fireEvent.click(await screen.findByRole('button', { name: /^create/i }));

    // Success selects the row returned by the insert, so its name renders as the
    // selected value before saving.
    expect(await screen.findByText(HIGH_SCHOOL_NAME)).toBeTruthy();
    expect(hoisted.inserts).toEqual([[{ name: HIGH_SCHOOL_NAME }]]);

    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(hoisted.profileUpdates).toHaveLength(1));
    expect(hoisted.profileUpdates[0]).toMatchObject({ high_school_id: HIGH_SCHOOL_ID });

    // The reload resolves the saved id to its name instead of showing the UUID.
    expect(await screen.findByText(`Postgraduate studies in ${HIGH_SCHOOL_NAME}`)).toBeTruthy();
    expect(screen.queryByText(HIGH_SCHOOL_ID)).toBeNull();
  });
});
