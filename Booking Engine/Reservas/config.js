// ============================================================
// ROOMDESK — BOOKING ENGINE — CONFIGURACIÓN COMPARTIDA
// ============================================================
// ⚠️ IMPORTANTE: este sitio es público, SIN login.
// Usa SIEMPRE la anon key de Supabase aquí, NUNCA la service_role key.
// La anon key se obtiene en: Supabase Dashboard → Settings → API → anon/public
//
// Este archivo se carga ANTES de script.js y mi-reserva.js — ambos
// dependen de supabaseClient, PROPERTIES y formatDate definidos acá.
// ============================================================

const SUPABASE_URL = 'https://unkbcfqmgvfmxyvlcqpc.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVua2JjZnFtZ3ZmbXh5dmxjcXBjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk5MjY1ODQsImV4cCI6MjA5NTUwMjU4NH0.EeQ2srU-Ovni96AXSd_ZWblZMNgN1qwJYbUjCiBoiJE';

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ============================================================
// PROPIEDADES
// ============================================================
const PROPERTIES = [
    {
        id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        name: 'Hotel Oasis',
        meta: 'Habitaciones dobles, triples y suites'
    },
    {
        id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
        name: 'Hostal El Portal',
        meta: 'Dormitorios compartidos y privados'
    }
];

// ============================================================
// HELPERS COMPARTIDOS
// ============================================================
function formatDate(dateStr) {
    const [year, month, day] = dateStr.split('-');
    const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    return `${day} ${months[parseInt(month, 10) - 1]} ${year}`;
}

function getPropertyName(propertyId) {
    const prop = PROPERTIES.find(p => p.id === propertyId);
    return prop ? prop.name : '';
}