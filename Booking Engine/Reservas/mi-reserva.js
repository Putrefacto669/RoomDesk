// ============================================================
// ROOMDESK — BOOKING ENGINE — mi-reserva.html
// Busca y cancela una reserva usando código de confirmación + email,
// vía las funciones SQL get_reservation_by_code / cancel_reservation_by_code.
// (Config compartida — supabaseClient, PROPERTIES, formatDate,
// getPropertyName — viene de config.js, cargado antes que este archivo.)
// ============================================================

let currentReservation = null;

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('lookupForm').addEventListener('submit', handleLookup);
});

async function handleLookup(e) {
    e.preventDefault();

    const code = document.getElementById('lookupCode').value.trim();
    const email = document.getElementById('lookupEmail').value.trim();
    const hint = document.getElementById('lookupHint');
    const btn = document.getElementById('btnLookup');
    const resultDiv = document.getElementById('reservationResult');

    if (!code || !email) return;

    hint.classList.remove('error');
    hint.textContent = 'Buscando...';
    resultDiv.innerHTML = '';
    btn.disabled = true;

    try {
        const { data, error } = await supabaseClient.rpc('get_reservation_by_code', {
            p_code: code,
            p_email: email
        });

        if (error) throw error;

        if (!data || data.length === 0) {
            hint.textContent = 'No encontramos ninguna reserva con esos datos. Revisá el código y el correo.';
            hint.classList.add('error');
            return;
        }

        currentReservation = data[0];
        hint.textContent = '';
        renderReservation(currentReservation, email);

    } catch (err) {
        console.error('Error buscando la reserva:', err);
        hint.textContent = 'No pudimos buscar tu reserva. Intentá de nuevo en unos minutos.';
        hint.classList.add('error');
    } finally {
        btn.disabled = false;
    }
}

function renderReservation(res, email) {
    const resultDiv = document.getElementById('reservationResult');
    const statusLabels = { pending: 'Pendiente', confirmed: 'Confirmada', cancelled: 'Cancelada' };
    const isCancelled = res.status === 'cancelled';

    resultDiv.innerHTML = `
        <div class="room-card" style="cursor:default;">
            <span class="room-type">${getPropertyName(res.property_id) || 'Reserva'}</span>
            <h4 class="room-title">Habitación ${res.room_number} — ${res.room_type}</h4>
            <div class="modal-summary" style="margin-top:8px;">
                <span>Huésped: <strong>${res.guest_name}</strong></span>
                <span>Llegada: <strong>${formatDate(res.check_in)}</strong></span>
                <span>Salida: <strong>${formatDate(res.check_out)}</strong></span>
                <span>Total: <strong>Q${Number(res.total_amount).toFixed(2)}</strong></span>
                <span>Estado: <strong>${statusLabels[res.status] || res.status}</strong></span>
            </div>
            ${isCancelled
            ? `<p class="modal-disclaimer" style="text-align:left; margin-top:12px;">Esta reserva ya está cancelada.</p>`
            : `<button type="button" class="btn-reserve" id="btnCancelReservation" style="margin-top:14px; background:var(--color-brick); color:#fff;">Cancelar esta reserva</button>`
        }
        </div>
    `;

    const cancelBtn = document.getElementById('btnCancelReservation');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => handleCancel(email));
    }
}

async function handleCancel(email) {
    if (!currentReservation) return;
    if (!confirm('¿Seguro que querés cancelar esta reserva? Esta acción no se puede deshacer.')) return;

    const code = document.getElementById('lookupCode').value.trim();
    const cancelBtn = document.getElementById('btnCancelReservation');
    if (cancelBtn) {
        cancelBtn.disabled = true;
        cancelBtn.textContent = 'Cancelando...';
    }

    try {
        const { data, error } = await supabaseClient.rpc('cancel_reservation_by_code', {
            p_code: code,
            p_email: email
        });

        if (error) throw error;

        if (data === true) {
            currentReservation.status = 'cancelled';
            renderReservation(currentReservation, email);
            document.getElementById('lookupHint').textContent = 'Tu reserva fue cancelada correctamente.';
        } else {
            alert('No pudimos cancelar la reserva. Puede que ya estuviera cancelada — recargá la página e intentá de nuevo.');
        }

    } catch (err) {
        console.error('Error cancelando la reserva:', err);
        alert('No pudimos cancelar tu reserva. Intentá de nuevo en unos minutos o contactá al hotel directamente.');
        if (cancelBtn) {
            cancelBtn.disabled = false;
            cancelBtn.textContent = 'Cancelar esta reserva';
        }
    }
}