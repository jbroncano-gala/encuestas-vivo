/**
 * ============================================================================
 * CONFIGURACIÓN CENTRAL DEL SISTEMA
 * ============================================================================
 * Modifica API_URL con la URL de tu Web App de Google Apps Script.
 */
const APP_CONFIG = {
  // Reemplazar tras implementar Apps Script como Aplicación Web
  API_URL: 'https://script.google.com/macros/s/AKfycbxMdXxLCCOIS6f2Z9cOvuopRTFjB3eVL_uSD_gnWmeZNDYAHowFUB-4ZMP8CN32JhDz3Q/exec',

  // Identidad visual (un solo lugar para logo y textos)
  INSTITUCION: 'Postgrado Universitario',
  LOGO_TEXTO: 'EN',
  TITULO_SISTEMA: 'Sistema de Encuestas en Tiempo Real',

  // Intervalos de sincronización (en milisegundos)
  POLLING_DOCENTE_MS: 5000,
  HEARTBEAT_ESTUDIANTE_MS: 10000,

  // Colores consistentes por alternativa para Chart.js
  COLORES_LIKERT4: ['#10b981', '#3b82f6', '#f59e0b', '#ef4444'],
  COLORES_LIKERT5: ['#ef4444', '#f97316', '#eab308', '#3b82f6', '#10b981'],
  COLORES_DICOTOMICA: ['#10b981', '#ef4444'],
  COLORES_GENERICOS: ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899']
};

/**
 * REGISTRO MODULAR DE TIPOS DE PREGUNTA
 * Permite agregar nuevos tipos llamando a registrarTipoPregunta(tipo, definicion)
 * sin tocar el núcleo del sistema.
 */
const TIPOS_PREGUNTA = {};

function registrarTipoPregunta(tipo, definicion) {
  TIPOS_PREGUNTA[tipo] = definicion;
}

// 1. Likert 4
registrarTipoPregunta('likert4', {
  etiqueta: 'Escala Likert (1-4)',
  esNumerica: true,
  colores: APP_CONFIG.COLORES_LIKERT4,
  renderEstudiante(pregunta, valorActual, onChange) {
    const opciones = pregunta.opciones.length ? pregunta.opciones : ['1 Nunca', '2 Rara vez', '3 A veces', '4 Con frecuencia'];
    return `
      <div class="options-grid">
        ${opciones.map((txt, idx) => {
          const val = String(idx + 1);
          const sel = String(valorActual) === val ? 'selected' : '';
          return `<button type="button" class="opt-btn ${sel}" data-nro="${pregunta.nro}" data-val="${val}">${escaparHTML(txt)}</button>`;
        }).join('')}
      </div>`;
  }
});

// 2. Likert 5
registrarTipoPregunta('likert5', {
  etiqueta: 'Escala Likert (1-5)',
  esNumerica: true,
  colores: APP_CONFIG.COLORES_LIKERT5,
  renderEstudiante(pregunta, valorActual) {
    const opciones = pregunta.opciones.length ? pregunta.opciones : ['1', '2', '3', '4', '5'];
    return `
      <div class="options-grid">
        ${opciones.map((txt, idx) => {
          const val = String(idx + 1);
          const sel = String(valorActual) === val ? 'selected' : '';
          return `<button type="button" class="opt-btn ${sel}" data-nro="${pregunta.nro}" data-val="${val}">${escaparHTML(txt)}</button>`;
        }).join('')}
      </div>`;
  }
});

// 3. Dicotómica (SI / NO)
registrarTipoPregunta('dicotomica', {
  etiqueta: 'Dicotómica (SI / NO)',
  esNumerica: false,
  colores: APP_CONFIG.COLORES_DICOTOMICA,
  renderEstudiante(pregunta, valorActual) {
    const opciones = pregunta.opciones.length ? pregunta.opciones : ['SI', 'NO'];
    return `
      <div class="options-grid">
        ${opciones.map(op => {
          const sel = String(valorActual) === op ? 'selected' : '';
          return `<button type="button" class="opt-btn ${sel}" data-nro="${pregunta.nro}" data-val="${escaparHTML(op)}">${escaparHTML(op)}</button>`;
        }).join('')}
      </div>`;
  }
});

// 4. Opción única (extensible)
registrarTipoPregunta('opcion_unica', {
  etiqueta: 'Opción única',
  esNumerica: false,
  colores: APP_CONFIG.COLORES_GENERICOS,
  renderEstudiante(pregunta, valorActual) {
    return `
      <div class="options-grid">
        ${(pregunta.opciones || []).map(op => {
          const sel = String(valorActual) === op ? 'selected' : '';
          return `<button type="button" class="opt-btn ${sel}" data-nro="${pregunta.nro}" data-val="${escaparHTML(op)}">${escaparHTML(op)}</button>`;
        }).join('')}
      </div>`;
  }
});

// 5. Abierta (máx. 300 caracteres)
registrarTipoPregunta('abierta', {
  etiqueta: 'Respuesta abierta',
  esNumerica: false,
  colores: APP_CONFIG.COLORES_GENERICOS,
  renderEstudiante(pregunta, valorActual) {
    const texto = valorActual || '';
    return `
      <textarea rows="3" maxlength="300" class="input-abierta" data-nro="${pregunta.nro}" placeholder="Escriba su respuesta aquí (máx. 300 caracteres)...">${escaparHTML(texto)}</textarea>
      <div class="text-muted mt-1" style="font-size:0.78rem; text-align:right;">
        <span id="cnt_${pregunta.nro}">${texto.length}</span> / 300 caracteres
      </div>`;
  }
});
