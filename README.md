# RoomDesk

Sistema de gestión hotelera (PMS) para hoteles y hostales pequeños en Guatemala, desarrollado por **Kawoq**.

Actualmente en uso por **Hotel Oasis** y **Hostal El Portal**.

---

## ¿Qué es RoomDesk?

RoomDesk tiene dos partes que trabajan juntas:

1. **Panel de administración** — donde el hotel gestiona reservaciones, huéspedes, habitaciones y consumos, genera reportes en PDF, y funciona incluso sin conexión a internet.
2. **Booking Engine** — página pública donde los huéspedes reservan directamente, sin llamar al hotel ni depender de OTAs como Booking.com o Airbnb.

---

## Estructura del repositorio

```
RoomDesk/
├── sw.js                       # Service Worker (modo offline del Dashboard)
│
├── Login/                      # Pantalla de acceso al panel admin
│   ├── index.html
│   ├── style.css
│   └── main.js
│
├── Dashboard/                  # Panel de administración (requiere login)
│   ├── dashboard.html
│   ├── dashboardstyle.css
│   ├── script.js
│   └── db-offline.js           # Manejo de IndexedDB para modo offline
│
├── BookingEngine/               # Página pública de reservas (sin login)
│   ├── index.html               # Buscar disponibilidad y reservar
│   ├── mi-reserva.html          # Ver / cancelar una reserva existente
│   ├── config.js                # Configuración compartida (Supabase, propiedades)
│   ├── script.js
│   ├── mi-reserva.js
│   └── style.css
│
├── assets/                     # Fotos de habitaciones (ver convención abajo)
│   ├── hotel-oasis/
│   └── hostal-el-portal/
│
└── Server Pyhton/               # Servidor Flask/Python para generar PDFs (Render)
```

---

## Stack técnico

| Capa | Tecnología |
|---|---|
| Frontend | HTML / CSS / JavaScript vanilla (sin frameworks) |
| Base de datos | [Supabase](https://supabase.com) (PostgreSQL + Auth + RLS) |
| Hosting | Cloudflare Pages |
| PDFs (online) | Servidor Python en [Render](https://render.com) |
| PDFs (offline) | [jsPDF](https://github.com/parallax/jsPDF) — generado en el navegador |
| Correo transaccional | [EmailJS](https://emailjs.com) — envío directo desde el navegador, sin backend |
| Modo offline | Service Worker + IndexedDB |

---

## Panel de administración (`/Dashboard`)

**Requiere login** (Supabase Auth). Cada usuario está asociado a una propiedad (`property_id` en la tabla `usuarios`) y solo ve los datos de su hotel.

### Módulos
- **Dashboard** — resumen de check-ins/check-outs del día
- **Reservaciones** — CRUD completo, estado (pendiente/confirmada/cancelada)
- **Huéspedes** — CRUD de contactos
- **Habitaciones** — CRUD con foto, tipo, precio y estado. Click en una fila abre la ficha completa con la foto grande.
- **Consumo** — cargos extra (minibar, restaurante, actividades, servicios)
- **Reportes** — genera PDF por tipo de reporte y rango de fechas

### Modo offline
El Dashboard funciona sin internet:
- El Service Worker (`sw.js`) cachea los archivos estáticos
- IndexedDB guarda un snapshot de los datos y una cola de cambios pendientes
- Al recuperar conexión, la cola se sincroniza automáticamente con Supabase
- Un badge en el header indica el estado (en línea / offline / sincronizando)

### Fotos de habitaciones

Convención de nombres — **sin esto, la foto no carga**:

```
assets/<carpeta-del-hotel>/<numero-de-habitación>.jpg
```

- Carpetas válidas: `hotel-oasis`, `hostal-el-portal` (minúsculas, con guion, sin tildes)
- El nombre del archivo debe ser **idéntico** al campo "Número" de la habitación en el CRUD, respetando mayúsculas
- Ejemplo: habitación con Número `101` → archivo `101.jpg`
- Si la foto no existe, se muestra un ícono placeholder automáticamente — no rompe nada

---

## Booking Engine (`/BookingEngine`)

**Público, sin login.** Usa la **anon key** de Supabase (nunca la `service_role`).

### Páginas
- **`index.html`** — selector de propiedad, búsqueda por fechas y cantidad de huéspedes, resultados filtrados por capacidad, formulario de reserva con confirmación instantánea
- **`mi-reserva.html`** — el huésped busca su reserva con código de confirmación + email, y puede cancelarla

### Capacidad por tipo de habitación

El filtro de "cuántas personas" funciona por una tabla de capacidades definida en `script.js` (`ROOM_CAPACITY_BY_TYPE`). El campo **Tipo** de la habitación en el Dashboard admin debe coincidir exactamente con una de estas claves para que el Booking Engine la reconozca correctamente. Ver el objeto en el código para la lista completa y actualizarla si se agregan tipos nuevos.

### Seguridad de datos

El Booking Engine nunca expone la tabla `reservations` ni `guests` completa al público. En su lugar usa:
- **Vistas públicas** (`public_room_availability`, `public_guest_lookup`) que solo muestran lo mínimo necesario para calcular disponibilidad
- **Funciones SQL** (`get_reservation_by_code`, `cancel_reservation_by_code`) para que el huésped consulte/cancele su propia reserva sin poder ver las de nadie más

Ver `reservation-lookup-functions.sql` y `database-setup.sql` para las políticas RLS completas.

### Anti-spam
El formulario de reserva tiene un campo honeypot invisible — si un bot lo llena, el envío se descarta en silencio.

### Correo de confirmación
Vía EmailJS, conectado a una cuenta de Gmail. Configurar `EMAILJS_PUBLIC_KEY`, `EMAILJS_SERVICE_ID` y `EMAILJS_TEMPLATE_ID` en `script.js`.

---

## Configuración inicial

### 1. Supabase
- Crear proyecto en [supabase.com](https://supabase.com)
- Copiar `SUPABASE_URL` y la **anon key** (Settings → API) → pegar en `BookingEngine/config.js`
- **Nunca** usar la `service_role` key en código que corre en el navegador — esa key se salta toda la seguridad (RLS)
- Correr en el SQL Editor, en este orden:
  1. Script de creación de tablas (rooms, reservations, guests, consumptions, usuarios)
  2. `database-setup.sql` — políticas RLS del Booking Engine
  3. `fix-admin-rls.sql` — políticas RLS del panel admin (usuarios logueados)
  4. `reservation-lookup-functions.sql` — funciones de consulta/cancelación

### 2. EmailJS
- Crear cuenta en [emailjs.com](https://emailjs.com)
- Conectar un Gmail (idealmente una cuenta dedicada, no la personal)
- Crear una plantilla con las variables: `to_email`, `guest_name`, `property_name`, `room_number`, `room_type`, `checkin`, `checkout`, `total`
- Copiar Public Key, Service ID y Template ID a `BookingEngine/script.js`

### 3. Deploy
- Cloudflare Pages conectado al repo, deploy automático en cada push a `main`
- También puede correr en GitHub Pages como alternativa/demo

---

## ⚠️ Seguridad — pendiente urgente

La `service_role` key de Supabase quedó expuesta en algún punto del desarrollo (visible en código del lado del cliente). Esto le da a cualquiera con esa key acceso total a la base de datos, sin restricciones.

**Antes de considerar el sistema listo para producción real:**
1. Rotar la `service_role` key — Supabase Dashboard → Settings → API → Regenerate
2. Confirmar que el Dashboard admin usa la **anon key**, no la `service_role`
3. Revisar el historial de git por si la key vieja quedó commiteada en algún punto

---

## Roadmap

- [x] Panel de administración con CRUD completo
- [x] Modo offline (Service Worker + IndexedDB)
- [x] Diseño responsive (mobile + desktop)
- [x] Reportes en PDF (online y offline)
- [x] Booking Engine — reserva directa para ambas propiedades
- [x] Ver/cancelar reserva sin login
- [x] Fotos de habitaciones
- [ ] Rotar `service_role` key expuesta
- [ ] Integración con Channex (sincronización con Booking.com / Airbnb)
- [ ] Pagos/depósito en línea (evaluado para v2)
- [ ] Recordatorio automático 1 día antes del check-in
- [ ] Galería de varias fotos por habitación

---

## Créditos

Desarrollado por **Kawoq** — Oscar (fundador) y Josue (desarrollo).
