/**
 * ============================================================================
 * PANEL ESTUDIANTE - LÓGICA COMPLETA
 * ============================================================================
 */
const est = {
  idSesion: '',
  sesion: null,
  encuesta: null,
  preguntas: [],
  codigo: '',
  nombre: '',
  respuestas: {}, // { nro: { valor, texto_abierto } }
  modoPaso: true, // true = 1 pregunta por pantalla, false = lista completa
  indice: 0,
  heartbeatTimer: null,
  relojTimer: null,
  finalizado: false
};

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  est.idSesion = (params.get('s') || '').trim().toUpperCase();
  if (!est.idSesion) {
    mostrarEstadoError('Enlace incompleto', 'No se especificó el código de sesión (?s=CODIGO).');
    return;
  }
  cargarSesionPublica();
  enlazarEventosEstudiante();
});

function enlazarEventosEstudiante() {
  document.getElementById('formIngreso').addEventListener('submit', registrarEstudiante);

  document.getElementById('btnCambiarModoEst').addEventListener('click', () => {
    est.modoPaso = !est.modoPaso;
    document.getElementById('btnCambiarModoEst').textContent = est.modoPaso ? 'Ver todas' : 'Una por pantalla';
    renderizarPreguntasEstudiante();
  });

  document.getElementById('btnEstPrev').addEventListener('click', () => {
    if (est.indice > 0) {
      est.indice--;
      renderizarPreguntasEstudiante();
    }
  });

  document.getElementById('btnEstNext').addEventListener('click', () => {
    if (est.indice < est.preguntas.length - 1) {
      est.indice++;
      renderizarPreguntasEstudiante();
    }
  });

  document.getElementById('btnFinalizar').addEventListener('click', () => enviarFinalizacion(false));
}

function mostrarEstadoError(titulo, msg) {
  document.getElementById('estadoTitulo').textContent = titulo;
  document.getElementById('estadoMensaje').textContent = msg;
  document.getElementById('btnReintentar').classList.remove('hidden');
}

async function cargarSesionPublica() {
  try {
    const res = await llamarAPI('obtenerEncuestaPublica', { id_sesion: est.idSesion });
    if (!res.ok) {
      mostrarEstadoError(res.nombre_sesion || 'Encuesta no disponible', res.error);
      return;
    }

    est.sesion = res.sesion;
    est.encuesta = res.encuesta;
    est.preguntas = res.preguntas;

    document.getElementById('vistaEstado').classList.add('hidden');
    document.getElementById('vistaIngreso').classList.remove('hidden');
    document.getElementById('ingGrupo').textContent = `${est.sesion.grupo} · Sesión ${est.sesion.id_sesion}`;
    document.getElementById('ingTitulo').textContent = est.sesion.nombre_sesion;
    document.getElementById('ingInstruccion').textContent = est.encuesta.instruccion || est.encuesta.descripcion;

    if (est.sesion.anonima) {
      document.getElementById('campoNombreWrap').classList.add('hidden');
      document.getElementById('estNombre').required = false;
    }

    // Recuperar credenciales si recargó la página
    const guardado = localStorage.getItem('EST_DATA_' + est.idSesion);
    if (guardado) {
      const obj = JSON.parse(guardado);
      if (obj.codigo) document.getElementById('estCodigo').value = obj.codigo;
      if (obj.nombre) document.getElementById('estNombre').value = obj.nombre;
    }
  } catch (err) {
    mostrarEstadoError('Error de conexión', err.message);
  }
}

async function registrarEstudiante(e) {
  e.preventDefault();
  est.codigo = document.getElementById('estCodigo').value.trim().toUpperCase();
  est.nombre = est.sesion.anonima ? 'Anónimo' : document.getElementById('estNombre').value.trim();
  document.getElementById('ingError').textContent = '';

  try {
    const res = await llamarAPI('registrarIngreso', {
      id_sesion: est.idSesion,
      codigo: est.codigo,
      nombre: est.nombre
    });

    if (!res.ok) {
      document.getElementById('ingError').textContent = res.error;
      return;
    }

    // Combinar respuestas previas del servidor y de localStorage
    const localKey = 'EST_DATA_' + est.idSesion;
    const localObj = JSON.parse(localStorage.getItem(localKey) || '{}');
    if (localObj.codigo === est.codigo && localObj.respuestas) {
      est.respuestas = localObj.respuestas;
    }
    (res.respuestas_previas || []).forEach(r => {
      est.respuestas[r.nro_pregunta] = { valor: r.valor, texto_abierto: r.texto_abierto };
    });
    guardarLocal();

    document.getElementById('vistaIngreso').classList.add('hidden');
    document.getElementById('vistaEncuesta').classList.remove('hidden');
    document.getElementById('encNombreTop').textContent = est.sesion.nombre_sesion;

    renderizarPreguntasEstudiante();
    actualizarProgresoUI();
    iniciarHeartbeatYReloj();
  } catch (err) {
    document.getElementById('ingError').textContent = err.message;
  }
}

function guardarLocal() {
  localStorage.setItem('EST_DATA_' + est.idSesion, JSON.stringify({
    codigo: est.codigo,
    nombre: est.nombre,
    respuestas: est.respuestas
  }));
}

function renderizarPreguntasEstudiante() {
  const cont = document.getElementById('contenedorPreguntas');
  const lista = est.modoPaso ? [est.preguntas[est.indice]] : est.preguntas;

  cont.innerHTML = lista.map(p => {
    const def = TIPOS_PREGUNTA[p.tipo] || TIPOS_PREGUNTA['opcion_unica'];
    const actual = est.respuestas[p.nro];
    const valActual = p.tipo === 'abierta'
      ? (actual ? actual.texto_abierto : '')
      : (actual ? actual.valor : '');

    return `
      <div class="q-card">
        <div class="q-dim">${escaparHTML(p.dimension)} · Pregunta ${p.nro} de ${est.preguntas.length} ${p.obligatoria ? '*' : '(Opcional)'}</div>
        <div class="q-title">${escaparHTML(p.texto)}</div>
        ${def.renderEstudiante(p, valActual)}
      </div>`;
  }).join('');

  // Enlazar clics en botones de alternativas
  cont.querySelectorAll('.opt-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const nro = Number(btn.dataset.nro);
      const val = btn.dataset.val;
      est.respuestas[nro] = { valor: val, texto_abierto: '' };
      guardarLocal();

      // Resaltar selección
      btn.parentElement.querySelectorAll('.opt-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');

      actualizarProgresoUI();
      autoguardarPregunta(nro);
    });
  });

  // Enlazar textarea de preguntas abiertas (con debounce)
  cont.querySelectorAll('.input-abierta').forEach(txt => {
    let deb = null;
    txt.addEventListener('input', () => {
      const nro = Number(txt.dataset.nro);
      const cnt = document.getElementById('cnt_' + nro);
      if (cnt) cnt.textContent = txt.value.length;
      est.respuestas[nro] = { valor: '', texto_abierto: txt.value };
      guardarLocal();
      actualizarProgresoUI();
      clearTimeout(deb);
      deb = setTimeout(() => autoguardarPregunta(nro), 800);
    });
  });

  // Controles de paso
  const paso = document.getElementById('controlesPaso');
  paso.classList.toggle('hidden', !est.modoPaso);
  document.getElementById('btnEstPrev').disabled = est.indice === 0;
  document.getElementById('btnEstNext').disabled = est.indice >= est.preguntas.length - 1;
}

function calcularProgresoPct() {
  const total = est.preguntas.length || 1;
  let respCount = 0;
  est.preguntas.forEach(p => {
    const r = est.respuestas[p.nro];
    if (r && (String(r.valor || '').trim() !== '' || String(r.texto_abierto || '').trim() !== '')) {
      respCount++;
    }
  });
  return { respondidas: respCount, total, pct: Math.round((respCount / total) * 100) };
}

function actualizarProgresoUI() {
  const pr = calcularProgresoPct();
  document.getElementById('encProgresoTexto').textContent = `${pr.respondidas} de ${pr.total} respondidas (${pr.pct}%)`;
  document.getElementById('barraProgreso').style.width = pr.pct + '%';
}

async function autoguardarPregunta(nro) {
  if (est.finalizado) return;
  const r = est.respuestas[nro];
  if (!r) return;
  try {
    await llamarAPI('guardarRespuesta', {
      id_sesion: est.idSesion,
      codigo: est.codigo,
      nro_pregunta: nro,
      valor: r.valor,
      texto_abierto: r.texto_abierto,
      progreso_pct: calcularProgresoPct().pct
    });
  } catch (_) {}
}

function iniciarHeartbeatYReloj() {
  clearInterval(est.heartbeatTimer);
  est.heartbeatTimer = setInterval(() => {
    if (est.finalizado) return;
    llamarAPI('latido', {
      id_sesion: est.idSesion,
      codigo: est.codigo,
      progreso_pct: calcularProgresoPct().pct
    }).catch(() => {});
  }, APP_CONFIG.HEARTBEAT_ESTUDIANTE_MS);

  clearInterval(est.relojTimer);
  est.relojTimer = setInterval(() => {
    if (est.finalizado || !est.sesion.hora_fin) return;
    const rest = Math.floor((new Date(est.sesion.hora_fin).getTime() - Date.now()) / 1000);
    document.getElementById('estReloj').textContent = formatearReloj(rest);
    if (rest <= 0) {
      clearInterval(est.relojTimer);
      mostrarToast('Tiempo terminado. Enviando tus respuestas...', 'info');
      enviarFinalizacion(true);
    }
  }, 1000);
}

async function enviarFinalizacion(porTiempo) {
  if (est.finalizado) return;

  // Validar preguntas obligatorias (salvo cierre automático por tiempo)
  if (!porTiempo) {
    const faltantes = est.preguntas.filter(p => {
      if (!p.obligatoria) return false;
      const r = est.respuestas[p.nro];
      return !r || (String(r.valor || '').trim() === '' && String(r.texto_abierto || '').trim() === '');
    });

    if (faltantes.length > 0) {
      mostrarToast(`Faltan ${faltantes.length} preguntas obligatorias (ej. P${faltantes[0].nro}).`, 'error');
      est.indice = est.preguntas.findIndex(p => p.nro === faltantes[0].nro);
      renderizarPreguntasEstudiante();
      return;
    }
  }

  est.finalizado = true;
  clearInterval(est.heartbeatTimer);
  clearInterval(est.relojTimer);

  const btn = document.getElementById('btnFinalizar');
  btn.disabled = true;
  btn.textContent = 'Enviando respuestas...';

  const lote = Object.keys(est.respuestas).map(nro => ({
    nro_pregunta: Number(nro),
    valor: est.respuestas[nro].valor,
    texto_abierto: est.respuestas[nro].texto_abierto
  }));

  try {
    const res = await llamarAPI('finalizar', {
      id_sesion: est.idSesion,
      codigo: est.codigo,
      respuestas: lote
    });
    localStorage.removeItem('EST_DATA_' + est.idSesion);
    document.getElementById('vistaEncuesta').classList.add('hidden');
    document.getElementById('vistaGracias').classList.remove('hidden');
    if (res.mensaje) document.getElementById('graciasMensaje').textContent = res.mensaje;
  } catch (err) {
    est.finalizado = false;
    btn.disabled = false;
    btn.textContent = 'Reintentar envío';
    mostrarToast('Error al enviar: ' + err.message, 'error');
  }
}
