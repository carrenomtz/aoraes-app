// Estimación fiscal aproximada del perfil fiscal (fiscal.js → fiscalEstimacion) y apertura del apartado (fiscal-ui.js → fiscalCardHTML).
// Oráculos: cuotas de la tarifa §32a 2026 de impuesto.js (ya probada) y aritmética a mano para los casos de ejemplo. `node tests/fiscal-estimacion.test.js`.
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const F = require('../fiscal.js');
const IMP = require('../impuesto.js');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ok   ' + name); } catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); } }
const T0 = '2026-12-04T10:00:00.000Z';
// Perfil con valores fijados a mano (estado «proporcionado», no hace falta permiso)
function perfil(campos) { const rec = {}; F.normalizeFiscal(rec); for (const k of Object.keys(campos)) F.fiscalFijar(rec.fiscal, k, campos[k], 'manual', T0); return rec; }

console.log('\nEstimación fiscal aproximada');
test('sin sueldo bruto no hay estimación', () => { assert.strictEqual(F.fiscalEstimacion(perfil({}).fiscal), null); });
test('ignora valores desconocidos: solo estado civil no basta', () => {
  assert.strictEqual(F.fiscalEstimacion(perfil({ marital_status: 'single' }).fiscal), null);
});
test('soltero/a 50.000 € sin Kirchensteuer: base 78 % = 39.000 €, impuesto = cuota §32a', () => {
  const e = F.fiscalEstimacion(perfil({ gross_salary_primary: 50000, marital_status: 'single', church_tax_status: 'no' }).fiscal);
  assert.strictEqual(e.zve, 39000); assert.strictEqual(e.impuesto, IMP.cuota(39000)); assert.strictEqual(e.impuesto, 6894);
  assert.strictEqual(e.tipoEfectivo, 17.7); assert.strictEqual(e.tipoMarginal, 31.3); assert.strictEqual(e.conjunta, false); assert.deepStrictEqual(e.supuestos, []);
});
test('casados con dos sueldos (50.000 + 30.000 €), Bayern con Kirchensteuer: Splitting y 8 %', () => {
  const e = F.fiscalEstimacion(perfil({ gross_salary_primary: 50000, gross_salary_partner: 30000, marital_status: 'married', church_tax_status: 'yes', federal_state: 'Bayern' }).fiscal);
  assert.strictEqual(e.conjunta, true); assert.strictEqual(e.ingresoBruto, 80000); assert.strictEqual(e.zve, 62400);
  assert.strictEqual(e.impuesto, Math.round(2 * IMP.cuota(31200) * 1.08)); assert.strictEqual(e.impuesto, 9843);
  assert.strictEqual(e.kirchensteuer, 0.08); assert.strictEqual(e.tipoMarginal, 30.9);
});
test('Kirchensteuer sin Bundesland: se supone el 9 % y se avisa', () => {
  const e = F.fiscalEstimacion(perfil({ gross_salary_primary: 50000, marital_status: 'single', church_tax_status: 'yes' }).fiscal);
  assert.strictEqual(e.kirchensteuer, 0.09); assert.ok(e.supuestos.some(s => /9 %/.test(s)));
});
test('estado civil sin confirmar: cálculo individual y aviso', () => {
  const e = F.fiscalEstimacion(perfil({ gross_salary_primary: 50000, gross_salary_partner: 30000 }).fiscal);
  assert.strictEqual(e.conjunta, false); assert.strictEqual(e.ingresoBruto, 50000); assert.ok(e.supuestos.some(s => /Estado civil/.test(s)));
});
test('no usa valores solo sugeridos: un sueldo «desconocido» no cuenta', () => {
  const rec = perfil({ gross_salary_primary: 50000 }); rec.fiscal.campos.gross_salary_primary.estado = 'desconocido';
  assert.strictEqual(F.fiscalEstimacion(rec.fiscal), null);
});

// Apertura del apartado: se prueba el HTML real de fiscal-ui.js cargado en un contexto aislado (sin DOM).
const stub = { addEventListener() {} };
const ctx = { console, window: stub, document: Object.assign({ visibilityState: 'visible' }, stub) };
vm.createContext(ctx);
['impuesto.js', 'fiscal.js', 'fiscal-ui.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f }));
const card = (rec) => vm.runInContext('fiscalCardHTML(REC)', Object.assign(ctx, { REC: rec }));
const conAnalisis = () => ({ id: 'c1', savedAt: '2026-10-01T09:00:00.000Z', data: { fields: { 'gross:salarioBruto_A': '4000', 'gross:numPagas_A': '13', 'pers:estadoCivil_A': 'Soltero/a' }, children: [] } });
console.log('\nApertura del apartado fiscal');
test('sin análisis ni datos: apartado plegado y oculto en modo sencillo', () => {
  const h = card({}); assert.ok(/inm-adv/.test(h)); assert.ok(!/ open/.test(h.split('>')[0]));
});
test('con análisis financiero con datos: abierto y visible en modo sencillo', () => {
  const h = card(conAnalisis()); const etiqueta = h.split('>')[0];
  assert.ok(!/inm-adv/.test(etiqueta)); assert.ok(/ open/.test(etiqueta));
});
test('con datos fiscales ya fijados (sin análisis): abierto con la estimación', () => {
  const rec = perfil({ gross_salary_primary: 50000, marital_status: 'single', church_tax_status: 'no' });
  const h = card(rec); assert.ok(/ open/.test(h.split('>')[0])); assert.ok(/Estimación fiscal aproximada/.test(h)); assert.ok(/6.894 €/.test(h));
});
test('la estimación no aparece sin sueldo bruto', () => { assert.ok(!/Estimación fiscal aproximada/.test(card(conAnalisis()))); });

// Informe imprimible: lleva la estimación fiscal solo si hay sueldo bruto en el perfil fiscal.
console.log('\nInforme del proyecto inmobiliario');
const ctxI = { console, localStorage: { getItem: () => null, setItem() {} }, window: stub, document: Object.assign({ visibilityState: 'visible', getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }, stub), APP_HOST: { wsRec: null }, ayudaIcono: () => '', AYUDA_CAMPO: {} };
vm.createContext(ctxI);
['util.js', 'calc.js', 'ayuda.js', 'impuesto.js', 'fiscal.js', 'inmueble.js', 'fiscal-ui.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctxI, { filename: f }));
test('el informe incluye la fiscalidad aproximada cuando hay sueldo bruto', () => {
  ctxI.REC = Object.assign(perfil({ gross_salary_primary: 50000, marital_status: 'single' }), { id: 'c', name: 'Ana', inmueble: { precio: 200000 } });
  const h = vm.runInContext('buildInmuebleInforme(REC)', ctxI);
  assert.ok(/Estimación fiscal aproximada/.test(h)); assert.ok(/6\.894 €/.test(h));
});
test('el informe no la incluye sin datos fiscales', () => {
  ctxI.REC = { id: 'd', name: 'Sin', inmueble: { precio: 200000 } };
  assert.ok(!/Estimación fiscal aproximada/.test(vm.runInContext('buildInmuebleInforme(REC)', ctxI)));
});

console.log(`\n${passed} pass, ${failed} fail`);
process.exit(failed ? 1 : 0);
