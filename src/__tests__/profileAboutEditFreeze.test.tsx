// Phase 3G — About edit freeze regression and instrumentation.
//
// Opening the Work and Education editor mounts CompanyAutocomplete, which loads
// the company list on mount. That effect used to depend on an unstable callback
// recreated every render, so each fetch/state update restarted the effect and
// produced an unbounded request/render loop. These tests click Edit through the
// real AboutSection, measure the click-to-form latency, and count requests and
// renders to prove every About editor settles instead of looping.
import { Profiler } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const hoisted = vi.hoisted(() => ({
  loadOwnerAboutFields: vi.fn(),
  getCompanyById: vi.fn(),
  getCollegeById: vi.fn(),
  getHighSchoolById: vi.fn(),
  toast: vi.fn(),
  requests: {} as Record<string, number>,
  profileDetailsResult: { data: [] as unknown, error: null as unknown },
  companiesResult: {
    data: [{ id: 'company-1', name: 'ACME', type: 'Company' }] as unknown,
    error: null as unknown,
  },
  collegesResult: {
    data: [{ id: 'college-1', name: 'STATE_COLLEGE' }] as unknown,
    error: null as unknown,
  },
}));

vi.mock('@/api/profileAbout', () => ({
  loadOwnerAboutFields: (...args: unknown[]) => hoisted.loadOwnerAboutFields(...args),
  loadSecureAboutFields: vi.fn(),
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
  const makeQuery = (table: string) => {
    hoisted.requests[table] = (hoisted.requests[table] ?? 0) + 1;
    const result = () => {
      if (table === 'profile_details') return hoisted.profileDetailsResult;
      if (table === 'companies') return hoisted.companiesResult;
      if (table === 'colleges') return hoisted.collegesResult;
      return { data: [], error: null };
    };
    const query: Record<string, unknown> = {};
    query.select = () => query;
    query.eq = () => query;
    query.or = () => query;
    query.in = () => query;
    query.order = () => query;
    query.ilike = () => query;
    query.limit = () => query;
    query.maybeSingle = () => Promise.resolve(result());
    query.single = () => Promise.resolve(result());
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
import type { AboutSectionId } from '@/lib/profileAbout';

const COMPANY_ID = '11111111-1111-4111-8111-111111111111';
const COLLEGE_ID = '22222222-2222-4222-8222-222222222222';
const HIGH_SCHOOL_ID = '33333333-3333-4333-8333-333333333333';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function ownerReady(fields: Record<string, unknown>) {
  return {
    status: 'ready' as const,
    fields,
    visibleFields: [] as string[],
    visibilitySettings: {} as Record<string, string>,
  };
}

const ownerFields = {
  function: 'ROLE',
  company_id: COMPANY_ID,
  college_id: COLLEGE_ID,
  high_school_id: HIGH_SCHOOL_ID,
  email: 'owner@example.com',
  phone_country_code: '+1',
  phone_number: '5551234567',
  gender: 'female',
  pronouns: 'she/her',
  relationship_status: 'single',
  about_you: 'OWNER_ABOUT_YOU',
  name_pronunciation: 'OWNER_PRONUNCIATION',
  current_city: 'BOSTON',
  hometown: 'SALEM',
};

function renderAbout(section: AboutSectionId, onRender?: () => void) {
  return render(
    <Profiler id="about" onRender={() => onRender?.()}>
      <AboutSection profileId="p-owner" isOwnProfile activeSection={section} />
    </Profiler>
  );
}

function renderAboutUncontrolled(onRender?: () => void) {
  return render(
    <Profiler id="about" onRender={() => onRender?.()}>
      <AboutSection profileId="p-owner" isOwnProfile />
    </Profiler>
  );
}

function snapshotRequests() {
  return { ...hoisted.requests };
}

function delta(table: string, before: Record<string, number>) {
  return (hoisted.requests[table] ?? 0) - (before[table] ?? 0);
}

beforeEach(() => {
  cleanup();
  hoisted.loadOwnerAboutFields.mockReset();
  hoisted.getCompanyById.mockReset();
  hoisted.getCollegeById.mockReset();
  hoisted.getHighSchoolById.mockReset();
  hoisted.toast.mockReset();
  hoisted.requests = {};
  hoisted.profileDetailsResult = { data: [], error: null };

  hoisted.loadOwnerAboutFields.mockResolvedValue(ownerReady(ownerFields));
  hoisted.getCompanyById.mockResolvedValue({ data: { name: 'OWNER_COMPANY' }, error: null });
  hoisted.getCollegeById.mockResolvedValue({ data: { name: 'OWNER_COLLEGE' }, error: null });
  hoisted.getHighSchoolById.mockResolvedValue({ data: { name: 'OWNER_HIGH_SCHOOL' }, error: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Phase 3G About edit freeze', () => {
  it('opens Work and Education immediately and loads each institution list once', async () => {
    let renders = 0;
    renderAbout('work_education', () => {
      renders += 1;
    });

    expect(await screen.findByText('ROLE at OWNER_COMPANY')).toBeTruthy();
    await waitFor(() => expect(hoisted.loadOwnerAboutFields).toHaveBeenCalled());

    const before = snapshotRequests();
    const started = performance.now();
    fireEvent.click(screen.getByRole('button', { name: /edit/i }));

    // The form must be usable straight away; it cannot wait for list requests.
    expect(await screen.findByText('Function')).toBeTruthy();
    expect(screen.getByText('Company')).toBeTruthy();
    expect(screen.getByText('College')).toBeTruthy();
    expect(screen.getByText('High School')).toBeTruthy();
    const visibleMs = performance.now() - started;

    // Instrumentation recorded for the fix report.
    expect(visibleMs).toBeLessThan(1500);

    // Exactly one list request per institution on this editor mount.
    await waitFor(() => expect(delta('companies', before)).toBe(1));
    await waitFor(() => expect(delta('colleges', before)).toBe(1));
    expect(delta('high_schools', before)).toBe(0);

    // No runaway loop: the request and render counts must stay flat.
    const settledRequests = snapshotRequests();
    const settledRenders = renders;
    await delay(250);
    expect(hoisted.requests).toEqual(settledRequests);
    expect(renders - settledRenders).toBeLessThan(5);

    console.log(
      `[about-edit] work_education visible in ${visibleMs.toFixed(1)}ms, ` +
        `renders=${renders}, companies=${hoisted.requests.companies ?? 0}, ` +
        `colleges=${hoisted.requests.colleges ?? 0}`
    );
  });

  it('cancelling an edit does not re-read the owner RPC or profile_details', async () => {
    renderAbout('work_education');
    expect(await screen.findByText('ROLE at OWNER_COMPANY')).toBeTruthy();

    const rpcCalls = hoisted.loadOwnerAboutFields.mock.calls.length;
    const before = snapshotRequests();

    fireEvent.click(screen.getByRole('button', { name: /edit/i }));
    expect(await screen.findByText('Function')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(await screen.findByText('ROLE at OWNER_COMPANY')).toBeTruthy();

    await delay(150);
    expect(hoisted.loadOwnerAboutFields.mock.calls.length).toBe(rpcCalls);
    expect(delta('profile_details', before)).toBe(0);
  });

  it('does not accumulate company requests when edit is cancelled and reopened', async () => {
    renderAbout('work_education');
    expect(await screen.findByText('ROLE at OWNER_COMPANY')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /edit/i }));
    expect(await screen.findByText('Function')).toBeTruthy();
    await waitFor(() => expect(hoisted.requests.companies).toBe(1));

    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(await screen.findByText('ROLE at OWNER_COMPANY')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /edit/i }));
    expect(await screen.findByText('Function')).toBeTruthy();
    await waitFor(() => expect(hoisted.requests.companies).toBe(2));
    await delay(150);

    // One request per editor mount, never a runaway increase.
    expect(hoisted.requests.companies).toBe(2);
  });

  it('opens Places Lived without loading institution lists or geocoding on mount', async () => {
    hoisted.profileDetailsResult = {
      data: [{ section: 'places', field_name: 'current_city', field_value: 'BOSTON' }],
      error: null,
    };
    const fetchMock = vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve([]) })
    );
    vi.stubGlobal('fetch', fetchMock);

    renderAbout('places');
    const editButton = await screen.findByRole('button', { name: /edit/i });
    const before = snapshotRequests();
    fireEvent.click(editButton);

    expect(await screen.findByText('Current City')).toBeTruthy();
    expect(screen.getByText('Hometown')).toBeTruthy();

    // Wait past the 300ms geocoder debounce.
    await delay(400);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(delta('companies', before)).toBe(0);
    expect(delta('colleges', before)).toBe(0);
    expect(delta('high_schools', before)).toBe(0);

    const settled = snapshotRequests();
    await delay(200);
    expect(hoisted.requests).toEqual(settled);
  });

  it('renders Contact Information without a request loop', async () => {
    renderAbout('contact');

    expect((await screen.findAllByText('Contact Information')).length).toBeGreaterThan(0);
    expect(await screen.findByRole('button', { name: /save changes/i })).toBeTruthy();

    await delay(250);
    const settled = snapshotRequests();
    await delay(250);
    expect(hoisted.requests).toEqual(settled);
  });

  it('opens the Family and Relationships editor without a request loop', async () => {
    renderAbout('family');

    const editButton = await screen.findByRole('button', { name: /edit/i });
    const before = snapshotRequests();
    fireEvent.click(editButton);

    expect(await screen.findByRole('button', { name: /save/i })).toBeTruthy();

    await delay(250);
    const settled = snapshotRequests();
    await delay(250);
    expect(hoisted.requests).toEqual(settled);
    expect(delta('companies', before)).toBe(0);
  });

  it('opens a Details About You editor without a request loop', async () => {
    renderAbout('details');

    const editButtons = await screen.findAllByRole('button', { name: /edit/i });
    const before = snapshotRequests();
    fireEvent.click(editButtons[0]);

    expect(await screen.findByText('Tell people about yourself')).toBeTruthy();

    await delay(250);
    const settled = snapshotRequests();
    await delay(250);
    expect(hoisted.requests).toEqual(settled);
    expect(delta('companies', before)).toBe(0);
  });

  it('switching between About sections does not multiply requests', async () => {
    let renders = 0;
    renderAboutUncontrolled(() => {
      renders += 1;
    });

    const openSection = async (label: string) => {
      fireEvent.click(await screen.findByRole('button', { name: label }));
    };

    await openSection('Work and Education');
    fireEvent.click(await screen.findByRole('button', { name: /^edit$/i }));
    expect(await screen.findByText('Function')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));

    await openSection('Places Lived');
    fireEvent.click(await screen.findByRole('button', { name: /^edit$/i }));
    expect(await screen.findByText('Current City')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));

    await openSection('Contact Information');
    expect((await screen.findAllByText('Contact Information')).length).toBeGreaterThan(0);

    await openSection('Family and Relationships');
    expect(await screen.findByRole('button', { name: /^edit$/i })).toBeTruthy();

    await openSection('Details About You');
    expect((await screen.findAllByRole('button', { name: /^edit$/i })).length).toBeGreaterThan(0);

    await openSection('Work and Education');
    expect(await screen.findByText('ROLE at OWNER_COMPANY')).toBeTruthy();

    // Returning to Work must not mount the autocompletes again or refetch.
    expect(hoisted.requests.companies ?? 0).toBe(1);
    expect(hoisted.requests.colleges ?? 0).toBe(1);
    expect(hoisted.requests.high_schools ?? 0).toBe(0);

    await delay(250);
    const settled = snapshotRequests();
    const settledRenders = renders;
    await delay(250);
    expect(hoisted.requests).toEqual(settled);
    expect(renders - settledRenders).toBeLessThan(5);
  });
});
