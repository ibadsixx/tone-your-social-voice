// High School autocomplete — Create action regression coverage.
//
// The Create option goes through the real useHighSchools hook and a mocked
// dataClient so the tests cover validation, the in-flight guard, selection of
// the returned record, and visible failure handling.
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const hoisted = vi.hoisted(() => ({
  searchRows: [] as Array<{ id: string; name: string }>,
  searchError: null as null | { code?: string; message: string },
  insertError: null as null | { code?: string; message: string; configCode?: string },
  insertResult: null as null | { id: string; name: string },
  inserts: [] as unknown[],
  insertGate: null as null | { promise: Promise<void>; resolve: () => void },
}));

vi.mock('@/lib/supabase/dataClient', () => {
  const makeQuery = (table: string) => {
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
    query.eq = () => query;
    query.maybeSingle = () => query;
    query.single = () => query;
    query.then = (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) => {
      if (table !== 'high_schools') {
        return Promise.resolve({ data: [], error: null }).then(onFulfilled, onRejected);
      }

      if (operation === 'insert') {
        hoisted.inserts.push(body);
        const run = async () => {
          if (hoisted.insertGate) await hoisted.insertGate.promise;
          if (hoisted.insertError) return { data: null, error: hoisted.insertError };
          const name = (body as Array<{ name: string }> | null)?.[0]?.name ?? '';
          return {
            data: hoisted.insertResult ?? { id: 'new-school-id', name },
            error: null,
          };
        };
        return run().then(onFulfilled, onRejected);
      }

      return Promise.resolve(
        hoisted.searchError
          ? { data: null, error: hoisted.searchError }
          : { data: hoisted.searchRows, error: null }
      ).then(onFulfilled, onRejected);
    };

    return query;
  };

  return {
    dataClient: {
      from: (table: string) => makeQuery(table),
    },
  };
});

import { HighSchoolAutocomplete } from '@/components/HighSchoolAutocomplete';
import type { HighSchool } from '@/hooks/useHighSchools';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function Harness({ onSelected }: { onSelected?: (school: HighSchool | null) => void }) {
  const [value, setValue] = useState<HighSchool | null>(null);
  return (
    <HighSchoolAutocomplete
      label="High School"
      placeholder="Search for a high school…"
      value={value}
      onChange={(school) => {
        setValue(school);
        onSelected?.(school);
      }}
    />
  );
}

function typeName(name: string) {
  const input = screen.getByLabelText('High School');
  fireEvent.change(input, { target: { value: name } });
}

async function showCreateOption(name: string) {
  typeName(name);
  await screen.findByText('No high schools found');
}

beforeEach(() => {
  cleanup();
  hoisted.searchRows = [];
  hoisted.searchError = null;
  hoisted.insertError = null;
  hoisted.insertResult = null;
  hoisted.inserts = [];
  hoisted.insertGate = null;
});

describe('HighSchoolAutocomplete create action', () => {
  it('creates a trimmed school and selects the returned record', async () => {
    const onSelected = vi.fn();
    render(<Harness onSelected={onSelected} />);

    await showCreateOption('  Lycée Dr Benzerdjeb  ');
    fireEvent.click(screen.getByRole('button', { name: /create/i }));

    await waitFor(() => expect(screen.getByText('Lycée Dr Benzerdjeb')).toBeTruthy());

    expect(hoisted.inserts).toHaveLength(1);
    expect(hoisted.inserts[0]).toEqual([{ name: 'Lycée Dr Benzerdjeb' }]);
    expect(onSelected).toHaveBeenCalledWith({
      id: 'new-school-id',
      name: 'Lycée Dr Benzerdjeb',
    });
  });

  it('rejects whitespace-only names instead of inserting an empty school', async () => {
    render(<Harness />);

    typeName('   ');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.queryByText('No high schools found')).toBeNull();
    expect(screen.queryByRole('button', { name: /create/i })).toBeNull();
    expect(hoisted.inserts).toHaveLength(0);
  });

  it('ignores a second Create click while the first insert is still running', async () => {
    const gate = deferred();
    hoisted.insertGate = gate;
    render(<Harness />);

    await showCreateOption('Lycée Dr Benzerdjeb');
    const createButton = screen.getByRole('button', { name: /create/i });

    fireEvent.click(createButton);
    fireEvent.click(createButton);

    await waitFor(() => expect(hoisted.inserts).toHaveLength(1));
    gate.resolve();
    await waitFor(() => expect(screen.getByText('Lycée Dr Benzerdjeb')).toBeTruthy());

    expect(hoisted.inserts).toHaveLength(1);
  });

  it('shows a useful error and selects nothing when the insert fails', async () => {
    hoisted.insertError = { code: '42501', message: 'permission denied for table high_schools' };
    const onSelected = vi.fn();
    render(<Harness onSelected={onSelected} />);

    await showCreateOption('Lycée Dr Benzerdjeb');
    fireEvent.click(screen.getByRole('button', { name: /create/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/unavailable right now/i);
    // The raw database message must not reach the user interface.
    expect(alert.textContent).not.toMatch(/permission denied|42501/i);
    expect(onSelected).not.toHaveBeenCalled();
  });

  it('keeps searching and selecting an existing school working without an insert', async () => {
    hoisted.searchRows = [
      { id: 'school-a', name: 'Lycée Dr Benzerdjeb' },
      { id: 'school-b', name: 'Lycée Ibn Khaldoun' },
    ];
    const onSelected = vi.fn();
    render(<Harness onSelected={onSelected} />);

    typeName('Lycée');
    const option = await screen.findByText('Lycée Dr Benzerdjeb');
    fireEvent.click(option);

    await waitFor(() =>
      expect(onSelected).toHaveBeenCalledWith({ id: 'school-a', name: 'Lycée Dr Benzerdjeb' })
    );
    expect(hoisted.inserts).toHaveLength(0);
  });
});
