/** Per-tab login for side-by-side role demos. Opt in with `?demo` in the URL. */

export const DEMO_STORAGE_KEY = "staysync-demo-storage-key";

export function isDemoRequest(search: string): boolean {
  return new URLSearchParams(search).has("demo");
}

export function demoStorageKey(
  existing: string | null,
  makeId: () => string,
): string {
  return existing || `sb-staysync-demo-${makeId()}`;
}
