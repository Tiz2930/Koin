import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL =
    import.meta.env.VITE_SUPABASE_URL || "https://avsxmcnubvobhnuxutmz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    "sb_publishable_Gx-vNmcyGRLmuNi6jNrGYA_UXxM7hO8";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

// Alias opcional por si algún archivo importa supabaseClient
export const supabaseClient = supabase;