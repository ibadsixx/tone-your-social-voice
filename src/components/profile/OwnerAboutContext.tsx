// Phase 3G-AL3 — shared owner About data for the About subpages.
//
// `AboutSection` performs the single owner-only RPC read (or the fail-closed
// visitor read) and provides the result to the section bodies it mounts. This
// keeps Contact, Details, Family, Work/Education and Overview from issuing the
// same zero-argument owner RPC independently.
//
// The context carries authorized data only. It never decides authorization:
// the database already derived identity from Central Auth and returned only
// what this viewer may read.

import { createContext, useContext } from 'react';
import type { AboutSecureDataStatus } from '@/api/profileAbout';

export interface OwnerAboutSnapshot {
  status: AboutSecureDataStatus;
  fields: Readonly<Record<string, unknown>>;
  visibleFields: readonly string[];
  visibilitySettings: Readonly<Record<string, string | null>>;
  /** Re-run the parent's secure read after an edit. */
  refresh: () => void | Promise<void>;
}

export const OwnerAboutContext = createContext<OwnerAboutSnapshot | null>(null);

/**
 * Returns the parent-provided About snapshot, or null when a section is used
 * on its own. Components keep their self-loading fallback for that case.
 */
export function useOwnerAboutContext(): OwnerAboutSnapshot | null {
  return useContext(OwnerAboutContext);
}
