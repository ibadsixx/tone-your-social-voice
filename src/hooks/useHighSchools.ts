import { useCallback, useRef, useState } from 'react';
import { dataClient } from '@/lib/supabase/dataClient';

export interface HighSchool {
  id: string;
  name: string;
}

export interface CreateHighSchoolResult {
  school: HighSchool | null;
  /** Human-readable, safe to show in the form. Never contains database details. */
  error: string | null;
  /** True when a second call was ignored because one was already running. */
  ignored?: boolean;
}

const MIN_NAME_LENGTH = 2;
const DUPLICATE_LOOKUP_LIMIT = 10;

function errorCode(error: unknown): string {
  if (error && typeof error === 'object') {
    const record = error as { configCode?: unknown; code?: unknown };
    if (typeof record.configCode === 'string' && record.configCode) return record.configCode;
    if (typeof record.code === 'string' && record.code) return record.code;
  }
  return 'unknown';
}

function isExactName(candidate: HighSchool, name: string): boolean {
  return candidate.name.trim().toLowerCase() === name.toLowerCase();
}

export const useHighSchools = () => {
  const [highSchools, setHighSchools] = useState<HighSchool[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  // Synchronous guard: two clicks dispatched before React re-renders can both
  // reach the handler, so state alone cannot prevent a duplicate insert.
  const creatingRef = useRef(false);

  const searchHighSchools = useCallback(async (searchTerm: string) => {
    const term = searchTerm.trim();
    // A search needs a real term. Whitespace is not a search term.
    if (term.length < MIN_NAME_LENGTH) {
      setHighSchools([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await dataClient
        .from('high_schools')
        .select('id, name')
        .ilike('name', `%${term}%`)
        .order('name')
        .limit(10);

      if (error) throw error;
      setHighSchools(data || []);
    } catch (error) {
      // Search failures are not creation failures. Keep the list empty so the
      // "No high schools found" create affordance remains usable.
      console.error('Error searching high schools', { code: errorCode(error) });
      setHighSchools([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const createHighSchool = useCallback(async (rawName: string): Promise<CreateHighSchoolResult> => {
    const name = rawName.trim();

    if (name.length < MIN_NAME_LENGTH) {
      return {
        school: null,
        error: `Enter at least ${MIN_NAME_LENGTH} characters for the high school name.`,
      };
    }

    if (creatingRef.current) {
      // The first request owns the result. Do not start a second insert.
      return { school: null, error: null, ignored: true };
    }

    creatingRef.current = true;
    setCreating(true);

    try {
      // The table has no unique constraint on name, so a best-effort lookup
      // prevents the common duplicate when the user creates the same school
      // twice. Exact case-insensitive name equality is required before reuse.
      const lookup = await dataClient
        .from('high_schools')
        .select('id, name')
        .ilike('name', name)
        .limit(DUPLICATE_LOOKUP_LIMIT);

      if (lookup.error) throw lookup.error;

      const existing = (lookup.data ?? []).find((school) => isExactName(school, name));
      if (existing) {
        setHighSchools((previous) =>
          previous.some((school) => school.id === existing.id)
            ? previous
            : [existing, ...previous]
        );
        return { school: existing, error: null };
      }

      const { data, error } = await dataClient
        .from('high_schools')
        .insert([{ name }])
        .select('id, name')
        .single();

      if (error) throw error;

      if (!data || typeof data.id !== 'string' || !data.id || typeof data.name !== 'string') {
        // A successful HTTP response without the created row is still a failed
        // creation; never fabricate a school or pass an unusable value back.
        throw new Error('created_school_missing');
      }

      setHighSchools((previous) =>
        previous.some((school) => school.id === data.id) ? previous : [data, ...previous]
      );

      return { school: data, error: null };
    } catch (error) {
      const code = errorCode(error);
      console.error('Error creating high school', { code });
      return {
        school: null,
        error:
          code === 'unknown'
            ? 'Could not create the high school. Please try again.'
            : 'High school creation is unavailable right now. Please try again.',
      };
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }, []);

  return {
    highSchools,
    loading,
    creating,
    searchHighSchools,
    createHighSchool,
  };
};
