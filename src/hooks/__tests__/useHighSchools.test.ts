// Direct unit coverage for the high_schools creation contract.
//
// The autocomplete must never treat an invalid name, a duplicate school, or a
// failed/unusable insert as a successful selection.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const hoisted = vi.hoisted(() => ({
  rows: [] as Array<{ id: string; name: string }>,
  selectError: null as null | { code?: string; message: string },
  insertError: null as null | { code?: string; message: string; configCode?: string },
  insertData: null as unknown,
  inserts: [] as unknown[],
  insertGate: null as null | { promise: Promise<void>; resolve: () => void },
}));

vi.mock('@/lib/supabase/dataClient', () => {
  const makeQuery = () => {
    let operation: 'select' | 'insert' = 'select';
    let body: unknown = null;

    const query: Record<string, unknown> = {};
    query.select = () => query;
    query.insert = (data: unknown) => {
      operation = 'insert';
      body = data;
      return query;
    };
    query.ilike = () => query;
    query.order = () => query;
    query.limit = () => query;
    query.single = () => query;
    query.then = (
      onFulfilled: (value: unknown) => unknown,
      onRejected?: (reason: unknown) => unknown
    ) => {
      const run = async () => {
        if (operation === 'insert') {
          hoisted.inserts.push(body);
          if (hoisted.insertGate) await hoisted.insertGate.promise;
          if (hoisted.insertError) return { data: null, error: hoisted.insertError };
          if (hoisted.insertData !== null) return { data: hoisted.insertData, error: null };
          const name = (body as Array<{ name: string }> | null)?.[0]?.name ?? '';
          return { data: { id: 'created-id', name }, error: null };
        }
        if (hoisted.selectError) return { data: null, error: hoisted.selectError };
        return { data: hoisted.rows, error: null };
      };
      return run().then(onFulfilled, onRejected);
    };

    return query;
  };

  return { dataClient: { from: () => makeQuery() } };
});

import { useHighSchools } from '@/hooks/useHighSchools';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  hoisted.rows = [];
  hoisted.selectError = null;
  hoisted.insertError = null;
  hoisted.insertData = null;
  hoisted.inserts = [];
  hoisted.insertGate = null;
});

describe('useHighSchools createHighSchool', () => {
  it.each(['', '   ', '\n\t '])('rejects the blank name %j without a request', async (name) => {
    const { result } = renderHook(() => useHighSchools());

    let outcome!: Awaited<ReturnType<typeof result.current.createHighSchool>>;
    await act(async () => {
      outcome = await result.current.createHighSchool(name);
    });

    expect(outcome.school).toBeNull();
    expect(outcome.error).toMatch(/at least 2 characters/i);
    expect(hoisted.inserts).toHaveLength(0);
  });

  it('trims the name and returns the row the insert produced', async () => {
    const { result } = renderHook(() => useHighSchools());

    let outcome!: Awaited<ReturnType<typeof result.current.createHighSchool>>;
    await act(async () => {
      outcome = await result.current.createHighSchool('  Lycée Dr Benzerdjeb  ');
    });

    expect(hoisted.inserts).toEqual([[{ name: 'Lycée Dr Benzerdjeb' }]]);
    expect(outcome).toEqual({
      school: { id: 'created-id', name: 'Lycée Dr Benzerdjeb' },
      error: null,
    });
  });

  it('reuses an exact case-insensitive existing school instead of inserting a duplicate', async () => {
    hoisted.rows = [
      { id: 'existing-a', name: 'Lycée Ibn Khaldoun' },
      { id: 'existing-b', name: 'Lycée Dr Benzerdjeb' },
    ];
    const { result } = renderHook(() => useHighSchools());

    let outcome!: Awaited<ReturnType<typeof result.current.createHighSchool>>;
    await act(async () => {
      outcome = await result.current.createHighSchool('lycée dr benzerdjeb');
    });

    expect(outcome).toEqual({
      school: { id: 'existing-b', name: 'Lycée Dr Benzerdjeb' },
      error: null,
    });
    expect(hoisted.inserts).toHaveLength(0);
  });

  it('does not start a second insert while the first is in flight', async () => {
    const gate = deferred();
    hoisted.insertGate = gate;
    const { result } = renderHook(() => useHighSchools());

    let first!: ReturnType<typeof result.current.createHighSchool>;
    let second!: Awaited<ReturnType<typeof result.current.createHighSchool>>;
    await act(async () => {
      first = result.current.createHighSchool('Lycée Dr Benzerdjeb');
      second = await result.current.createHighSchool('Lycée Dr Benzerdjeb');
    });

    expect(second).toMatchObject({ school: null, ignored: true });
    expect(hoisted.inserts).toHaveLength(1);

    gate.resolve();
    let firstOutcome!: Awaited<ReturnType<typeof result.current.createHighSchool>>;
    await act(async () => {
      firstOutcome = await first;
    });
    expect(firstOutcome.school).toEqual({ id: 'created-id', name: 'Lycée Dr Benzerdjeb' });
    expect(hoisted.inserts).toHaveLength(1);
  });

  it('returns a safe error and no school when the insert fails', async () => {
    hoisted.insertError = { code: '42501', message: 'permission denied for table high_schools' };
    const { result } = renderHook(() => useHighSchools());

    let outcome!: Awaited<ReturnType<typeof result.current.createHighSchool>>;
    await act(async () => {
      outcome = await result.current.createHighSchool('Lycée Dr Benzerdjeb');
    });

    expect(outcome.school).toBeNull();
    expect(outcome.error).toMatch(/unavailable right now/i);
    expect(outcome.error).not.toMatch(/permission denied|42501/i);
  });

  it('reports an error when a "successful" insert returns no usable row', async () => {
    hoisted.insertData = { id: null, name: 'Lycée Dr Benzerdjeb' };
    const { result } = renderHook(() => useHighSchools());

    let outcome!: Awaited<ReturnType<typeof result.current.createHighSchool>>;
    await act(async () => {
      outcome = await result.current.createHighSchool('Lycée Dr Benzerdjeb');
    });

    expect(outcome.school).toBeNull();
    expect(outcome.error).toBeTruthy();
  });
});
