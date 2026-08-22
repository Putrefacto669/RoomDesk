// ============================================================
// Supabase Edge Function — send-checkin-reminders
// Se ejecuta 1 vez al día (disparado por pg_cron, ver
// schedule-reminders.sql). Busca reservas confirmadas cuyo
// check-in es MAÑANA y todavía no recibieron recordatorio, y les
// manda un correo vía la API REST de EmailJS (la misma cuenta que
// ya usa el Booking Engine).
//
// DESPLIEGUE:
//   supabase functions deploy send-checkin-reminders
//
// SECRETS REQUERIDOS (Supabase Dashboard → Edge Functions → Secrets):
//   SUPABASE_SERVICE_ROLE_KEY  → la key NUEVA, después de rotarla
//   EMAILJS_PRIVATE_KEY        → EmailJS Dashboard → Account → General
//                                 → "Private Key" (distinta a la Public Key
//                                 que usa el Booking Engine)
//   EMAILJS_SERVICE_ID         → el mismo que ya usan (service_xxxxx)
//   EMAILJS_TEMPLATE_ID_REMINDER → crear una plantilla NUEVA en EmailJS
//                                 específica para el recordatorio (puede
//                                 ser distinta a la de confirmación)
//
// Nota sobre seguridad: este archivo SÍ usa la service_role key —
// y está BIEN acá, porque este código nunca llega al navegador de
// nadie. Corre en el servidor de Supabase, invisible para el
// público. Es exactamente lo opuesto de lo que pasó por error en
// Dashboard/script.js y Login/main.js — ahí SÍ era un problema
// porque esos archivos SÍ se descargan al navegador del usuario.
// ============================================================

const SUPABASE_URL          = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY      = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const EMAILJS_PRIVATE_KEY   = Deno.env.get("EMAILJS_PRIVATE_KEY");
const EMAILJS_SERVICE_ID    = Deno.env.get("EMAILJS_SERVICE_ID");
const EMAILJS_TEMPLATE_ID   = Deno.env.get("EMAILJS_TEMPLATE_ID_REMINDER");
const EMAILJS_PUBLIC_KEY    = Deno.env.get("EMAILJS_PUBLIC_KEY");

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, content-type",
};

Deno.serve(async (req: Request) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { status: 200, headers: corsHeaders });
    }

    const missing = [];
    if (!SUPABASE_URL) missing.push("SUPABASE_URL");
    if (!SERVICE_ROLE_KEY) missing.push("SUPABASE_SERVICE_ROLE_KEY");
    if (!EMAILJS_PRIVATE_KEY) missing.push("EMAILJS_PRIVATE_KEY");
    if (!EMAILJS_SERVICE_ID) missing.push("EMAILJS_SERVICE_ID");
    if (!EMAILJS_TEMPLATE_ID) missing.push("EMAILJS_TEMPLATE_ID_REMINDER");
    if (!EMAILJS_PUBLIC_KEY) missing.push("EMAILJS_PUBLIC_KEY");

    if (missing.length > 0) {
        const msg = `Faltan configurar estos secrets: ${missing.join(", ")}`;
        console.error(msg);
        return new Response(JSON.stringify({ error: msg }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }

    try {
        // Mañana, en formato YYYY-MM-DD
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tomorrowStr = tomorrow.toISOString().split("T")[0];

        // 1. Buscar reservas confirmadas con check-in mañana, sin recordatorio enviado
        const query = new URLSearchParams({
            select: "id,guest_name,guest_email,check_in,check_out,room_id,property_id",
            check_in: `eq.${tomorrowStr}`,
            status: "eq.confirmed",
            reminder_sent: "eq.false",
        });

        const resResponse = await fetch(
            `${SUPABASE_URL}/rest/v1/reservations?${query.toString()}`,
            {
                headers: {
                    "apikey": SERVICE_ROLE_KEY,
                    "Authorization": `Bearer ${SERVICE_ROLE_KEY}`,
                },
            }
        );

        if (!resResponse.ok) {
            throw new Error(`Error consultando reservations: ${resResponse.status}`);
        }

        const reservations = await resResponse.json();

        if (!reservations || reservations.length === 0) {
            return new Response(JSON.stringify({ sent: 0, message: "No hay check-ins mañana" }), {
                status: 200,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
        }

        let sentCount = 0;
        const errors: string[] = [];

        // 2. Enviar recordatorio a cada uno, vía API REST de EmailJS
        for (const reservation of reservations) {
            try {
                const emailResponse = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        service_id: EMAILJS_SERVICE_ID,
                        template_id: EMAILJS_TEMPLATE_ID,
                        user_id: EMAILJS_PUBLIC_KEY,
                        accessToken: EMAILJS_PRIVATE_KEY,
                        template_params: {
                            to_email: reservation.guest_email,
                            guest_name: reservation.guest_name,
                            checkin: reservation.check_in,
                            checkout: reservation.check_out,
                        },
                    }),
                });

                if (!emailResponse.ok) {
                    const errText = await emailResponse.text();
                    errors.push(`Reserva ${reservation.id}: ${errText}`);
                    continue;
                }

                // 3. Marcar como enviado para no duplicar mañana
                await fetch(`${SUPABASE_URL}/rest/v1/reservations?id=eq.${reservation.id}`, {
                    method: "PATCH",
                    headers: {
                        "apikey": SERVICE_ROLE_KEY,
                        "Authorization": `Bearer ${SERVICE_ROLE_KEY}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ reminder_sent: true }),
                });

                sentCount++;
            } catch (err: unknown) {
                const message = err instanceof Error ? err.message : String(err);
                errors.push(`Reserva ${reservation.id}: ${message}`);
            }
        }

        return new Response(
            JSON.stringify({ sent: sentCount, total: reservations.length, errors }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );

    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        console.error("Error en send-checkin-reminders:", message);
        return new Response(JSON.stringify({ error: message }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }
});
