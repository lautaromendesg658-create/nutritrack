// PrestaControl → planilla de cobros
// Recibe de la app las cuotas pendientes y las escribe en la hoja "Cuotas" de ESTA planilla.
// Se pega en Extensiones → Apps Script de la planilla y se implementa como aplicación web
// (pasos en LEEME.md). No guarda claves ni manda nada a ningún otro lado.
//
// Columnas de la hoja "Cuotas" (fila 1 = encabezados, una fila por cuota con saldo):
//   A vence            fecha de vencimiento, texto AAAA-MM-DD
//   B cliente          nombre del cliente
//   C monto_pendiente  lo que falta de esa cuota (sin mora ni cobrador)
//   D cuota            "Cuota 3/20" o "Acuerdo 1/3"
//   E de_quien         "Mío" o el nombre del socio
//   F es_mio           SI / NO
//   G prestamo_id      identificador interno del préstamo
//   H actualizado      cuándo la app mandó esta copia (AAAA-MM-DD HH:MM, hora del celular)

const HOJA = 'Cuotas';
const ENCABEZADOS = ['vence', 'cliente', 'monto_pendiente', 'cuota', 'de_quien', 'es_mio', 'prestamo_id', 'actualizado'];

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return respuesta({ ok: false, error: 'ocupada, reintentá' });
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!d || !Array.isArray(d.filas)) throw new Error('formato inesperado');
    const act = texto(d.actualizado || '');
    const filas = d.filas.map(function (f) {
      return [texto(f[0]), texto(f[1]), Number(f[2]) || 0, texto(f[3]), texto(f[4]),
              f[5] === 'SI' ? 'SI' : 'NO', texto(f[6]), act];
    });
    const sh = hoja();
    sh.clearContents();
    sh.getRange('A:A').setNumberFormat('@'); // que la fecha quede como texto AAAA-MM-DD
    sh.getRange('H:H').setNumberFormat('@');
    sh.getRange(1, 1, 1, ENCABEZADOS.length).setValues([ENCABEZADOS]).setFontWeight('bold');
    if (filas.length) sh.getRange(2, 1, filas.length, ENCABEZADOS.length).setValues(filas);
    sh.setFrozenRows(1);
    return respuesta({ ok: true, filas: filas.length });
  } catch (err) {
    return respuesta({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

// Abrir la dirección /exec en el navegador sirve para ver que está andando.
function doGet() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA);
  const n = sh ? Math.max(0, sh.getLastRow() - 1) : 0;
  const act = sh && n ? sh.getRange(2, 8).getDisplayValue() : '';
  return respuesta({ ok: true, filas: n, actualizado: act });
}

// La hoja "Cuotas", siempre primera. Si la planilla es nueva, usa la hoja vacía que trae.
function hoja() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(HOJA);
  if (!sh) {
    const primera = ss.getSheets()[0];
    if (primera && primera.getLastRow() === 0) { primera.setName(HOJA); sh = primera; }
    else sh = ss.insertSheet(HOJA, 0);
  }
  if (ss.getSheets()[0].getName() !== HOJA) { ss.setActiveSheet(sh); ss.moveActiveSheet(1); }
  return sh;
}

// Texto seguro: si empieza con = + - @ la planilla lo tomaría como fórmula; el apóstrofe lo evita.
function texto(v) {
  const s = String(v == null ? '' : v).slice(0, 200);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function respuesta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
