import { useCallback, useState } from 'react';
import { dataClient } from '@/lib/supabase/dataClient';

export interface Company {
  id: string;
  name: string;
  type: string;
}

export const useCompanyOperations = () => {
  const [loading, setLoading] = useState(false);

  // These callbacks are returned to components and used in effect dependency
  // arrays. They must keep a stable identity, otherwise an effect that loads on
  // mount re-runs after each state update it causes and loops forever.
  const getAllCompanies = useCallback(async (): Promise<Company[]> => {
    setLoading(true);
    try {
      const { data, error } = await dataClient
        .from('companies')
        .select('id, name, type')
        .order('name');
      
      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching companies:', error);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const searchCompanies = useCallback(async (query: string): Promise<Company[]> => {
    if (!query || query.length < 2) {
      return [];
    }

    setLoading(true);
    try {
      const trimmedQuery = query.trim().toLowerCase();
      const { data, error } = await dataClient
        .from('companies')
        .select('id, name, type')
        .ilike('name', `%${trimmedQuery}%`)
        .limit(8);
      
      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error searching companies:', error);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const createCompany = useCallback(async (name: string, type: string): Promise<Company | null> => {
    try {
      const { data, error } = await dataClient
        .from('companies')
        .insert({
          name: name.trim(),
          type
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error creating company:', error);
      return null;
    }
  }, []);

  const getCompanyById = useCallback(async (id: string): Promise<Company | null> => {
    if (!id) return null;

    try {
      const { data, error } = await dataClient
        .from('companies')
        .select('id, name, type')
        .eq('id', id)
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching company:', error);
      return null;
    }
  }, []);

  return {
    getAllCompanies,
    searchCompanies,
    createCompany,
    getCompanyById,
    loading
  };
};