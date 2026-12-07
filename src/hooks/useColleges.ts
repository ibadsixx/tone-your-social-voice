import { useState, useEffect, useRef } from 'react';
import { dataClient } from '@/lib/supabase/dataClient';

export interface College {
  id: string;
  name: string;
}

export const useColleges = () => {
  const [colleges, setColleges] = useState<College[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fetchedRef = useRef(false);

  useEffect(() => {
    // StrictMode runs effects twice in development; only fetch once per mount.
    if (fetchedRef.current) return;
    fetchedRef.current = true;
    void fetchColleges();
  }, []);

  const fetchColleges = async () => {
    try {
      setLoading(true);
      const { data, error } = await dataClient
        .from('colleges')
        .select('id, name')
        .order('name');

      if (error) throw error;

      setColleges(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  return {
    colleges,
    loading,
    error,
    refetch: fetchColleges,
  };
};