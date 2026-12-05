import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL ||
  "https://mplsbaioqeyqzwoxwkyo.supabase.co";
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1wbHNiYWlvcWV5cXp3b3h3a3lvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg4ODgxNDMsImV4cCI6MjA4NDQ2NDE0M30.fgtX9_Ncv-5kNU-LgeSpdQPanifEtflJluVEaLuliMQ";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});
