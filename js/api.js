/**
 * ============================================================================
 * CLIENTE API Y UTILIDADES COMUNES
 * ============================================================================
 */

/**
 * Envía una petición POST a Google Apps Script usando text/plain para evitar
 * preflight CORS (OPTIONS) que Apps Script no soporta.
 */
async function llamarAPI(accion, payload = {}) {
  const token = sessionStorage.getItem('DOCENTE_TOKEN') || '';
  const body = Object.assign({ accion, token }, payload);

  const resp = await fetch(APP_CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    throw new Error('Error de red al conectar con el servidor (' + resp.status + ')');
  }

  const json = await resp.json();
  if (json && json.authError) {
    sessionStorage.removeItem('DOCENTE_TOKEN');
  }
  return json;
}

/**
 * Escapa caracteres peligrosos para prevenir ataques XSS al renderizar
 * respuestas abiertas o nombres ingresados por usuarios.
 */
function escaparHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Muestra una notificación temporal (toast) en pantalla.
 */
let _toastTimer = null;
function mostrarToast(mensaje, tipo = 'info') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = mensaje;
  el.style.borderColor = tipo === 'error' ? '#ef4444' : (tipo === 'ok' ? '#10b981' : '#3b82f6');
  el.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

/**
 * Formatea segundos a MM:SS
 */
function formatearReloj(seg) {
  const s = Math.max(0, Math.floor(seg));
  const min = Math.floor(s / 60);
  const rem = s % 60;
  return String(min).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
}

/**
 * Genera URL absoluta para la vista estudiante de una sesión.
 */
function urlEstudiante(idSesion) {
  const base = window.location.href.replace(/\/[^\/]*$/, '/');
  return base + 'estudiante.html?s=' + encodeURIComponent(idSesion);
}
