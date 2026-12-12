// A page left open during a deploy asks for chunk files that no longer exist.
// Vite reports that as `vite:preloadError`; reloading fetches the new build.
const KEY = "staysync:chunk-reload";
// A second failure this soon means reloading did not help, so let it surface.
const RETRY_AFTER_MS = 60_000;

export function reloadOnStaleChunk(
  storage: () => Pick<Storage, "getItem" | "setItem">,
  reload: () => void,
  now = Date.now(),
) {
  try {
    const store = storage();
    if (now - Number(store.getItem(KEY) ?? 0) < RETRY_AFTER_MS) return;
    store.setItem(KEY, String(now));
  } catch {
    return; // Without storage a reload could loop forever.
  }
  reload();
}
