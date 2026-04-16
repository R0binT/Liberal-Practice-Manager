import { useCallback, useEffect, useMemo, useState } from 'react';

import { getPatientById, listPatientsPage } from '@/application-client/patients-client';

import type { Patient } from '../../shared/types';

const SEARCH_DEBOUNCE_MS = 350;
const OPTION_PAGE_SIZE = 100;
const MAX_SELECT_SLICE = 10;

export type UseDebouncedPatientOptionsResult = {
  /** Trimmed search string after debounce (matches the last `listPatientsPage` query). */
  readonly debouncedSearchQuery: string;
  /** First page of patients matching the debounced search (server-side filter). */
  readonly optionPatients: readonly Patient[];
  /** Options passed into SearchableSelect (capped + selected row kept visible). */
  readonly filteredSelectPatients: readonly Patient[];
  /** Resolved patient for the current `selectedPatientId` (from options or `getPatientById`). */
  readonly selectedPatient: Patient | undefined;
  /** Total matches for the current debounced query (from persistence). */
  readonly directoryTotalCount: number;
  /** Refetch the option page (e.g. after creating a patient). */
  readonly refreshPatientOptions: () => Promise<void>;
};

/**
 * Loads patient picker data on demand via {@link listPatientsPage} (debounced search),
 * without prefetching the full directory into memory.
 */
export const useDebouncedPatientOptions = (
  patientSearchQuery: string,
  selectedPatientId: number | null
): UseDebouncedPatientOptionsResult => {
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [optionPatients, setOptionPatients] = useState<Patient[]>([]);
  const [directoryTotalCount, setDirectoryTotalCount] = useState(0);
  const [fetchVersion, setFetchVersion] = useState(0);
  const [selectedSnapshot, setSelectedSnapshot] = useState<Patient | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(patientSearchQuery.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [patientSearchQuery]);

  useEffect(() => {
    let cancelled = false;
    const run = async (): Promise<void> => {
      try {
        const page = await listPatientsPage({
          searchQuery: debouncedQuery,
          sortBy: 'lastname-asc',
          page: 0,
          pageSize: OPTION_PAGE_SIZE,
        });
        if (cancelled) {
          return;
        }
        setOptionPatients(page.patients);
        setDirectoryTotalCount(page.totalCount);
      } catch (error) {
        console.error('listPatientsPage (picker) failed:', error);
        if (!cancelled) {
          setOptionPatients([]);
          setDirectoryTotalCount(0);
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, fetchVersion]);

  useEffect(() => {
    if (selectedPatientId == null) {
      setSelectedSnapshot(null);
      return;
    }
    const fromList = optionPatients.find(p => p.id === selectedPatientId);
    if (fromList) {
      setSelectedSnapshot(fromList);
      return;
    }
    let cancelled = false;
    const run = async (): Promise<void> => {
      const row = await getPatientById(selectedPatientId);
      if (!cancelled && row) {
        setSelectedSnapshot(row);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [selectedPatientId, optionPatients]);

  const filteredSelectPatients = useMemo((): readonly Patient[] => {
    const base = optionPatients.slice(0, MAX_SELECT_SLICE);
    if (selectedPatientId == null) {
      return base;
    }
    if (base.some(p => p.id === selectedPatientId)) {
      return base;
    }
    if (selectedSnapshot != null && selectedSnapshot.id === selectedPatientId) {
      return [selectedSnapshot, ...base];
    }
    return base;
  }, [optionPatients, selectedPatientId, selectedSnapshot]);

  const selectedPatient = useMemo((): Patient | undefined => {
    if (selectedPatientId == null) {
      return undefined;
    }
    if (selectedSnapshot != null && selectedSnapshot.id === selectedPatientId) {
      return selectedSnapshot;
    }
    return optionPatients.find(p => p.id === selectedPatientId);
  }, [selectedPatientId, selectedSnapshot, optionPatients]);

  const refreshPatientOptions = useCallback(async (): Promise<void> => {
    setFetchVersion(v => v + 1);
  }, []);

  return {
    debouncedSearchQuery: debouncedQuery,
    optionPatients,
    filteredSelectPatients,
    selectedPatient,
    directoryTotalCount,
    refreshPatientOptions,
  };
};
