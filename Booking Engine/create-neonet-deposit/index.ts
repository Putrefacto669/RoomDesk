// ============================================================
// Supabase Edge Function — create-neonet-deposit  [SCAFFOLD]
// ============================================================
// ⚠️ ESTE ARCHIVO TODAVÍA NO PROCESA PAGOS REALES.
// Es la estructura lista para conectar en cuanto Erick/Oscar
// consigan la cuenta de comercio con NeoNet Guatemala.
//
// NeoNet Guatemala corre sobre Cybersource (la plataforma de pagos
// de Visa). El patrón típico de integración es "Secure Acceptance
// Hosted Checkout": en vez de que nuestro código reciba el número
// de tarjeta directamente (lo cual nos metería en cumplimiento PCI
// DSS completo — mucho papeleo y costo), armamos una petición
// FIRMADA con la clave secreta del comercio, y redirigimos al
// huésped a una página de pago alojada por NeoNet/Cybersource. El
// huésped paga ahí, y NeoNet nos avisa el resultado por webhook o
// redirect de vuelta.
//
// LO QUE FALTA PARA QUE ESTO FUNCIONE DE VERDAD:
//   1. Erick/Oscar deben solicitar cuenta de comercio con NeoNet
//      Guatemala (proceso de aprobación de negocio, no técnico)
//   2. NeoNet entrega: Merchant ID, Access Key, Secret Key
//   3. NeoNet entrega documentación exacta del endpoint y formato
//      de firma (varía según si es Cybersource clásico o su propia
//      capa) — HAY QUE PEDIRLES ESA DOCUMENTACIÓN ESPECÍFICA, la
//      firma HMAC de Cybersource tiene un formato particular que
//      no se puede adivinar sin verla
//   4. Reemplazar el bloque marcado "TODO" más abajo con la lógica
//      real de firma, usando esas credenciales
//
// DESPLIEGUE (cuando esté completo):
//   supabase functions deploy create-neonet-deposit
// ============================================================

const SUPABASE_URL     = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

// TODO: agregar estos secrets cuando NeoNet entregue las credenciales:
// const NEONET_MERCHANT_ID = Deno.env.get("NEONET_MERCHANT_ID");
// const NEONET_ACCESS_KEY  = Deno.env.get("NEONET_ACCESS_KEY");
// const NEONET_SECRET_KEY  = Deno.env.get("NEONET_SECRET_KEY");

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, content-type",
};

Deno.serve(async (req: Request) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { status: 200, headers: corsHeaders });
    }

    try {
        const { reservationId } = await req.json();

        if (!reservationId) {
            return new Response(JSON.stringify({ error: "Falta reservationId" }), {
                status: 400,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
        }

        // 1. Buscar la reserva y su monto de depósito
        const resResponse = await fetch(
            `${SUPABASE_URL}/rest/v1/reservations?id=eq.${reservationId}&select=id,deposit_amount,guest_name,guest_email`,
            {
                headers: {
                    "apikey": SERVICE_ROLE_KEY!,
                    "Authorization": `Bearer ${SERVICE_ROLE_KEY}`,
                },
            }
        );

        const reservations = await resResponse.json();
        const reservation = reservations?.[0];

        if (!reservation) {
            return new Response(JSON.stringify({ error: "Reserva no encontrada" }), {
                status: 404,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
        }

        // ============================================================
        // TODO — REEMPLAZAR ESTE BLOQUE con la integración real una
        // vez que tengan las credenciales y documentación de NeoNet.
        //
        // Estructura esperada (típica de Cybersource Secure Acceptance):
        //
        //   const params = {
        //       access_key: NEONET_ACCESS_KEY,
        //       profile_id: "...",
        //       transaction_uuid: crypto.randomUUID(),
        //       signed_field_names: "...",
        //       amount: reservation.deposit_amount,
        //       currency: "GTQ",
        //       reference_number: reservation.id,
        //       // ...más campos según la documentación de NeoNet
        //   };
        //   const signature = signCybersourceParams(params, NEONET_SECRET_KEY);
        //   // Devolver la URL del formulario/checkout hospedado + params
        //   // firmados, para que el frontend redirija al huésped ahí.
        // ============================================================

        return new Response(
            JSON.stringify({
                configured: false,
                message: "NeoNet todavía no está conectado. Este es un placeholder — ver comentarios en el código.",
                deposit_amount: reservation.deposit_amount,
            }),
            { status: 501, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );

    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        console.error("Error en create-neonet-deposit:", message);
        return new Response(JSON.stringify({ error: message }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }
});
