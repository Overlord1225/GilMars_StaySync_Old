/** Per-tab login for side-by-side role demos. Every tab gets its own storage key. */

export const DEMO_STORAGE_KEY = "staysync-demo-storage-key";

export function demoStorageKey(
  existing: string | null,
  makeId: () => string,
): string {
  return existing || `sb-staysync-demo-${makeId()}`;
}
