// Pruebas del motor de «Mi plan de dos cuentas» (dos-cuentas.js). `node tests/dos-cuentas.test.js`.
// Los casos T01–T04, T08, T10 y T14 son los del documento «Modelo de las dos cuentas» (6-12-2026); TODOS SUS IMPORTES SON FICTICIOS: validan comportamiento,
// no la idoneidad de ningún producto. Cada resultado esperado sale de una cuenta hecha a mano, no del propio motor.
const assert = require('assert');
const M = require('../dos-cuentas.js');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ok   ' + name); } catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); } }
const cent = (e) => Math.round(e * 100);
// Reparto de la sección 12 del documento: I 4.000 · F 1.900 · D 200 · K 10 · R 200 · Vn 700 · Vd 200 · E 250 · S 400 · X 100 · P 40
const FAMILIA = { ingreso: '4000', fijos: '1900', deuda: '200', comisiones: '10', otrasProvisiones: '200', consumoNecesario: '700', consumoDiscrecional: '200',
  emergencia: '250', ahorroExistente: '400', ahorroNuevo: '0', amortizacion: '100', colchon: '40' };
const con = (o) => Object.assign({}, FAMILIA, o);
const codigos = (r) => r.issues.map((i) => i.code);

console.log('\nLectura de importes');
test('importes escritos a mano: miles con punto o sin él, decimales con coma o punto; vacío y basura no son números', () => {
  assert.strictEqual(M.dcNum('1.500'), 1500); assert.strictEqual(M.dcNum('1500'), 1500); assert.strictEqual(M.dcNum('1.500,50'), 1500.5); assert.strictEqual(M.dcNum('1500,5'), 1500.5);
  assert.strictEqual(M.dcNum('1,234.56'), 1234.56); assert.strictEqual(M.dcNum('2.5'), 2.5); assert.strictEqual(M.dcNum('0.500'), 0.5); assert.strictEqual(M.dcNum(' 12 '), 12);
  ['', '  ', null, undefined, '12abc', '1,2,3', '1..5', '-5', 'abc', '€'].forEach((x) => assert.strictEqual(M.dcNum(x), null, JSON.stringify(x)));
  assert.strictEqual(M.dcCent('93,75'), 9375); assert.strictEqual(M.dcCent('0,1'), 10); assert.strictEqual(M.dcCent('19.99'), 1999);   // sin errores de coma flotante
});

console.log('\nReparto mensual (casos del documento)');
test('T01 · reparto completo de la sección 12: total asignado 4.000, C = 900, margen 790, saldo sin asignar 0, y las fechas siguen sin comprobar', () => {
  const r = M.dcCalcular(FAMILIA);
  assert.strictEqual(r.C, cent(900)); assert.strictEqual(r.margenVida, cent(790)); assert.strictEqual(r.asignado, cent(4000)); assert.strictEqual(r.sinAsignar, 0); assert.strictEqual(r.deficit, 0);
  assert.strictEqual(r.completo, true); assert.strictEqual(r.presupuestoCuadra, true); assert.strictEqual(r.timingVerified, false);
  assert.strictEqual(r.estado, 'incomplete'); assert(codigos(r).includes('MISSING_CASHFLOW_DATES_AND_BALANCES')); assert(r.issues.find((i) => i.code === 'MISSING_CASHFLOW_DATES_AND_BALANCES').bloquea);
  assert.strictEqual(r.margenVida, cent(250 + 400 + 100 + 40));   // paso 3 del documento: 790 = E + S + X + P
});
test('T02 · mismo reparto con I = 3.800: déficit de 200, no se oculta, no se toca ninguna partida y el estado es budget_deficit', () => {
  const r = M.dcCalcular(con({ ingreso: '3800' }));
  assert.strictEqual(r.sinAsignar, cent(-200)); assert.strictEqual(r.deficit, cent(200)); assert.strictEqual(r.estado, 'budget_deficit'); assert.strictEqual(r.presupuestoCuadra, false);
  assert.strictEqual(r.C, cent(900)); assert.strictEqual(r.valores.consumoNecesario, cent(700)); assert.strictEqual(r.valores.ahorroExistente, cent(400)); assert.strictEqual(r.valores.fijos, cent(1900));
  const d = r.issues.find((i) => i.code === 'BUDGET_DEFICIT'); assert(d && d.importe === cent(200) && d.bloquea);
});
test('un plan con dinero de sobra lo deja como «sin asignar» y no lo envía a ninguna inversión ni lo cuenta como ahorro hecho', () => {
  const r = M.dcCalcular(con({ ingreso: '4300' }));
  assert.strictEqual(r.sinAsignar, cent(300)); assert.strictEqual(r.S, cent(400)); assert.strictEqual(r.valores.emergencia, cent(250)); assert.strictEqual(r.deficit, 0); assert.strictEqual(r.presupuestoCuadra, true);
});
test('T08 · ahorro existente 400 y margen total para ahorrar 500: la capacidad para asignaciones nuevas es 100', () => {
  // I − F − D − K − R − C = 500 con estos datos (4.000 − 1.900 − 200 − 10 − 200 − 900 = 790 → se ajusta el ingreso a 3.710)
  const r = M.dcCalcular(con({ ingreso: '3710', emergencia: '0', amortizacion: '0', colchon: '0' }));
  assert.strictEqual(r.margenVida, cent(500)); assert.strictEqual(r.capacidadNueva, cent(100)); assert.strictEqual(r.nuevaDisponible, cent(100));
  assert.strictEqual(M.dcCalcular(con({ ingreso: '3710', ahorroNuevo: '100', emergencia: '0', amortizacion: '0', colchon: '0' })).sinAsignar, 0);
});
test('una capacidad negativa conserva su signo (el plan actual ya es insuficiente) aunque «nueva aportación disponible» sea 0', () => {
  const r = M.dcCalcular(con({ ingreso: '3500', emergencia: '0', amortizacion: '0', colchon: '0' }));   // margen 290 − existente 400 = −110
  assert.strictEqual(r.capacidadNueva, cent(-110)); assert.strictEqual(r.nuevaDisponible, 0);
});

console.log('\nDatos que faltan y estados');
test('un campo obligatorio vacío NO es cero: el plan queda incompleto y lo dice; un 0 escrito sí es un dato', () => {
  const sin = M.dcCalcular(con({ deuda: '' })); assert.strictEqual(sin.completo, false); assert.deepStrictEqual(sin.faltan, ['deuda']); assert.strictEqual(sin.estado, 'incomplete'); assert.strictEqual(sin.provisional, true);
  const cero = M.dcCalcular(con({ deuda: '0', ingreso: '3800' })); assert.strictEqual(cero.completo, true); assert.deepStrictEqual(cero.faltan, []);
  ['ingreso', 'fijos', 'deuda', 'consumoNecesario'].forEach((k) => assert.deepStrictEqual(M.dcCalcular(con({ [k]: '' })).faltan, [k], k));
  ['comisiones', 'otrasProvisiones', 'consumoDiscrecional', 'emergencia', 'ahorroExistente', 'ahorroNuevo', 'amortizacion', 'colchon'].forEach((k) => assert.strictEqual(M.dcCalcular(con({ [k]: '' })).completo, true, k + ' es opcional'));
  assert.deepStrictEqual(M.dcCalcular({}).faltan, ['ingreso', 'fijos', 'deuda', 'consumoNecesario']);
});
test('un importe no válido no se interpreta como otro número: queda marcado y el plan incompleto', () => {
  const r = M.dcCalcular(con({ fijos: '12abc' })); assert.deepStrictEqual(r.invalidos, ['fijos']); assert.strictEqual(r.completo, false); assert(codigos(r).includes('INVALID_AMOUNT'));
  const neg = M.dcCalcular(con({ colchon: '-5' })); assert.deepStrictEqual(neg.invalidos, ['colchon']);
});
test('T14 · ingreso de autónomo sin confirmar que ya es neto: estado incompleto y no se da por válida la facturación como I', () => {
  const r = M.dcCalcular(con({ autonomo: true, netoConfirmado: false })); assert.strictEqual(r.completo, false); assert.strictEqual(r.autonomoSinNeto, true);
  assert.strictEqual(r.estado, 'incomplete'); assert(codigos(r).includes('SELF_EMPLOYED_NET_UNCONFIRMED'));
  const ok = M.dcCalcular(con({ autonomo: true, netoConfirmado: true })); assert.strictEqual(ok.completo, true); assert(!codigos(ok).includes('SELF_EMPLOYED_NET_UNCONFIRMED'));
});
test('varios problemas a la vez: se conservan TODAS las incidencias y el estado principal no oculta el déficit ni lo que falta', () => {
  const r = M.dcCalcular(con({ ingreso: '3800', autonomo: true, netoConfirmado: false, facturas: [{ importe: '600', restantes: '0' }] }));
  ['SELF_EMPLOYED_NET_UNCONFIRMED', 'IMMEDIATE_NEED', 'MISSING_CASHFLOW_DATES_AND_BALANCES'].forEach((c) => assert(codigos(r).includes(c), c));
  const r2 = M.dcCalcular(con({ ingreso: '3800', facturas: [{ importe: '600', restantes: '0' }] }));
  ['BUDGET_DEFICIT', 'IMMEDIATE_NEED', 'MISSING_CASHFLOW_DATES_AND_BALANCES'].forEach((c) => assert(codigos(r2).includes(c), c));
  const r3 = M.dcCalcular(con({ deuda: '', ingreso: '3800' })); assert(!codigos(r3).includes('BUDGET_DEFICIT'), 'con datos obligatorios sin escribir no se afirma un déficit que puede ser un artefacto');
});

console.log('\nProvisiones de facturas futuras');
test('T03 · factura de 600 €, reserva 150 € y 3 aportaciones restantes: faltan 450 y la aportación es 150 € por fecha (no los 50 €/mes del promedio anual)', () => {
  const p = M.dcProvision(cent(600), cent(150), 3);
  assert.strictEqual(p.falta, cent(450)); assert.strictEqual(p.aportacion, cent(150)); assert.deepStrictEqual(p.aportaciones, [15000, 15000, 15000]); assert.strictEqual(p.inmediata, false);
  assert.notStrictEqual(p.aportacion, cent(600 / 12));
});
test('T04 · factura de 600 €, reserva 150 € y ninguna aportación antes de vencer: necesidad inmediata de 450 €, sin dividir entre cero', () => {
  const p = M.dcProvision(cent(600), cent(150), 0);
  assert.strictEqual(p.inmediata, true); assert.strictEqual(p.falta, cent(450)); assert.strictEqual(p.aportacion, 0); assert(Number.isFinite(p.aportacion));
  const r = M.dcCalcular(con({ facturas: [{ nombre: 'Seguro', importe: '600', reservado: '150', restantes: '0' }] }));
  assert.strictEqual(r.necesidadInmediata, cent(450)); assert.strictEqual(r.R, cent(200)); assert(codigos(r).includes('IMMEDIATE_NEED'));   // no entra en R: no se puede financiar con aportaciones
});
test('factura ya cubierta: aportación 0 y sin necesidad; reserva mayor que el importe no da aportaciones negativas', () => {
  [[600, 600, 3], [600, 900, 3], [0, 0, 0]].forEach(([i, r, n]) => { const p = M.dcProvision(cent(i), cent(r), n); assert.strictEqual(p.falta, 0); assert.strictEqual(p.aportacion, 0); assert.strictEqual(p.inmediata, false); });
});
test('las aportaciones de una provisión suman exactamente lo que falta (reparto al céntimo) y la aportación mostrada es la mayor', () => {
  [[1000, 0, 3], [100.01, 0.01, 7], [333.33, 33.33, 4], [1, 0, 3], [0.05, 0, 3]].forEach(([i, r, n]) => {
    const p = M.dcProvision(cent(i), cent(r), n); assert.strictEqual(p.aportaciones.reduce((a, b) => a + b, 0), p.falta, [i, r, n].join('/'));
    assert.strictEqual(p.aportacion, Math.max.apply(null, p.aportaciones)); assert.strictEqual(p.aportaciones.length, n);
  });
});
test('las facturas suman a R junto con «otras provisiones»; una fila vacía se ignora y una a medias deja el plan incompleto', () => {
  const r = M.dcCalcular(con({ otrasProvisiones: '100', facturas: [{ importe: '600', reservado: '150', restantes: '3' }, { importe: '240', reservado: '0', restantes: '12' }, { importe: '', reservado: '', restantes: '' }] }));
  assert.strictEqual(r.R, cent(100 + 150 + 20)); assert.strictEqual(r.facturas.length, 2); assert.strictEqual(r.completo, true);
  const medio = M.dcCalcular(con({ facturas: [{ importe: '600', reservado: '', restantes: '' }] })); assert.strictEqual(medio.completo, false); assert(medio.faltan.includes('facturas'));
  assert.strictEqual(M.dcCalcular(con({ facturas: [{ importe: '600', restantes: '2,5' }] })).completo, false);   // las aportaciones restantes son un número entero
});

console.log('\nTransferencias a la cuenta de consumo');
test('T10 · presupuesto de 900 € en cinco fechas del mismo período: cinco transferencias de 180 € que suman 900', () => {
  const t = M.dcRepartirEnFechas(cent(900), 5); assert.deepStrictEqual(t, [18000, 18000, 18000, 18000, 18000]); assert.strictEqual(t.reduce((a, b) => a + b, 0), cent(900));
  const r = M.dcCalcular(con({ transferencias: 5 })); assert.deepStrictEqual(r.calendario, t);
});
test('el reparto en fechas nunca pierde ni inventa céntimos y es determinista (el resto va a las primeras fechas)', () => {
  assert.deepStrictEqual(M.dcRepartirEnFechas(10000, 3), [3334, 3333, 3333]); assert.deepStrictEqual(M.dcRepartirEnFechas(1, 4), [1, 0, 0, 0]);
  for (let total = 0; total <= 2000; total += 37) for (let n = 1; n <= 7; n++) {
    const t = M.dcRepartirEnFechas(total, n); assert.strictEqual(t.length, n); assert.strictEqual(t.reduce((a, b) => a + b, 0), total, total + '/' + n);
    assert(Math.max.apply(null, t) - Math.min.apply(null, t) <= 1); assert.deepStrictEqual(t, M.dcRepartirEnFechas(total, n));
  }
  [[100, 0], [100, -1], [100, 1.5], [-1, 3], [100.5, 3]].forEach(([t, n]) => assert.strictEqual(M.dcRepartirEnFechas(t, n), null));
});
test('el número de fechas se limita a 1–5 y por defecto es 1: una transferencia única igual a C', () => {
  const uno = M.dcCalcular(FAMILIA); assert.deepStrictEqual(uno.calendario, [cent(900)]); assert.strictEqual(uno.transferencias, 1);
  assert.strictEqual(M.dcCalcular(con({ transferencias: 9 })).transferencias, 5); assert.strictEqual(M.dcCalcular(con({ transferencias: 0 })).transferencias, 1); assert.strictEqual(M.dcCalcular(con({ transferencias: 'x' })).transferencias, 1);
});

console.log('\nInvariantes');
test('las asignaciones más el saldo sin asignar concilian con el ingreso hasta el céntimo, en todas las combinaciones', () => {
  let n = 0;
  ['0', '1500', '2.345,67', '4000', '9999,99'].forEach((ing) => ['0', '800,01', '1.900'].forEach((fij) => ['0', '200,50'].forEach((ded) => ['0', '333,33'].forEach((prov) => ['0', '33,33', '700'].forEach((vn) => ['0', '19,99'].forEach((ah) => {
    const r = M.dcCalcular({ ingreso: ing, fijos: fij, deuda: ded, otrasProvisiones: prov, consumoNecesario: vn, consumoDiscrecional: '20,01', ahorroExistente: ah, ahorroNuevo: '0,03', emergencia: '10', amortizacion: '5,55', colchon: '1',
      facturas: [{ importe: '100,01', reservado: '0,01', restantes: '7' }] });
    assert.strictEqual(r.asignado + r.sinAsignar, r.valores.ingreso, [ing, fij, ded, prov, vn, ah].join('/'));
    assert.strictEqual(r.margenVida, r.valores.ingreso - r.valores.fijos - r.valores.deuda - r.valores.comisiones - r.R - r.C);
    assert.strictEqual(r.sinAsignar, r.margenVida - r.valores.emergencia - r.S - r.valores.amortizacion - r.valores.colchon);
    assert.strictEqual(r.calendario.reduce((a, b) => a + b, 0), r.C);
    assert(Number.isInteger(r.asignado) && Number.isInteger(r.sinAsignar), 'todo en céntimos enteros'); n++;
  }))))));
  assert.strictEqual(n, 5 * 3 * 2 * 2 * 3 * 2);
});
test('la misma entrada da exactamente el mismo resultado y el motor no modifica lo que recibe', () => {
  const e = con({ facturas: [{ nombre: 'Seguro', importe: '600', reservado: '150', restantes: '3' }] }), copia = JSON.stringify(e);
  assert.deepStrictEqual(M.dcCalcular(e), M.dcCalcular(e)); assert.strictEqual(JSON.stringify(e), copia);
});
test('el consumo no gastado no es ingreso: C sale solo de Vn + Vd y no depende del ahorro ni del saldo sin asignar', () => {
  const a = M.dcCalcular(FAMILIA), b = M.dcCalcular(con({ ahorroNuevo: '150', ingreso: '4500' })); assert.strictEqual(a.C, b.C); assert.strictEqual(a.C, a.valores.consumoNecesario + a.valores.consumoDiscrecional);
});

console.log('\nIngreso extraordinario (T09)');
// Cuentas hechas a mano. Ejemplo ficticio del documento (9.4): 1.000 € = 300 provisiones + 400 emergencia + 200 objetivo + 100 consumo.
const BONUS = { importe: '1000', provisiones: '300', emergencia: '400', deuda: '', objetivos: '200', consumo: '100' };
test('T09: un bonus único de 1.000 € se reparte una vez y suma exactamente 1.000; no sube el ingreso recurrente ni la transferencia mensual', () => {
  const x = M.dcExtraordinario(BONUS);
  assert.strictEqual(x.estado, 'balanced'); assert.strictEqual(x.importe, 100000); assert.strictEqual(x.asignado, 100000); assert.strictEqual(x.sinAsignar, 0); assert.strictEqual(x.cuadra, true);
  assert.deepStrictEqual(x.destinos, { provisiones: 30000, emergencia: 40000, deuda: 0, objetivos: 20000, consumo: 10000 });
  assert.strictEqual(x.sumaAlIngresoRecurrente, false); assert.strictEqual(x.cambiaTransferenciaMensual, false);
  assert.strictEqual(x.aCuentaB, 10000); assert.strictEqual(x.aCuentaA, 90000);
  // el reparto mensual es el mismo con o sin bonus: dcCalcular no sabe nada de él
  const sin = JSON.stringify(M.dcCalcular(FAMILIA)), con2 = JSON.stringify(M.dcCalcular(Object.assign({}, FAMILIA, { extra: BONUS, extraordinario: BONUS })));
  assert.strictEqual(con2, sin); assert.strictEqual(M.dcCalcular(FAMILIA).C, cent(900));
});
test('si falta dinero por asignar se dice cuánto, con signo positivo, y el reparto NO cuadra', () => {
  const x = M.dcExtraordinario(Object.assign({}, BONUS, { consumo: '0' }));
  assert.strictEqual(x.estado, 'unallocated'); assert.strictEqual(x.sinAsignar, 10000); assert.strictEqual(x.cuadra, false);
});
test('si se asigna de más, el exceso se ve con signo negativo y no se recorta ninguna partida', () => {
  const x = M.dcExtraordinario(Object.assign({}, BONUS, { consumo: '250' }));
  assert.strictEqual(x.estado, 'over_allocated'); assert.strictEqual(x.sinAsignar, -15000); assert.strictEqual(x.destinos.consumo, 25000); assert.strictEqual(x.cuadra, false);
});
test('vacío no es cero: sin importe pero con destinos escritos queda incompleto; sin nada escrito no hay reparto', () => {
  const a = M.dcExtraordinario({ importe: '', provisiones: '300' }); assert.strictEqual(a.estado, 'incomplete'); assert.deepStrictEqual(a.faltan, ['importe']); assert.strictEqual(a.cuadra, false);
  const b = M.dcExtraordinario({}); assert.strictEqual(b.estado, 'empty'); assert.deepStrictEqual(b.faltan, []); assert.strictEqual(b.cuadra, false);
  const c = M.dcExtraordinario({ importe: '   ', consumo: ' ' }); assert.strictEqual(c.estado, 'empty');
  const d = M.dcExtraordinario({ importe: '0' }); assert.strictEqual(d.estado, 'balanced');   // un 0 escrito es un dato: nada que repartir y nada pendiente
});
test('importes no válidos se señalan y no se reinterpretan (ni importe ni destinos)', () => {
  const a = M.dcExtraordinario(Object.assign({}, BONUS, { importe: '1.0k' })); assert.strictEqual(a.estado, 'incomplete'); assert.deepStrictEqual(a.invalidos, ['importe']);
  const b = M.dcExtraordinario(Object.assign({}, BONUS, { emergencia: '-400' })); assert.strictEqual(b.estado, 'incomplete'); assert.deepStrictEqual(b.invalidos, ['emergencia']); assert.strictEqual(b.cuadra, false);
});
test('céntimos exactos: 1.000,01 € en tres partes decimales suma exactamente, sin errores de coma flotante', () => {
  const x = M.dcExtraordinario({ importe: '1000,01', provisiones: '333,34', emergencia: '333,33', objetivos: '333,34' });
  assert.strictEqual(x.importe, 100001); assert.strictEqual(x.asignado, 100001); assert.strictEqual(x.sinAsignar, 0); assert.strictEqual(x.estado, 'balanced');
  const y = M.dcExtraordinario({ importe: '0,3', provisiones: '0,1', emergencia: '0,2' }); assert.strictEqual(y.sinAsignar, 0); assert.strictEqual(y.cuadra, true);   // 0,1 + 0,2 no da 0,30000000000000004
});
test('invariante: asignado + sin asignar = importe, y cuadra solo si sin asignar es 0, en una rejilla de casos', () => {
  let n = 0;
  [0, 1, 99.99, 1000, 2500.5].forEach((imp) => [0, 1, 100, 333.33].forEach((a) => [0, 50, 250].forEach((b) => [0, 7.77].forEach((c) => {
    const x = M.dcExtraordinario({ importe: String(imp), provisiones: String(a), emergencia: String(b), objetivos: String(c) });
    assert.strictEqual(x.asignado + x.sinAsignar, x.importe); assert.strictEqual(x.cuadra, x.sinAsignar === 0); assert.strictEqual(x.aCuentaA + x.aCuentaB, x.asignado); n++;
  }))));
  assert.strictEqual(n, 5 * 4 * 3 * 2);
});
test('cada destino tiene su cuenta (solo el consumo va a B), la entrada no se modifica y el resultado es determinista', () => {
  const e = Object.assign({}, BONUS), copia = JSON.stringify(e); const x = M.dcExtraordinario(e);
  assert.deepStrictEqual(M.DC_EXTRA_DESTINOS, ['provisiones', 'emergencia', 'deuda', 'objetivos', 'consumo']);
  assert.deepStrictEqual(x.cuentas, { provisiones: 'A', emergencia: 'A', deuda: 'A', objetivos: 'A', consumo: 'B' });
  assert.strictEqual(JSON.stringify(e), copia); assert.deepStrictEqual(M.dcExtraordinario(e), M.dcExtraordinario(e));
});

console.log('\nLiquidez por fechas (T05, T11, T12, T13)');
// Todas las cuentas están hechas a mano (importes ficticios). SIN_C: consumo 0 → no hay transferencia a B y no hace falta su día.
const SIN_C = M.dcCalcular(con({ consumoNecesario: '0', consumoDiscrecional: '0' })), CALC = M.dcCalcular(FAMILIA);
const mov = (dia, tipo, importe, extra) => Object.assign({ dia: String(dia), concepto: '', tipo, importe: String(importe), cuenta: 'A' }, extra || {});
const liq = (e, c) => M.dcLiquidez(e, c || SIN_C);
test('T05: saldo A 100, alquiler 800 el día 1 y sueldo 2.500 el día 5 → faltan 700 antes del cobro, aunque el mes salga positivo', () => {
  const r = liq({ saldoA: '100', movimientos: [mov(1, 'sale', 800), mov(5, 'entra', 2500)] });
  assert.strictEqual(r.estado, 'deficit'); assert.strictEqual(r.eventos[0].saldoA, -70000); assert.strictEqual(r.eventos[1].saldoA, 180000);
  assert.strictEqual(r.minLibreA, -70000); assert.strictEqual(r.diaMinLibreA, 1); assert.strictEqual(r.deficitA, 70000); assert.strictEqual(r.refuerzoInicial, 70000);
  assert.strictEqual(r.consolidadoFinal, 180000);
});
test('el mismo día cuentan primero los pagos y luego los cobros (criterio prudente): alquiler y sueldo el día 5 siguen dando 700 de déficit', () => {
  const r = liq({ saldoA: '100', movimientos: [mov(5, 'entra', 2500), mov(5, 'sale', 800)] });   // escritos en el orden contrario a propósito
  assert.strictEqual(r.deficitA, 70000); assert.strictEqual(r.eventos[0].tipo, 'sale'); assert.strictEqual(r.eventos[1].tipo, 'entra'); assert.strictEqual(r.reglaMismoDia, 'pagos, transferencias a B, cobros');
});
test('T12: saldo A 2.000 con provisión protegida 1.500 y suelo 300 → Libre_A = 200 y sin déficit', () => {
  const r = liq({ saldoA: '2000', reservas: '1500', suelo: '300' });
  assert.strictEqual(r.inicial.libreA, 20000); assert.strictEqual(r.minLibreA, 20000); assert.strictEqual(r.deficitA, 0); assert.strictEqual(r.estado, 'ok');
});
test('T13: si esa provisión de 1.500 ya está físicamente en otra cuenta, no se resta otra vez del saldo de A', () => {
  const r = liq({ saldoA: '2000', reservas: '1500', suelo: '300', reservasEnOtraCuenta: true });
  assert.strictEqual(r.inicial.libreA, 170000); assert.strictEqual(r.minLibreA, 170000);
});
test('pagar una factura provisionada baja saldo y reserva a la vez: no se descuenta dos veces (con la marca, Libre sigue en 200; sin ella, sale un déficit falso de 400)', () => {
  const base = { saldoA: '2000', reservas: '1500', suelo: '300' };
  const con2 = liq(Object.assign({ movimientos: [mov(10, 'sale', 600, { deReserva: true })] }, base));
  assert.strictEqual(con2.eventos[0].saldoA, 140000); assert.strictEqual(con2.eventos[0].reservas, 90000); assert.strictEqual(con2.eventos[0].usoReserva, 60000); assert.strictEqual(con2.minLibreA, 20000); assert.strictEqual(con2.deficitA, 0);
  const sin = liq(Object.assign({ movimientos: [mov(10, 'sale', 600)] }, base)); assert.strictEqual(sin.minLibreA, -40000); assert.strictEqual(sin.deficitA, 40000);
  const mas = liq(Object.assign({ movimientos: [mov(10, 'sale', 2000, { deReserva: true })] }, base)); assert.strictEqual(mas.eventos[0].usoReserva, 150000); assert.strictEqual(mas.eventos[0].reservas, 0); assert.strictEqual(mas.deficitA, 30000);   // la reserva no baja de 0
});
test('si las reservas protegidas superan lo que hay en A desde el día 1, el déficit sale ya en el saldo inicial', () => {
  const r = liq({ saldoA: '100', reservas: '1500' }); assert.strictEqual(r.minLibreA, -140000); assert.strictEqual(r.diaMinLibreA, 1); assert.strictEqual(r.deficitA, 140000);
});
test('T11: B con 200, transferencia de 900 el día 5 y gasto de 800 el día 10 → B termina en 300 y la transferencia no es ingreso del hogar', () => {
  const r = liq({ saldoA: '5000', saldoB: '200', diasTransferencia: ['5'], movimientos: [mov(10, 'sale', 800, { cuenta: 'B' })] }, CALC);
  assert.strictEqual(r.eventos[0].transferencia, true); assert.strictEqual(r.eventos[0].saldoA, 410000); assert.strictEqual(r.eventos[0].saldoB, 110000); assert.strictEqual(r.eventos[1].saldoB, 30000);
  assert.strictEqual(r.deficitB, 0); assert.strictEqual(r.variacionHogar, -80000); assert.strictEqual(r.consolidadoFinal, 440000);   // 5.000 + 200 − 800
  assert.strictEqual(r.consolidadoFinal, cent(5000) + cent(200) + r.variacionHogar);
});
test('si el gasto de B llega antes (o el mismo día) que la transferencia, B se queda en negativo y se avisa con su importe y su día', () => {
  const antes = liq({ saldoA: '5000', saldoB: '200', diasTransferencia: ['5'], movimientos: [mov(3, 'sale', 800, { cuenta: 'B' })] }, CALC);
  assert.strictEqual(antes.deficitB, 60000); assert.strictEqual(antes.diaMinSaldoB, 3); assert.strictEqual(antes.estado, 'deficit');
  const mismo = liq({ saldoA: '5000', saldoB: '200', diasTransferencia: ['5'], movimientos: [mov(5, 'sale', 800, { cuenta: 'B' })] }, CALC);
  assert.strictEqual(mismo.deficitB, 60000);   // primero el pago, luego la transferencia
});
test('transferencias a B: 900 en cinco fechas son cinco de 180, suman C y se cancelan al consolidar el hogar', () => {
  const c5 = M.dcCalcular(con({ transferencias: '5' })), r = liq({ saldoA: '3000', diasTransferencia: ['1', '8', '15', '22', '29'] }, c5);
  const t = r.eventos.filter((e) => e.transferencia); assert.strictEqual(t.length, 5); t.forEach((e) => assert.strictEqual(e.importe, 18000));
  assert.strictEqual(t.reduce((a, e) => a + e.importe, 0), c5.C); assert.strictEqual(r.eventos[4].saldoB, 90000); assert.strictEqual(r.eventos[4].saldoA, 210000);
  assert.strictEqual(r.consolidadoFinal, 300000); assert.strictEqual(r.variacionHogar, 0);
});
test('vacío no es cero: sin saldo de A, sin el día de una transferencia o con gasto en B sin saldo de B no hay comprobación', () => {
  assert.strictEqual(liq({ saldoB: '200' }).estado, 'incomplete'); assert.deepStrictEqual(liq({ saldoB: '200' }).faltan, ['saldoA']);
  assert.deepStrictEqual(liq({ saldoA: '100' }, CALC).faltan, ['diasTransferencia']); assert.strictEqual(liq({ saldoA: '100' }).estado, 'ok');   // con C=0 no hace falta el día
  assert.deepStrictEqual(liq({ saldoA: '100', movimientos: [mov(2, 'sale', 50, { cuenta: 'B' })] }).faltan, ['saldoB']);
  assert.strictEqual(liq({}).estado, 'empty'); assert.strictEqual(liq({ saldoA: '  ', movimientos: [mov('', 'sale', ''), {}] }).estado, 'empty');
});
test('días e importes no válidos se señalan y no se reinterpretan: día 0, 32, 1,5 o texto; saldo negativo; fila a medias', () => {
  ['0', '32', '1,5', 'abc', '-3'].forEach((d) => { const r = liq({ saldoA: '100', movimientos: [mov(d, 'sale', 10)] }); assert.deepStrictEqual(r.invalidos, ['movimientos'], d); assert.strictEqual(r.estado, 'incomplete'); assert.strictEqual(r.eventos.length, 0); });
  assert.deepStrictEqual(liq({ saldoA: '-5' }).invalidos, ['saldoA']);   // un descubierto no cuenta como saldo propio
  assert.deepStrictEqual(liq({ saldoA: '100', movimientos: [mov(4, 'sale', '12x')] }).invalidos, ['movimientos']);
  assert.deepStrictEqual(liq({ saldoA: '100', movimientos: [mov(4, 'sale', '')] }).faltan, ['movimientos']); assert.deepStrictEqual(liq({ saldoA: '100', movimientos: [mov('', 'sale', 50)] }).faltan, ['movimientos']);
  assert.deepStrictEqual(liq({ saldoA: '100', diasTransferencia: ['40'] }, CALC).invalidos, ['diasTransferencia']);
});
test('sin reparto mensual completo no se simula nada: falta «calculo»', () => {
  const c = M.dcCalcular(con({ ingreso: '' })), r = liq({ saldoA: '100', movimientos: [mov(1, 'sale', 10)] }, c);
  assert.strictEqual(r.estado, 'incomplete'); assert.deepStrictEqual(r.faltan, ['calculo']); assert.strictEqual(r.eventos.length, 0); assert.strictEqual(M.dcLiquidez({ saldoA: '100' }, null).estado, 'incomplete');
});
test('invariantes en una rejilla: el hogar consolidado = saldos iniciales + cobros − pagos (las transferencias se cancelan), Libre mínimo ≤ Libre inicial y déficit = max(0, −mínimo)', () => {
  let n = 0;
  ['0', '500', '2500'].forEach((sa) => ['0', '1000'].forEach((rs) => ['0', '300'].forEach((su) => [false, true].forEach((ot) => ['0', '150'].forEach((sb) => {
    const r = liq({ saldoA: sa, saldoB: sb, reservas: rs, suelo: su, reservasEnOtraCuenta: ot, diasTransferencia: ['6'], movimientos: [mov(1, 'sale', 1900), mov(5, 'entra', 4000), mov(9, 'sale', 80, { cuenta: 'B' }), mov(9, 'sale', 100, { deReserva: true }), mov(20, 'entra', 20, { cuenta: 'B' })] }, CALC);
    assert.strictEqual(r.consolidadoFinal, cent(sa) + cent(sb) + r.variacionHogar); assert.ok(r.minLibreA <= r.inicial.libreA); assert.strictEqual(r.deficitA, Math.max(0, -r.minLibreA)); assert.strictEqual(r.deficitB, Math.max(0, -r.minSaldoB));
    assert.strictEqual(r.eventos.length, 6); assert.strictEqual(r.estado, (r.deficitA > 0 || r.deficitB > 0) ? 'deficit' : 'ok'); n++;
  })))));
  assert.strictEqual(n, 3 * 2 * 2 * 2 * 2);
});
test('la entrada no se modifica y el resultado es determinista', () => {
  const e = { saldoA: '100', movimientos: [mov(5, 'entra', 2500), mov(1, 'sale', 800)], diasTransferencia: [] }, copia = JSON.stringify(e);
  assert.deepStrictEqual(liq(e), liq(e)); assert.strictEqual(JSON.stringify(e), copia);
});

console.log('\nEstado final (reparto mensual + fechas)');
// Mes completo coherente con FAMILIA: cobro 4.000 el día 5; fijos 1.900 (día 1), deuda 200 (día 3), comisiones 10 (día 28); transferencia a B de 900 el día 6.
const FECHAS = { saldoA: '2500', diasTransferencia: ['6'], movimientos: [mov(1, 'sale', 1900), mov(3, 'sale', 200), mov(5, 'entra', 4000), mov(28, 'sale', 10)] };
test('mes completo y sin déficit: A nunca baja de 400 (día 3), B recibe 900 y el estado es borrador viable con las fechas comprobadas', () => {
  const l = liq(FECHAS, CALC), f = M.dcEstadoFinal(CALC, l);
  assert.deepStrictEqual(l.eventos.map((e) => e.saldoA), [60000, 40000, 440000, 350000, 349000]); assert.strictEqual(l.minLibreA, 40000); assert.strictEqual(l.diaMinLibreA, 3); assert.strictEqual(l.deficitA, 0);
  assert.strictEqual(l.consolidadoFinal, 439000); assert.strictEqual(l.cobertura.completa, true); assert.strictEqual(l.verificado, true);
  assert.strictEqual(f.estado, 'draft_feasible'); assert.strictEqual(f.timingVerified, true); assert.ok(!codigos(f).includes('MISSING_CASHFLOW_DATES_AND_BALANCES'));
  assert.strictEqual(CALC.timingVerified, false);   // dcCalcular por sí solo nunca da por comprobadas las fechas
});
test('sin fechas escritas el estado sigue como antes: incompleto con MISSING_CASHFLOW_DATES_AND_BALANCES', () => {
  const f = M.dcEstadoFinal(CALC, liq({}, CALC)); assert.strictEqual(f.estado, 'incomplete'); assert.strictEqual(f.timingVerified, false); assert.ok(codigos(f).includes('MISSING_CASHFLOW_DATES_AND_BALANCES'));
});
test('timing_deficit: el reparto cuadra pero faltan 2.000 el día 3, antes del cobro del día 5; es un déficit firme y se conservan todas las incidencias', () => {
  const l = liq({ saldoA: '100', diasTransferencia: ['6'], movimientos: [mov(1, 'sale', 1900), mov(3, 'sale', 200), mov(5, 'entra', 4000), mov(28, 'sale', 10)] }, CALC), f = M.dcEstadoFinal(CALC, l);
  assert.strictEqual(f.estado, 'timing_deficit'); const t = f.issues.find((i) => i.code === 'TIMING_DEFICIT'); assert.strictEqual(t.cuenta, 'A'); assert.strictEqual(t.importe, 200000); assert.strictEqual(t.dia, 3); assert.strictEqual(t.firme, true);   // 100 − 1.900 − 200 = −2.000
  assert.strictEqual(f.timingVerified, true);   // las fechas están completas: el déficit es real, no un dato que falta
});
test('budget_deficit manda sobre timing_deficit pero no oculta el déficit por fechas', () => {
  const c = M.dcCalcular(con({ ingreso: '3800' })), l = liq({ saldoA: '100', diasTransferencia: ['6'], movimientos: [mov(1, 'sale', 1900), mov(5, 'entra', 3800)] }, c), f = M.dcEstadoFinal(c, l);
  assert.strictEqual(f.estado, 'budget_deficit'); assert.ok(codigos(f).includes('BUDGET_DEFICIT')); assert.ok(codigos(f).includes('TIMING_DEFICIT'));
});
test('cobertura incompleta: si el cobro escrito no es el ingreso de referencia o faltan pagos fijos, no es «viable» y se dice por qué', () => {
  const sinCobro = liq({ saldoA: '2500', diasTransferencia: ['6'], movimientos: [mov(1, 'sale', 1900), mov(3, 'sale', 200), mov(28, 'sale', 10)] }, CALC);   // solo salidas
  assert.strictEqual(sinCobro.cobertura.ingresoConFecha, 0); assert.strictEqual(sinCobro.verificado, false);
  assert.strictEqual(sinCobro.deficitA, 51000); assert.strictEqual(sinCobro.deficitFirme, false);   // 2.500 − 1.900 − 200 − 900 − 10 = −510; sin cobro escrito ese «déficit» puede ser falso: no se da por firme
  let f = M.dcEstadoFinal(CALC, sinCobro); assert.strictEqual(f.estado, 'incomplete'); assert.strictEqual(f.issues.find((i) => i.code === 'TIMING_DEFICIT').firme, false); assert.strictEqual(f.timingVerified, false); assert.ok(codigos(f).includes('CASHFLOW_COVERAGE_INCOMPLETE')); assert.ok(codigos(f).includes('MISSING_CASHFLOW_DATES_AND_BALANCES'));
  const pocoPago = liq({ saldoA: '2500', diasTransferencia: ['6'], movimientos: [mov(5, 'entra', 4000), mov(1, 'sale', 1900)] }, CALC);   // faltan deuda y comisiones
  assert.strictEqual(pocoPago.cobertura.pagosFijosConFecha, 190000); assert.strictEqual(pocoPago.cobertura.pagosFijosPlan, 211000); assert.strictEqual(M.dcEstadoFinal(CALC, pocoPago).estado, 'incomplete');
  const otroCobro = liq({ saldoA: '2500', diasTransferencia: ['6'], movimientos: FECHAS.movimientos.concat([mov(15, 'entra', 100)]) }, CALC); assert.strictEqual(otroCobro.verificado, false);   // 4.100 ≠ 4.000
});
test('un pago de una provisión ya reservada no cuenta como gasto fijo ni tapa la cobertura de fijos', () => {
  const l = liq({ saldoA: '2500', reservas: '600', diasTransferencia: ['6'], movimientos: [mov(5, 'entra', 4000), mov(1, 'sale', 1900), mov(3, 'sale', 200), mov(10, 'sale', 600, { deReserva: true })] }, CALC);
  assert.strictEqual(l.cobertura.pagosFijosConFecha, 210000); assert.strictEqual(l.verificado, false);   // 1.900 + 200; si el pago de 600 contara como fijo serían 2.700 y se daría por completo; falta la comisión de 10 €
});
test('datos de fechas incompletos: el estado final es incompleto y la incidencia lleva los campos que faltan', () => {
  const f = M.dcEstadoFinal(CALC, liq({ saldoA: '100' }, CALC)); assert.strictEqual(f.estado, 'incomplete'); const i = f.issues.find((x) => x.code === 'CASHFLOW_DATA_INCOMPLETE'); assert.deepStrictEqual(i.faltan, ['diasTransferencia']);
});
test('saldo inicial de B: sin escribirlo el motor lo marca como no conocido; un 0 escrito sí es un dato', () => {
  assert.strictEqual(liq({ saldoA: '100' }).saldoBConocido, false);
  assert.strictEqual(liq({ saldoA: '100', saldoB: '0' }).saldoBConocido, true);
  assert.strictEqual(liq({ saldoA: '100', saldoB: '200' }).saldoBConocido, true);
});

console.log('\n' + passed + ' correctas, ' + failed + ' fallidas'); process.exit(failed ? 1 : 0);
