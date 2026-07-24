// ============================================================
// ROOMDESK — BOOKING ENGINE PÚBLICO — index.html
// ============================================================
// La configuración compartida (Supabase, PROPERTIES, formatDate) vive
// en config.js, que se carga ANTES de este archivo.
// ============================================================

// ============================================================
// EMAILJS — envía el correo de confirmación directo desde el navegador,

// sin backend ni dominio verificado. Configurar en https://emailjs.com:
//   1. Email Services → conectar tu Gmail → copiar el Service ID
//   2. Email Templates → crear plantilla → copiar el Template ID
//      (usar estas variables en la plantilla: {{to_email}}, {{guest_name}},
//      {{property_name}}, {{room_number}}, {{room_type}}, {{checkin}},
//      {{checkout}}, {{total}})
//   3. Account → General → copiar la Public Key
// ============================================================
const EMAILJS_PUBLIC_KEY = 'bz7CdKeb8E45e7gsh';
const EMAILJS_SERVICE_ID = 'service_oaxchsu';
const EMAILJS_TEMPLATE_ID = 'template_xutchnn';

let selectedPropertyId = PROPERTIES[0].id;
let availableRoomsCache = [];
let selectedRoomForBooking = null;

// ============================================================
// INIT
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
    if (typeof emailjs !== 'undefined') {
        emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
    }

    renderPropertyTags();
    setMinDates();

    document.getElementById('searchForm').addEventListener('submit', handleSearch);
    document.getElementById('btnCloseModal').addEventListener('click', closeModal);
    document.getElementById('bookingModal').addEventListener('click', e => {
        if (e.target.id === 'bookingModal') closeModal();
    });
    document.getElementById('guestForm').addEventListener('submit', handleBookingSubmit);
    document.getElementById('btnCloseSuccess').addEventListener('click', () => {
        closeModal();
        window.location.reload();
    });
});

// ============================================================
// PROPIEDADES
// ============================================================
function renderPropertyTags() {
    const container = document.getElementById('propertyTags');
    container.innerHTML = PROPERTIES.map((p, i) => `
        <button type="button" class="property-tag ${i === 0 ? 'active' : ''}" data-property-id="${p.id}" role="tab" aria-selected="${i === 0}">
            <span class="tag-name">${p.name}</span>
            <span class="tag-meta">${p.meta}</span>
        </button>
    `).join('');

    container.querySelectorAll('.property-tag').forEach(btn => {
        btn.addEventListener('click', () => {
            container.querySelectorAll('.property-tag').forEach(b => {
                b.classList.remove('active');
                b.setAttribute('aria-selected', 'false');
            });
            btn.classList.add('active');
            btn.setAttribute('aria-selected', 'true');
            selectedPropertyId = btn.dataset.propertyId;

            // Si ya había una búsqueda hecha, la re-ejecuta con la nueva propiedad
            const checkin = document.getElementById('checkin').value;
            const checkout = document.getElementById('checkout').value;
            if (checkin && checkout) handleSearch(new Event('submit'));
        });
    });
}

function setMinDates() {
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('checkin').min = today;
    document.getElementById('checkout').min = today;

    document.getElementById('checkin').addEventListener('change', e => {
        const checkinDate = e.target.value;
        document.getElementById('checkout').min = checkinDate;
    });
}

// ============================================================
// BÚSQUEDA DE DISPONIBILIDAD
// ============================================================
async function handleSearch(e) {
    e.preventDefault();

    const checkin = document.getElementById('checkin').value;
    const checkout = document.getElementById('checkout').value;
    const hint = document.getElementById('searchHint');
    const btn = document.getElementById('btnSearch');

    if (!checkin || !checkout) {
        hint.textContent = 'Selecciona fecha de llegada y salida.';
        hint.classList.add('error');
        return;
    }

    if (new Date(checkout) <= new Date(checkin)) {
        hint.textContent = 'La fecha de salida debe ser posterior a la de llegada.';
        hint.classList.add('error');
        return;
    }

    hint.classList.remove('error');
    hint.textContent = 'Buscando disponibilidad...';
    btn.disabled = true;

    try {
        // 1. Todas las habitaciones de la propiedad seleccionada
        const { data: allRooms, error: roomsError } = await supabaseClient
            .from('rooms')
            .select('*')
            .eq('property_id', selectedPropertyId)
            .order('price');

        if (roomsError) throw roomsError;

        // 2. Reservaciones que se cruzan con el rango de fechas pedido
        //    (se consulta la vista pública — no expone datos del huésped)
        const { data: overlapping, error: resError } = await supabaseClient
            .from('public_room_availability')
            .select('room_id')
            .eq('property_id', selectedPropertyId)
            .lt('check_in', checkout)
            .gt('check_out', checkin);

        if (resError) throw resError;

        const occupiedRoomIds = new Set((overlapping || []).map(r => r.room_id));
        const available = (allRooms || []).filter(room => !occupiedRoomIds.has(room.id));

        availableRoomsCache = available;
        renderResults(available, checkin, checkout);

        hint.textContent = available.length > 0
            ? `${available.length} habitación${available.length > 1 ? 'es' : ''} disponible${available.length > 1 ? 's' : ''} para tus fechas.`
            : 'No hay habitaciones disponibles para esas fechas en esta propiedad.';

    } catch (err) {
        console.error('Error buscando disponibilidad:', err);
        hint.textContent = 'No pudimos buscar disponibilidad. Intenta de nuevo en unos minutos.';
        hint.classList.add('error');
    } finally {
        btn.disabled = false;
    }
}

function renderResults(rooms, checkin, checkout) {
    const grid = document.getElementById('roomsGrid');
    const state = document.getElementById('resultsState');

    if (rooms.length === 0) {
        state.innerHTML = '<p class="empty-state">No hay habitaciones disponibles para esas fechas. Prueba con otro rango.</p>';
        grid.innerHTML = '';
        return;
    }

    state.innerHTML = '';

    const nights = Math.round((new Date(checkout) - new Date(checkin)) / (1000 * 60 * 60 * 24));

    grid.innerHTML = rooms.map(room => `
        <div class="room-card">
            <span class="room-type">${room.type || 'Habitación'}</span>
            <h4 class="room-title">Hab. ${room.number}</h4>
            <p class="room-price">Q${room.price} <span>/ noche</span></p>
            <p class="room-price" style="font-size:13px; color:var(--color-ink-soft);">Total ${nights} noche${nights > 1 ? 's' : ''}: Q${(room.price * nights).toFixed(2)}</p>
            <button type="button" class="btn-reserve" data-room-id="${room.id}">Reservar</button>
        </div>
    `).join('');

    grid.querySelectorAll('.btn-reserve').forEach(btn => {
        btn.addEventListener('click', () => openBookingModal(btn.dataset.roomId, checkin, checkout, nights));
    });
}

// ============================================================
// MODAL DE RESERVA
// ============================================================
function openBookingModal(roomId, checkin, checkout, nights) {
    const room = availableRoomsCache.find(r => r.id === roomId);
    if (!room) return;

    selectedRoomForBooking = { ...room, checkin, checkout, nights };

    document.getElementById('modalRoomTitle').textContent = `Habitación ${room.number} — ${room.type}`;
    document.getElementById('modalSummary').innerHTML = `
        <span>Llegada: <strong>${formatDate(checkin)}</strong></span>
        <span>Salida: <strong>${formatDate(checkout)}</strong></span>
        <span>Total: <strong>Q${(room.price * nights).toFixed(2)}</strong> (${nights} noche${nights > 1 ? 's' : ''})</span>
    `;

    document.getElementById('modalStepForm').style.display = 'block';
    document.getElementById('modalStepSuccess').style.display = 'none';
    document.getElementById('guestForm').reset();

    document.getElementById('bookingModal').classList.add('open');
}

function closeModal() {
    document.getElementById('bookingModal').classList.remove('open');
}

// ============================================================
// ENVÍO DE RESERVA — auto-confirmada al instante
// ============================================================
async function handleBookingSubmit(e) {
    e.preventDefault();
    if (!selectedRoomForBooking) return;

    // Honeypot anti-spam: si este campo invisible viene lleno, es un bot.
    // Fallamos en silencio (sin alertar al bot) y no insertamos nada.
    const honeypot = document.getElementById('website');
    if (honeypot && honeypot.value.trim() !== '') {
        console.warn('Envío bloqueado (honeypot activado)');
        return;
    }

    const btn = document.getElementById('btnConfirmBooking');
    const name = document.getElementById('guestName').value.trim();
    const email = document.getElementById('guestEmail').value.trim();
    const phone = document.getElementById('guestPhone').value.trim();

    if (!name || !email || !phone) return;

    btn.disabled = true;
    btn.textContent = 'Confirmando...';

    try {
        const room = selectedRoomForBooking;

        // 1. Buscar o crear el huésped por email (se consulta la vista pública,
        //    que solo expone id/email, nunca nombre/teléfono de otros huéspedes)
        let guestId;
        const { data: existingGuest } = await supabaseClient
            .from('public_guest_lookup')
            .select('id')
            .eq('property_id', selectedPropertyId)
            .eq('email', email)
            .maybeSingle();

        if (existingGuest) {
            guestId = existingGuest.id;
        } else {
            // Generamos el ID en el navegador para no necesitar permiso de
            // lectura (SELECT) sobre la tabla guests después de insertar —
            // esa tabla se mantiene sin lectura pública por privacidad.
            guestId = crypto.randomUUID();
            const { error: guestError } = await supabaseClient
                .from('guests')
                .insert({ id: guestId, property_id: selectedPropertyId, name, email, phone });
            if (guestError) throw guestError;
        }

        // 2. Revalidar que la habitación sigue libre (evita doble reserva por condición de carrera)
        const { data: stillOverlapping } = await supabaseClient
            .from('public_room_availability')
            .select('id')
            .eq('room_id', room.id)
            .lt('check_in', room.checkout)
            .gt('check_out', room.checkin);

        if (stillOverlapping && stillOverlapping.length > 0) {
            alert('Lo sentimos, esta habitación acaba de ser reservada por otra persona. Por favor elige otra.');
            closeModal();
            document.getElementById('btnSearch').click();
            return;
        }

        // 3. Crear la reservación — auto-confirmada
        // Mismo motivo que con el huésped: generamos el ID en el navegador
        // para no depender de permiso de lectura pública sobre reservations
        // (esa tabla tampoco tiene SELECT público, por privacidad).
        const reservationId = crypto.randomUUID();

        const { error: resError } = await supabaseClient
            .from('reservations')
            .insert({
                id: reservationId,
                property_id: selectedPropertyId,
                room_id: room.id,
                guest_id: guestId,
                guest_name: name,
                guest_email: email,
                guest_phone: phone,
                check_in: room.checkin,
                check_out: room.checkout,
                total_amount: room.price * room.nights,
                channel: 'Directo Web',
                status: 'confirmed'
            });

        if (resError) throw resError;

        // 4. Marcar la habitación como ocupada si la fecha de llegada es hoy
        const today = new Date().toISOString().split('T')[0];
        if (room.checkin === today) {
            await supabaseClient.from('rooms').update({ status: 'Ocupada' }).eq('id', room.id);
        }

        // 5. Enviar email de confirmación (no bloquea el flujo si falla)
        sendConfirmationEmail({ name, email, room, propertyName: getSelectedPropertyName() })
            .catch(err => console.warn('No se pudo enviar el correo de confirmación:', err));

        // 6. Mostrar pantalla de éxito
        showSuccessScreen(reservationId, name, room);

    } catch (err) {
        console.error('Error creando la reserva:', err);
        alert('No pudimos completar tu reserva. Por favor intenta de nuevo o contáctanos directamente.');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Confirmar reserva';
    }
}

function showSuccessScreen(reservationId, name, room) {
    document.getElementById('modalStepForm').style.display = 'none';
    document.getElementById('modalStepSuccess').style.display = 'block';

    document.getElementById('successSummary').innerHTML = `
        <span>Huésped: <strong>${name}</strong></span>
        <span>Habitación: <strong>${room.number} — ${room.type}</strong></span>
        <span>Llegada: <strong>${formatDate(room.checkin)}</strong></span>
        <span>Salida: <strong>${formatDate(room.checkout)}</strong></span>
    `;

    // Código corto de confirmación derivado del ID de la reserva
    document.getElementById('confirmationCode').textContent = `#${reservationId.slice(0, 8).toUpperCase()}`;
}

// ============================================================
// EMAIL DE CONFIRMACIÓN — vía EmailJS, directo desde el navegador
// ============================================================
async function sendConfirmationEmail({ name, email, room, propertyName }) {
    if (typeof emailjs === 'undefined') {
        throw new Error('EmailJS no cargó correctamente');
    }

    await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
        to_email: email,
        guest_name: name,
        property_name: propertyName,
        room_number: room.number,
        room_type: room.type,
        checkin: formatDate(room.checkin),
        checkout: formatDate(room.checkout),
        total: (room.price * room.nights).toFixed(2)
    });
}

// ============================================================
// HELPER específico de esta página (usa selectedPropertyId local)
// formatDate() vive en config.js — no duplicar acá.
// ============================================================
function getSelectedPropertyName() {
    return getPropertyName(selectedPropertyId);
}