import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { DEMO_STORAGE_KEY, demoStorageKey } from "./demoTab";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY environment variables. " +
      "Copy .env.example to .env and fill in your Supabase project credentials.",
  );
}

// Every tab keeps its own login in sessionStorage under a per-tab key, so
// guest, admin and super admin can be open side by side. The login ends when
// the tab closes. If storage is blocked, fall back to the shared default.
function perTabAuthOptions() {
  try {
    const stored = window.sessionStorage.getItem(DEMO_STORAGE_KEY);
    const key = demoStorageKey(stored, () => crypto.randomUUID());
    window.sessionStorage.setItem(DEMO_STORAGE_KEY, key);
    return { storage: window.sessionStorage, storageKey: key };
  } catch {
    return undefined;
  }
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: perTabAuthOptions(),
});
