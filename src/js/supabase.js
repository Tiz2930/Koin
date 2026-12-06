// Reemplazá TU_PROJECT_URL por la URL real de tu proyecto en Supabase
const SUPABASE_URL = "https://avsxmcnubvobhnuxutmz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Gx-vNmcyGRLmuNi6jNrGYA_UXxM7hO8";

// Crea el cliente de Supabase usando el SDK global cargado desde el HTML
const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);