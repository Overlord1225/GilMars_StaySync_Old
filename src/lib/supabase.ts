import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { DEMO_STORAGE_KEY, demoStorageKey, isDemoRequest } from "./demoTab";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY environment variables. " +
      "Copy .env.example to .env and fill in your Supabase project credentials.",
  );
}

// Demo tabs (opened with ?demo) keep their own login in sessionStorage under a
// per-tab key, so guest, admin and super admin can be open side by side.
// Everyone else uses the default shared localStorage session.
function demoAuthOptions() {
  try {
    const stored = window.sessionStorage.getItem(DEMO_STORAGE_KEY);
    if (!stored && !isDemoRequest(window.location.search)) return undefined;
    const key = demoStorageKey(stored, () => crypto.randomUUID());
    window.sessionStorage.setItem(DEMO_STORAGE_KEY, key);
    return { storage: window.sessionStorage, storageKey: key };
  } catch {
    return undefined;
  }
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: demoAuthOptions(),
});
