/**
 * ============================================================================
 * PANEL DOCENTE - LÓGICA COMPLETA
 * ============================================================================
 */
const estadoDoc = {
  encuestas: [],
  sesiones: [],
  sesionActual: null,
  datosVivo: null,
  sheetsUrl: '',
  modoVista: 'individual', // 'individual' | 'todas'
  indicePregunta: 0,
  ocultarNombres: true,
  pollingTimer: null,
  relojTimer: null,
  graficas: []
};

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('logoMarca').textContent = APP_CONFIG.LOGO_TEXTO;
  enlazarEventosDocente();
  if (sessionStorage.getItem('DOCENTE_TOKEN')) {
    iniciarPanelDocente();
  }
});

function enlazarEventosDocente() {
  // Login
  document.getElementById('formLogin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const clave = document.getElementById('inputClave').value;
    document.getElementById('loginError').textContent = '';
    try {
      const res = await llamarAPI('loginDocente', { clave });
      if (!res.ok) {
        document.getElementById('loginError').textContent = res.error || 'Error de acceso';
        return;
      }
      sessionStorage.setItem('DOCENTE_TOKEN', res.token);
      estadoDoc.sheetsUrl = res.sheetsUrl || '';
      iniciarPanelDocente();
    } catch (err) {
      document.getElementById('loginError').textContent = err.message;
    }
  });

  document.getElementById('btnSalir').addEventListener('click', () => {
    sessionStorage.removeItem('DOCENTE_TOKEN');
    location.reload();
  });

  // Selectores
  document.getElementById('selEncuesta').addEventListener('change', async () => {
    await cargarSesiones(document.getElementById('selEncuesta').value);
  });

  document.getElementById('selSesion').addEventListener('change', () => {
    seleccionarSesion(document.getElementById('selSesion').value);
  });

  // Duración
  document.getElementById('selDuracion').addEventListener('change', async (e) => {
    const custom = document.getElementById('inputDuracionCustom');
    if (e.target.value === 'custom') {
      custom.classList.remove('hidden');
      custom.focus();
      return;
    }
    custom.classList.add('hidden');
    await actualizarDuracion(Number(e.target.value));
  });

  document.getElementById('inputDuracionCustom').addEventListener('change', async (e) => {
    const val = Number(e.target.value);
    if (val > 0) await actualizarDuracion(val);
  });

  // Activar / Desactivar
  document.getElementById('btnActivar').addEventListener('click', toggleEstadoSesion);

  // Botones de acciones
  document.getElementById('btnNuevaSesion').addEventListener('click', () => abrirModal('modalNuevaSesion'));
  document.getElementById('formNuevaSesion').addEventListener('submit', crearNuevaSesion);
  document.getElementById('btnEditarNombres').addEventListener('click', abrirModalEditarNombres);
  document.getElementById('formEditarNombres').addEventListener('submit', guardarNombresEditados);
  document.getElementById('btnActualizar').addEventListener('click', () => cargarResultadosEnVivo(true));
  document.getElementById('btnSheets').addEventListener('click', () => {
    if (estadoDoc.sheetsUrl) window.open(estadoDoc.sheetsUrl, '_blank');
  });
  document.getElementById('btnSyncSheets').addEventListener('click', sincronizarSheets);
  document.getElementById('btnExcel').addEventListener('click', () => exportarDatos('xlsx'));
  document.getElementById('btnCSV').addEventListener('click', () => exportarDatos('csv'));
  document.getElementById('btnHistorial').addEventListener('click', abrirHistorial);
  document.getElementById('btnImportarJSON').addEventListener('click', () => abrirModal('modalImportar'));
  document.getElementById('btnProcesarImport').addEventListener('click', procesarImportacionJSON);
  document.getElementById('btnRangos').addEventListener('click', abrirModalRangos);
  document.getElementById('btnGuardarRangos').addEventListener('click', guardarRangos);

  // Modo proyector
  document.getElementById('btnProyector').addEventListener('click', () => {
    document.body.classList.toggle('modo-proyector');
    const activo = document.body.classList.contains('modo-proyector');
    document.getElementById('btnProyector').textContent = activo ? 'Salir de proyector' : 'Modo proyector';
    if (activo && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (!activo && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    renderizarResultados();
  });

  // Vistas de resultados
  document.getElementById('btnVistaIndividual').addEventListener('click', () => {
    estadoDoc.modoVista = 'individual';
    actualizarBotonesVista();
    renderizarResultados();
  });
  document.getElementById('btnVistaTodas').addEventListener('click', () => {
    estadoDoc.modoVista = 'todas';
    actualizarBotonesVista();
    renderizarResultados();
  });
  document.getElementById('btnToggleAnonimo').addEventListener('click', () => {
    estadoDoc.ocultarNombres = !estadoDoc.ocultarNombres;
    document.getElementById('btnToggleAnonimo').textContent = estadoDoc.ocultarNombres ? 'Mostrar nombres' : 'Ocultar nombres';
    renderizarResultados();
  });

  document.getElementById('btnPrevPreg').addEventListener('click', () => {
    if (estadoDoc.indicePregunta > 0) {
      estadoDoc.indicePregunta--;
      renderizarResultados();
    }
  });
  document.getElementById('btnNextPreg').addEventListener('click', () => {
    const total = estadoDoc.datosVivo ? estadoDoc.datosVivo.preguntas.length : 0;
    if (estadoDoc.indicePregunta < total - 1) {
      estadoDoc.indicePregunta++;
      renderizarResultados();
    }
  });

  // Bloque QR
  document.getElementById('btnAmpliarQR').addEventListener('click', ampliarQR);
  document.getElementById('btnCopiarEnlace').addEventListener('click', () => {
    if (!estadoDoc.sesionActual) return;
    navigator.clipboard.writeText(urlEstudiante(estadoDoc.sesionActual.id_sesion));
    mostrarToast('Enlace copiado al portapapeles', 'ok');
  });
  document.getElementById('btnDescargarQR').addEventListener('click', descargarQR);
  document.getElementById('btnAbrirAlumno').addEventListener('click', () => {
    if (!estadoDoc.sesionActual) return;
    window.open(urlEstudiante(estadoDoc.sesionActual.id_sesion), '_blank');
  });
}

async function iniciarPanelDocente() {
  document.getElementById('vistaLogin').classList.add('hidden');
  document.getElementById('vistaPanel').classList.remove('hidden');

  try {
    const info = await llamarAPI('infoSistema');
    if (info.ok) estadoDoc.sheetsUrl = info.sheetsUrl;
    await cargarEncuestas();
    iniciarPolling();
  } catch (err) {
    mostrarToast('Error iniciando panel: ' + err.message, 'error');
  }
}

async function cargarEncuestas() {
  const res = await llamarAPI('listarEncuestas');
  if (!res.ok) return mostrarToast(res.error, 'error');
  estadoDoc.encuestas = res.encuestas || [];
  const sel = document.getElementById('selEncuesta');
  sel.innerHTML = estadoDoc.encuestas.map(e =>
    `<option value="${escaparHTML(e.id_encuesta)}">${escaparHTML(e.nombre)} (${e.total_preguntas} preg.)</option>`
  ).join('');

  if (estadoDoc.encuestas.length > 0) {
    await cargarSesiones(sel.value);
  }
}

async function cargarSesiones(idEncuesta, seleccionarId = null) {
  const res = await llamarAPI('listarSesiones', { id_encuesta: idEncuesta });
  if (!res.ok) return;
  estadoDoc.sesiones = res.sesiones || [];
  const sel = document.getElementById('selSesion');

  if (estadoDoc.sesiones.length === 0) {
    sel.innerHTML = '<option value="">-- Sin sesiones (cree una nueva) --</option>';
    estadoDoc.sesionActual = null;
    estadoDoc.datosVivo = null;
    limpiarVistaSesion();
    return;
  }

  sel.innerHTML = estadoDoc.sesiones.map(s =>
    `<option value="${escaparHTML(s.id_sesion)}">[${escaparHTML(s.estado)}] ${escaparHTML(s.nombre_sesion)} (${escaparHTML(s.id_sesion)})</option>`
  ).join('');

  const target = seleccionarId || estadoDoc.sesiones[0].id_sesion;
  sel.value = target;
  seleccionarSesion(target);
}

function seleccionarSesion(idSesion) {
  const ses = estadoDoc.sesiones.find(s => s.id_sesion === idSesion);
  if (!ses) return;
  estadoDoc.sesionActual = ses;
  estadoDoc.indicePregunta = 0;

  document.getElementById('tituloSesionActual').textContent = ses.nombre_sesion;
  document.getElementById('subtituloSesion').textContent = `Encuesta: ${ses.nombre_encuesta || ses.id_encuesta} | Grupo: ${ses.grupo}`;
  actualizarBloqueQR(ses.id_sesion);
  actualizarEstadoUI(ses.estado);
  cargarResultadosEnVivo(true);
}

function limpiarVistaSesion() {
  document.getElementById('tituloSesionActual').textContent = 'Sin sesión seleccionada';
  document.getElementById('subtituloSesion').textContent = 'Cree una nueva sesión para generar el enlace y QR';
  document.getElementById('contenedorResultados').innerHTML = '<p class="text-muted">No hay datos para mostrar.</p>';
  document.getElementById('bloqueAnalitico').classList.add('hidden');
}

function actualizarEstadoUI(estado) {
  const badge = document.getElementById('badgeEstado');
  const btn = document.getElementById('btnActivar');
  badge.className = 'badge';
  if (estado === 'ACTIVA') {
    badge.classList.add('badge-activa');
    badge.textContent = 'Encuesta ACTIVA';
    btn.className = 'btn btn-danger';
    btn.textContent = 'Desactivar / Cerrar';
  } else if (estado === 'CERRADA') {
    badge.classList.add('badge-cerrada');
    badge.textContent = 'Encuesta CERRADA';
    btn.className = 'btn btn-success';
    btn.textContent = 'Reactivar Encuesta';
  } else {
    badge.classList.add('badge-inactiva');
    badge.textContent = 'Encuesta INACTIVA';
    btn.className = 'btn btn-success';
    btn.textContent = 'Activar Encuesta';
  }
}

async function toggleEstadoSesion() {
  if (!estadoDoc.sesionActual) return mostrarToast('Primero cree o seleccione una sesión', 'error');
  const activa = estadoDoc.sesionActual.estado === 'ACTIVA';
  const accion = activa ? 'desactivarSesion' : 'activarSesion';
  const selDur = document.getElementById('selDuracion').value;
  const duracion = selDur === 'custom'
    ? Number(document.getElementById('inputDuracionCustom').value || 15)
    : Number(selDur);

  const res = await llamarAPI(accion, { id_sesion: estadoDoc.sesionActual.id_sesion, duracion_min: duracion });
  if (!res.ok) return mostrarToast(res.error, 'error');

  estadoDoc.sesionActual.estado = res.estado;
  estadoDoc.sesionActual.hora_fin = res.hora_fin;
  actualizarEstadoUI(res.estado);
  mostrarToast(res.estado === 'ACTIVA' ? 'Sesión activada correctamente' : 'Sesión cerrada', 'ok');
  cargarResultadosEnVivo(true);
}

async function actualizarDuracion(minutos) {
  if (!estadoDoc.sesionActual) return;
  const res = await llamarAPI('fijarDuracion', { id_sesion: estadoDoc.sesionActual.id_sesion, duracion_min: minutos });
  if (res.ok) {
    estadoDoc.sesionActual.hora_fin = res.hora_fin;
    mostrarToast('Duración actualizada a ' + minutos + ' min', 'ok');
    cargarResultadosEnVivo(true);
  }
}

function iniciarPolling() {
  clearInterval(estadoDoc.pollingTimer);
  estadoDoc.pollingTimer = setInterval(() => {
    if (estadoDoc.sesionActual) cargarResultadosEnVivo(false);
  }, APP_CONFIG.POLLING_DOCENTE_MS);

  clearInterval(estadoDoc.relojTimer);
  estadoDoc.relojTimer = setInterval(actualizarRelojDocente, 1000);
}

function actualizarRelojDocente() {
  const el = document.getElementById('kpiTiempo');
  const ses = estadoDoc.datosVivo ? estadoDoc.datosVivo.sesion : estadoDoc.sesionActual;
  if (!ses || ses.estado !== 'ACTIVA' || !ses.hora_fin) {
    el.textContent = '--:--';
    return;
  }
  const rest = Math.floor((new Date(ses.hora_fin).getTime() - Date.now()) / 1000);
  if (rest <= 0) {
    el.textContent = '00:00';
    cargarResultadosEnVivo(true);
  } else {
    el.textContent = formatearReloj(rest);
  }
}

async function cargarResultadosEnVivo(forzar = false) {
  if (!estadoDoc.sesionActual) return;
  try {
    const res = await llamarAPI('resultadosEnVivo', { id_sesion: estadoDoc.sesionActual.id_sesion, forzar });
    if (!res.ok) return;
    estadoDoc.datosVivo = res;
    estadoDoc.sesionActual.estado = res.sesion.estado;
    estadoDoc.sesionActual.hora_fin = res.sesion.hora_fin;
    actualizarEstadoUI(res.sesion.estado);

    // KPIs
    document.getElementById('kpiIngresaron').textContent = res.kpis.ingresaron;
    document.getElementById('kpiRespondiendo').textContent = res.kpis.respondiendo;
    document.getElementById('kpiFinalizados').textContent = res.kpis.finalizados;
    document.getElementById('kpiPct').textContent = res.kpis.porcentaje_finalizacion + '%';
    document.getElementById('ultimaSync').textContent = 'Actualizado: ' + new Date().toLocaleTimeString();

    renderizarResultados();
    renderizarAnalitica();
  } catch (_) {}
}

function actualizarBotonesVista() {
  const ind = estadoDoc.modoVista === 'individual';
  document.getElementById('btnVistaIndividual').className = ind ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
  document.getElementById('btnVistaTodas').className = !ind ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
  document.getElementById('navIndividual').classList.toggle('hidden', !ind);
}

function destruirGraficas() {
  estadoDoc.graficas.forEach(g => g.destroy());
  estadoDoc.graficas = [];
}

function renderizarResultados() {
  destruirGraficas();
  const cont = document.getElementById('contenedorResultados');
  if (!estadoDoc.datosVivo || !estadoDoc.datosVivo.preguntas.length) {
    cont.innerHTML = '<p class="text-muted">Esta encuesta no tiene preguntas registradas.</p>';
    return;
  }

  const preguntas = estadoDoc.datosVivo.preguntas;
  const esInd = estadoDoc.modoVista === 'individual';
  actualizarBotonesVista();

  if (esInd) {
    document.getElementById('lblIndicePreg').textContent = `Pregunta ${estadoDoc.indicePregunta + 1} de ${preguntas.length}`;
    cont.className = '';
    const p = preguntas[estadoDoc.indicePregunta];
    cont.innerHTML = htmlTarjetaPregunta(p);
    montarGraficaPregunta(p);
  } else {
    cont.className = 'charts-grid';
    cont.innerHTML = preguntas.map(p => htmlTarjetaPregunta(p)).join('');
    preguntas.forEach(p => montarGraficaPregunta(p));
  }
}

function htmlTarjetaPregunta(p) {
  let cuerpo = '';
  if (p.tipo === 'abierta') {
    const items = p.abiertas.length
      ? p.abiertas.map(a => `
          <div class="open-item">
            ${estadoDoc.ocultarNombres ? '' : `<div class="meta">${escaparHTML(a.nombre)} (${escaparHTML(a.codigo)})</div>`}
            <div>${escaparHTML(a.texto)}</div>
          </div>`).join('')
      : '<p class="text-muted">Aún no hay respuestas abiertas.</p>';
    cuerpo = `<div class="open-list mt-1">${items}</div>`;
  } else {
    cuerpo = `<div class="chart-canvas-wrap"><canvas id="chart_p_${p.nro}"></canvas></div>`;
  }

  let statsHtml = '';
  if (p.estadisticas) {
    statsHtml = `
      <div class="stats-pills">
        <span class="stat-pill">n = <strong>${p.estadisticas.n}</strong></span>
        <span class="stat-pill">Media: <strong>${p.estadisticas.media}</strong></span>
        <span class="stat-pill">Mediana: <strong>${p.estadisticas.mediana}</strong></span>
        <span class="stat-pill">Desv. Est.: <strong>${p.estadisticas.desv}</strong></span>
      </div>`;
  } else {
    statsHtml = `<div class="stats-pills"><span class="stat-pill">Respuestas: <strong>${p.total}</strong></span></div>`;
  }

  return `
    <div class="chart-box">
      <div class="q-dim">${escaparHTML(p.dimension)} · P${p.nro}</div>
      <div class="q-title">${escaparHTML(p.texto)}</div>
      ${cuerpo}
      ${statsHtml}
    </div>`;
}

function montarGraficaPregunta(p) {
  if (p.tipo === 'abierta') return;
  const canvas = document.getElementById('chart_p_' + p.nro);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  if (p.tipo === 'likert4' || p.tipo === 'likert5') {
    const colores = p.tipo === 'likert4' ? APP_CONFIG.COLORES_LIKERT4 : APP_CONFIG.COLORES_LIKERT5;
    const max = p.tipo === 'likert4' ? 4 : 5;
    const datasets = [];
    for (let k = 1; k <= max; k++) {
      const etiqueta = (p.opciones && p.opciones[k - 1]) ? p.opciones[k - 1] : String(k);
      const pct = p.porcentajes[String(k)] || 0;
      const n = p.conteos[String(k)] || 0;
      datasets.push({
        label: `${etiqueta}: ${pct}% (n=${n})`,
        data: [pct],
        backgroundColor: colores[k - 1] || '#3b82f6',
        borderRadius: 4
      });
    }

    const g = new Chart(ctx, {
      type: 'bar',
      data: { labels: ['Distribución (%)'], datasets },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { stacked: true, max: 100, ticks: { color: '#cbd5e1', callback: v => v + '%' }, grid: { color: '#1e293b' } },
          y: { stacked: true, display: false }
        },
        plugins: {
          legend: { position: 'bottom', labels: { color: '#e2e8f0', boxWidth: 14, font: { size: 12 } } }
        }
      }
    });
    estadoDoc.graficas.push(g);
  } else {
    const labels = Object.keys(p.conteos).map(k => `${k}: ${p.porcentajes[k] || 0}% (n=${p.conteos[k]})`);
    const dataVals = Object.keys(p.conteos).map(k => p.porcentajes[k] || 0);
    const colores = p.tipo === 'dicotomica' ? APP_CONFIG.COLORES_DICOTOMICA : APP_CONFIG.COLORES_GENERICOS;

    const g = new Chart(ctx, {
      type: p.tipo === 'dicotomica' ? 'doughnut' : 'bar',
      data: {
        labels,
        datasets: [{ data: dataVals, backgroundColor: colores, borderWidth: 0 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: '#e2e8f0' } }
        }
      }
    });
    estadoDoc.graficas.push(g);
  }
}

function renderizarAnalitica() {
  const d = estadoDoc.datosVivo;
  const bloque = document.getElementById('bloqueAnalitico');
  if (!d || (!d.ranking_likert.length && !d.dimensiones.length)) {
    bloque.classList.add('hidden');
    return;
  }
  bloque.classList.remove('hidden');

  // Dimensiones
  document.getElementById('tablaDimensiones').innerHTML = `
    <table>
      <thead><tr><th>Dimensión</th><th>Media</th><th>Mediana</th><th>DE</th></tr></thead>
      <tbody>
        ${d.dimensiones.map(x => `
          <tr>
            <td><strong>${escaparHTML(x.dimension)}</strong></td>
            <td>${x.estadisticas.media}</td>
            <td>${x.estadisticas.mediana}</td>
            <td>${x.estadisticas.desv}</td>
          </tr>`).join('')}
      </tbody>
    </table>`;

  // Rangos
  const rgs = d.rangos || [];
  document.getElementById('tablaRangos').innerHTML = rgs.length ? `
    <p class="text-muted mb-1">Puntaje promedio del grupo: <strong>${d.puntaje_global.media}</strong> (n=${d.puntaje_global.n})</p>
    <table>
      <thead><tr><th>Rango</th><th>Interpretación</th><th>n (%)</th></tr></thead>
      <tbody>
        ${rgs.map(r => `
          <tr>
            <td>${r.min}–${r.max}</td>
            <td><strong>${escaparHTML(r.etiqueta)}</strong></td>
            <td>${r.n} (${r.pct}%)</td>
          </tr>`).join('')}
      </tbody>
    </table>` : '<p class="text-muted">Sin rangos definidos. Use "Rangos Likert" para configurarlos.</p>';

  // Ranking Top 10
  document.getElementById('tablaRanking').innerHTML = `
    <table>
      <thead><tr><th>#</th><th>Dimensión</th><th>Ítem</th><th>Media</th><th>DE</th></tr></thead>
      <tbody>
        ${d.ranking_likert.slice(0, 10).map((r, i) => `
          <tr>
            <td>${i + 1}</td>
            <td>${escaparHTML(r.dimension)}</td>
            <td>P${r.nro}. ${escaparHTML(r.texto)}</td>
            <td><strong>${r.media}</strong></td>
            <td>${r.desv}</td>
          </tr>`).join('')}
      </tbody>
    </table>`;
}

/**
 * QR, MODALES, HISTORIAL Y EXPORTACIÓN
 */
function actualizarBloqueQR(idSesion) {
  const url = urlEstudiante(idSesion);
  document.getElementById('lblCodigoSesion').textContent = idSesion;
  document.getElementById('lblEnlaceSesion').textContent = url;
  const cont = document.getElementById('qrContainer');
  cont.innerHTML = '';
  new QRCode(cont, { text: url, width: 190, height: 190, correctLevel: QRCode.CorrectLevel.M });
}

function ampliarQR() {
  if (!estadoDoc.sesionActual) return;
  const url = urlEstudiante(estadoDoc.sesionActual.id_sesion);
  document.getElementById('qrGrandeTitulo').textContent = estadoDoc.sesionActual.nombre_sesion;
  document.getElementById('qrGrandeCodigo').textContent = estadoDoc.sesionActual.id_sesion;
  document.getElementById('qrGrandeUrl').textContent = url;
  const cont = document.getElementById('qrGrandeContainer');
  cont.innerHTML = '';
  new QRCode(cont, { text: url, width: 320, height: 320, correctLevel: QRCode.CorrectLevel.M });
  abrirModal('modalQRGrande');
}

function descargarQR() {
  const canvas = document.querySelector('#qrContainer canvas');
  const img = document.querySelector('#qrContainer img');
  const dataUrl = canvas ? canvas.toDataURL('image/png') : (img ? img.src : null);
  if (!dataUrl) return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = 'QR_' + (estadoDoc.sesionActual ? estadoDoc.sesionActual.id_sesion : 'sesion') + '.png';
  a.click();
}

async function crearNuevaSesion(e) {
  e.preventDefault();
  const idEncuesta = document.getElementById('selEncuesta').value;
  if (!idEncuesta) return mostrarToast('Seleccione una encuesta', 'error');

  const res = await llamarAPI('crearSesion', {
    id_encuesta: idEncuesta,
    nombre_sesion: document.getElementById('nsNombre').value,
    grupo: document.getElementById('nsGrupo').value,
    curso: document.getElementById('nsCurso').value,
    duracion_min: Number(document.getElementById('nsDuracion').value || 15),
    permitir_reintento: document.getElementById('nsReintento').value,
    anonima: document.getElementById('nsAnonima').value
  });

  if (!res.ok) return mostrarToast(res.error, 'error');
  cerrarModal('modalNuevaSesion');
  document.getElementById('formNuevaSesion').reset();
  mostrarToast('Sesión creada: ' + res.id_sesion, 'ok');
  await cargarSesiones(idEncuesta, res.id_sesion);
}

function abrirModalEditarNombres() {
  if (!estadoDoc.sesionActual) return;
  const enc = estadoDoc.encuestas.find(e => e.id_encuesta === estadoDoc.sesionActual.id_encuesta);
  document.getElementById('edNombreEncuesta').value = enc ? enc.nombre : '';
  document.getElementById('edNombreSesion').value = estadoDoc.sesionActual.nombre_sesion;
  abrirModal('modalEditarNombres');
}

async function guardarNombresEditados(e) {
  e.preventDefault();
  const idEnc = estadoDoc.sesionActual.id_encuesta;
  const idSes = estadoDoc.sesionActual.id_sesion;
  await llamarAPI('editarNombreEncuesta', { id_encuesta: idEnc, nombre: document.getElementById('edNombreEncuesta').value });
  await llamarAPI('editarNombreSesion', { id_sesion: idSes, nombre_sesion: document.getElementById('edNombreSesion').value });
  cerrarModal('modalEditarNombres');
  mostrarToast('Nombres actualizados', 'ok');
  await cargarEncuestas();
  await cargarSesiones(idEnc, idSes);
}

async function sincronizarSheets() {
  if (!estadoDoc.sesionActual) return;
  const res = await llamarAPI('sincronizarSheets', { id_sesion: estadoDoc.sesionActual.id_sesion });
  mostrarToast(res.ok ? res.mensaje : res.error, res.ok ? 'ok' : 'error');
}

async function exportarDatos(formato, idSesionForzado = null) {
  const idSes = idSesionForzado || (estadoDoc.sesionActual && estadoDoc.sesionActual.id_sesion);
  if (!idSes) return;
  mostrarToast('Generando archivo ' + formato.toUpperCase() + '...');
  const res = await llamarAPI('exportar', { id_sesion: idSes });
  if (!res.ok) return mostrarToast(res.error, 'error');

  const wb = XLSX.utils.book_new();
  const wsEst = XLSX.utils.json_to_sheet(res.estudiantes.length ? res.estudiantes : [{ Mensaje: 'Sin participantes' }]);
  const wsRes = XLSX.utils.json_to_sheet(res.resumen.length ? res.resumen : [{ Mensaje: 'Sin preguntas' }]);
  XLSX.utils.book_append_sheet(wb, wsEst, 'Respuestas_Estudiantes');
  XLSX.utils.book_append_sheet(wb, wsRes, 'Resumen_Preguntas');

  const nombreArchivo = `Encuesta_${idSes}.${formato}`;
  if (formato === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(wsEst);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nombreArchivo;
    a.click();
  } else {
    XLSX.writeFile(wb, nombreArchivo);
  }
}

async function abrirHistorial() {
  const res = await llamarAPI('historial');
  if (!res.ok) return mostrarToast(res.error, 'error');
  const tbody = document.getElementById('tbodyHistorial');
  tbody.innerHTML = (res.historial || []).map(h => `
    <tr>
      <td>${escaparHTML(h.fecha)}</td>
      <td><strong>${escaparHTML(h.nombre_sesion)}</strong><br><small class="text-muted">${escaparHTML(h.encuesta)}</small></td>
      <td>${escaparHTML(h.grupo)}</td>
      <td>${h.total_ingresaron}</td>
      <td>${h.total_finalizados}</td>
      <td>${h.porcentaje_finalizacion}%</td>
      <td>${escaparHTML(h.duracion_real)}</td>
      <td class="flex-gap">
        <button class="btn btn-primary btn-sm" onclick="verDesdeHistorial('${escaparHTML(h.id_encuesta)}','${escaparHTML(h.id_sesion)}')">Ver</button>
        <button class="btn btn-warning btn-sm" onclick="exportarDatos('xlsx','${escaparHTML(h.id_sesion)}')">Excel</button>
        <button class="btn btn-cyan btn-sm" onclick="duplicarDesdeHistorial('${escaparHTML(h.id_sesion)}','${escaparHTML(h.id_encuesta)}')">Duplicar</button>
      </td>
    </tr>`).join('');
  abrirModal('modalHistorial');
}

window.verDesdeHistorial = async function(idEnc, idSes) {
  cerrarModal('modalHistorial');
  document.getElementById('selEncuesta').value = idEnc;
  await cargarSesiones(idEnc, idSes);
};

window.duplicarDesdeHistorial = async function(idSes, idEnc) {
  const grupo = prompt('Nombre del nuevo grupo / aula:', 'Grupo B');
  if (!grupo) return;
  const res = await llamarAPI('duplicarSesion', { id_sesion: idSes, nuevo_grupo: grupo });
  if (res.ok) {
    mostrarToast('Sesión duplicada: ' + res.id_sesion, 'ok');
    cerrarModal('modalHistorial');
    document.getElementById('selEncuesta').value = idEnc;
    await cargarSesiones(idEnc, res.id_sesion);
  }
};

async function procesarImportacionJSON() {
  const file = document.getElementById('fileImportJSON').files[0];
  if (!file) return mostrarToast('Seleccione un archivo .json', 'error');
  try {
    const texto = await file.text();
    const data = JSON.parse(texto);
    const res = await llamarAPI('crearEncuesta', data);
    if (!res.ok) return mostrarToast(res.error, 'error');
    cerrarModal('modalImportar');
    mostrarToast('Encuesta importada: ' + res.nombre, 'ok');
    await cargarEncuestas();
  } catch (err) {
    mostrarToast('JSON inválido: ' + err.message, 'error');
  }
}

function abrirModalRangos() {
  if (!estadoDoc.datosVivo) return;
  document.getElementById('txtRangosJSON').value = JSON.stringify(estadoDoc.datosVivo.rangos_config || [], null, 2);
  abrirModal('modalRangos');
}

async function guardarRangos() {
  try {
    const rangos = JSON.parse(document.getElementById('txtRangosJSON').value);
    const res = await llamarAPI('editarRangosEncuesta', {
      id_encuesta: estadoDoc.sesionActual.id_encuesta,
      rangos
    });
    if (!res.ok) return mostrarToast(res.error, 'error');
    cerrarModal('modalRangos');
    mostrarToast('Rangos guardados', 'ok');
    cargarResultadosEnVivo(true);
  } catch (err) {
    mostrarToast('Formato JSON inválido', 'error');
  }
}

function abrirModal(id) { document.getElementById(id).classList.add('open'); }
window.cerrarModal = function(id) { document.getElementById(id).classList.remove('open'); };
