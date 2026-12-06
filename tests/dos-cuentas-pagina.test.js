// Pruebas de la PÁGINA «Mi plan de dos cuentas» (dos-cuentas.html): traducciones completas, cableado al motor y textos que no engañan. `node tests/dos-cuentas-pagina.test.js`.
// La página no calcula nada: lee dcCalcular() de dos-cuentas.js (probado aparte). Aquí se ejecuta su script en un DOM mínimo simulado y se lee el HTML que pinta.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ok   ' + name); } catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); } }
const RAIZ = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(RAIZ, 'dos-cuentas.html'), 'utf8');
const motor = fs.readFileSync(path.join(RAIZ, 'dos-cuentas.js'), 'utf8');
const inline = html.split('<script>')[1].split('</script>')[0];

// Diccionario de la página (entre /*T-INI*/ y /*T-FIN*/).
const T = vm.runInNewContext('(function(){' + inline.split('/*T-INI*/')[1].split('/*T-FIN*/')[0] + ' return T;})()');

// DOM mínimo: lo justo para que el script pinte y reciba eventos.
function pagina(lang) {
  const els = {}, listeners = {};
  const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', hidden: false, addEventListener(t, f) { (listeners[id + ':' + t] = listeners[id + ':' + t] || []).push(f); }, setAttribute() {}, classList: { toggle() {} } });
  const doc = { title: '', documentElement: { setAttribute() {} }, getElementById: el, querySelector: () => null, querySelectorAll: () => [],
    addEventListener(t, f) { (listeners['doc:' + t] = listeners['doc:' + t] || []).push(f); } };
  const ctx = { document: doc, localStorage: { getItem: () => lang || null, setItem() {} }, Intl, module: undefined };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(motor, ctx); vm.runInContext(inline, ctx);
  const nodo = (attrs) => Object.assign({ type: 'text', getAttribute: (k) => (k in attrs ? String(attrs[k]) : null) }, attrs.__extra || {});
  return {
    applyLang: (l) => ctx.applyLang(l),
    res: () => el('res').innerHTML, form: () => el('form').innerHTML, extra: () => el('extra-res').innerHTML,
    ext(k, v) { const t = nodo({ 'data-e': k }); t.value = v; (listeners['form:input'] || []).forEach((f) => f({ target: t })); },
    campo(k, v) { const t = nodo({ 'data-f': k }); t.value = v; (listeners['form:input'] || []).forEach((f) => f({ target: t })); },
    check(k, v) { const t = nodo({ 'data-f': k }); t.type = 'checkbox'; t.checked = v; (listeners['form:change'] || []).forEach((f) => f({ target: t })); },
    factura(i, k, v) { const t = nodo({ 'data-fi': i, 'data-fk': k }); t.value = v; (listeners['form:input'] || []).forEach((f) => f({ target: t })); },
    idioma(l) { const n = nodo({ 'data-lang': l }); (listeners['doc:click'] || []).forEach((f) => f({ target: { id: '', closest: (s) => (s === '[data-lang]' ? n : null) } })); }
  };
}
const FAMILIA = { ingreso: '4000', fijos: '1900', deuda: '200', comisiones: '10', otrasProvisiones: '200', consumoNecesario: '700', consumoDiscrecional: '200',
  emergencia: '250', ahorroExistente: '400', ahorroNuevo: '0', amortizacion: '100', colchon: '40' };
const BONUS = [['importe', '1000'], ['provisiones', '300'], ['emergencia', '400'], ['objetivos', '200'], ['consumo', '100']];   // ejemplo ficticio del documento (9.4)
function conDatos(p, o) { const d = Object.assign({}, FAMILIA, o || {}); Object.keys(d).forEach((k) => p.campo(k, d[k])); return p; }
const plano = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

console.log('\nTraducciones');
test('ES, DE y EN tienen exactamente las mismas claves, ninguna vacía y los mismos huecos {0},{1}', () => {
  const ks = (l) => Object.keys(T[l]).sort();
  assert.deepStrictEqual(ks('de'), ks('es')); assert.deepStrictEqual(ks('en'), ks('es'));
  Object.keys(T.es).forEach((k) => ['es', 'de', 'en'].forEach((l) => {
    assert.ok(String(T[l][k]).trim() !== '', l + '.' + k + ' vacía');
    const h = (s) => (String(s).match(/\{\d\}/g) || []).sort().join();
    assert.strictEqual(h(T[l][k]), h(T.es[k]), 'huecos distintos en ' + l + '.' + k);
  }));
});
test('toda clave que el código pide con t(...) existe en el diccionario (también las de campos y tarjetas)', () => {
  const usadas = new Set(); let m; const re = /\bt\('([A-Za-z0-9]+)'/g; while ((m = re.exec(inline))) usadas.add(m[1]);
  ['ingreso', 'fijos', 'deuda', 'comisiones', 'otrasProvisiones', 'consumoNecesario', 'consumoDiscrecional', 'emergencia', 'ahorroExistente', 'ahorroNuevo', 'amortizacion', 'colchon']
    .forEach((k) => { usadas.add(k); usadas.add(k + 'H'); });
  ['s1', 's2', 's3', 's4', 's5', 's6', 'transferencias', 'transferenciasH'].forEach((k) => usadas.add(k));
  ['importe', 'provisiones', 'emergencia', 'deuda', 'objetivos', 'consumo'].forEach((k) => { const e = 'e' + k.charAt(0).toUpperCase() + k.slice(1); usadas.add(e); usadas.add(e + 'H'); });   // campos del ingreso extraordinario
  const faltan = [...usadas].filter((k) => !(k in T.es)); assert.deepStrictEqual(faltan, []);
});
test('en cada idioma la página pinta sin claves a la vista, sin undefined ni NaN', () => {
  ['es', 'de', 'en'].forEach((l) => { const p = conDatos(pagina(l)); BONUS.forEach(([k, v]) => p.ext(k, v)); const txt = plano(p.res() + p.form() + p.extra());
    assert.ok(!/undefined|NaN|\[object/.test(txt), l); assert.ok(!/\b(?:bOk|mSobra|cInmNota|tCom|hConcepto|eBOk|eMOk|eNota|eNotaC|eHDestino)\b/.test(txt), l + ': clave sin traducir'); });
});

console.log('\nCableado al motor');
test('la página incluye el motor con versión y no repite sus fórmulas', () => {
  assert.ok(/<script src="\.\/dos-cuentas\.js\?v=[0-9a-f]{8}"><\/script>/.test(html));
  assert.ok(/dcCalcular\(V\)/.test(inline)); assert.ok(!/\b(?:var|let|const)\s+(?:margenVida|sinAsignar|asignado|capacidadNueva)\b|\.(?:margenVida|sinAsignar|asignado|capacidadNueva)\s*=(?!=)/.test(inline), 'la página no debe calcular el reparto');
});
test('caso del documento (T01): 900 € a la cuenta B y saldo sin asignar 0 €', () => {
  const t = plano(conDatos(pagina('es')).res());
  assert.ok(/900 € al mes/.test(t)); assert.ok(/Sin déficit/.test(t)); assert.ok(/Saldo sin asignar 0 €/.test(t)); assert.ok(/todo el ingreso tiene destino/.test(t));
});
test('déficit (T02): se ve con su importe, sin saldo sin asignar y sin textos de «cuadra»', () => {
  const t = plano(conDatos(pagina('es'), { ingreso: '3800' }).res());
  assert.ok(/Déficit/.test(t)); assert.ok(/supera tus ingresos de referencia en 200 €/.test(t)); assert.ok(/Déficit \(sobreasignación\) 200 €/.test(t)); assert.ok(!/todo el ingreso tiene destino/.test(t));
});
test('si sobra dinero no dice que todo el ingreso tiene destino: dice cuánto queda', () => {
  const t = plano(conDatos(pagina('es'), { ingreso: '4050' }).res());
  assert.ok(/Quedan 50 € al mes sin asignar/.test(t)); assert.ok(!/todo el ingreso tiene destino/.test(t));
});
test('sin datos no hay resultado inventado: «—», ningún 0 € como transferencia ni saldo', () => {
  const t = plano(pagina('es').res());
  assert.ok(/Datos incompletos/.test(t)); assert.ok(/— al mes/.test(t)); assert.ok(!/0 € al mes/.test(t)); assert.ok(!/Saldo sin asignar 0 €/.test(t)); assert.ok(/Saldo sin asignar —/.test(t));
  assert.ok(!/Capacidad para asignaciones nuevas/.test(t), 'no se calcula capacidad con datos que faltan');
});
test('un campo obligatorio que se borra vuelve a «—» (vacío no es cero)', () => {
  const p = conDatos(pagina('es')); p.campo('consumoNecesario', ''); const t = plano(p.res());
  assert.ok(/— al mes/.test(t)); assert.ok(/Datos incompletos/.test(t)); assert.ok(/Faltan datos: Consumo necesario/.test(t));
});
test('importe no válido: se avisa y no se reinterpreta', () => {
  const p = conDatos(pagina('es')); p.campo('fijos', '19abc'); const t = plano(p.res());
  assert.ok(/Importe no válido: Gastos fijos/.test(t)); assert.ok(/Datos incompletos/.test(t));
});
test('autónomo sin confirmar el neto: resultado no cerrado; confirmado, se cierra', () => {
  const p = conDatos(pagina('es')); p.check('autonomo', true); assert.ok(/ya es neto/.test(plano(p.res())) && /Datos incompletos/.test(plano(p.res())));
  p.check('netoConfirmado', true); assert.ok(/Sin déficit/.test(plano(p.res())));
});
test('factura anual (T03/T04): 150 €/mes con 3 aportaciones; sin aportaciones, necesidad inmediata de 450 € y aviso de que la capacidad no la descuenta', () => {
  const p = conDatos(pagina('es'), { otrasProvisiones: '0' });
  p.factura(0, 'nombre', 'Seguro anual'); p.factura(0, 'importe', '600'); p.factura(0, 'reservado', '150'); p.factura(0, 'restantes', '3');
  let t = plano(p.res()); assert.ok(/Provisiones de facturas futuras A 150 €/.test(t)); assert.ok(/Saldo sin asignar 50 €/.test(t));
  p.factura(0, 'restantes', '0'); t = plano(p.res());
  assert.ok(/Necesidad inmediata: faltan 450 €/.test(t)); assert.ok(/la capacidad de arriba no la descuenta/.test(t)); assert.ok(/Necesidad inmediata, fechas por comprobar/.test(t));
});
test('varias transferencias (T10): 900 € en 5 fechas son 5 × 180 €, y se dice que otros meses pueden tener otro número', () => {
  const p = conDatos(pagina('es')); p.campo('transferencias', '5'); const t = plano(p.res());
  assert.strictEqual((t.match(/Transferencia \d 180 €/g) || []).length, 5); assert.ok(/otros meses puede haber otro número de fechas/.test(t));
});
test('cambiar de idioma conserva los datos y cambia los textos', () => {
  const p = conDatos(pagina('es')); p.idioma('de'); const t = plano(p.res());
  assert.ok(/Auf das Konsumkonto überweisen/.test(t)); assert.ok(/900 €/.test(t)); assert.ok(/Kein Defizit/.test(t));
  p.idioma('en'); assert.ok(/Transfer to the spending account/.test(plano(p.res())));
});
test('el texto escrito por el asesor se escapa (nombre de factura con HTML)', () => {
  const p = conDatos(pagina('es')); p.factura(0, 'nombre', '<img src=x onerror=alert(1)>'); p.factura(0, 'importe', '600'); p.factura(0, 'restantes', '0');
  const h = p.res(); assert.ok(!/<img/i.test(h)); assert.ok(/&lt;img/.test(h));
});
test('avisa en cada resultado de que son reglas de planificación de AORAES y de que las fechas no están comprobadas', () => {
  ['es', 'de', 'en'].forEach((l) => { const h = plano(conDatos(pagina(l)).res()); assert.ok(h.indexOf(T[l].nModelo) >= 0, l + ' nModelo'); assert.ok(h.indexOf(T[l].nFechas) >= 0, l + ' nFechas'); });
});

console.log('\nIngreso extraordinario (T09)');
const conBonus = (l) => { const p = conDatos(pagina(l || 'es')); BONUS.forEach(([k, v]) => p.ext(k, v)); return p; };
test('T09: el bonus de 1.000 € se reparte y suma exactamente 1.000 €; cada destino con su cuenta y la nota de que no es ingreso recurrente', () => {
  const t = plano(conBonus().extra());
  assert.ok(/El reparto suma exactamente 1\.000 €/.test(t)); assert.ok(/Provisiones insuficientes o déficit A 300 €/.test(t)); assert.ok(/Reserva de emergencia A 400 €/.test(t));
  assert.ok(/Objetivos de ahorro A 200 €/.test(t)); assert.ok(/Consumo \(cuenta B\) B 100 €/.test(t)); assert.ok(/Total repartido 1\.000 €/.test(t)); assert.ok(/Sin asignar 0 €/.test(t));
  assert.ok(/no se suma al ingreso de referencia y no cambia la transferencia mensual/.test(t)); assert.ok(/Transferencia mensual actual a la cuenta B: 900 €/.test(t));
});
test('T09: repartir un bonus no cambia NADA del resultado mensual (ni transferencia, ni reparto, ni saldo sin asignar)', () => {
  const a = conDatos(pagina('es')).res(), b = conBonus().res(); assert.strictEqual(b, a);
  const p = conBonus(); p.ext('importe', '5000'); assert.strictEqual(p.res(), a);
});
test('T09: si falta por asignar o se asigna de más, se dice cuánto y no se da por bueno', () => {
  const p = conBonus(); p.ext('consumo', '0'); let t = plano(p.extra());
  assert.ok(/Falta por asignar/.test(t)); assert.ok(/Faltan 100 € por asignar/.test(t)); assert.ok(/Sin asignar 100 €/.test(t)); assert.ok(!/suma exactamente/.test(t));
  p.ext('consumo', '250'); t = plano(p.extra());
  assert.ok(/Asignado de más/.test(t)); assert.ok(/Has asignado 150 € más/.test(t)); assert.ok(/Asignado de más 150 €/.test(t)); assert.ok(!/suma exactamente/.test(t));
});
test('T09: sin nada escrito no hay tarjeta de resultado; destinos sin importe piden el importe; un importe no válido se señala', () => {
  const p = conDatos(pagina('es')); assert.strictEqual(p.extra(), '');
  p.ext('provisiones', '300'); let t = plano(p.extra()); assert.ok(/Escribe el importe neto disponible/.test(t)); assert.ok(!/suma exactamente/.test(t)); assert.ok(!/Total repartido/.test(t));
  p.ext('importe', '1.0k'); t = plano(p.extra()); assert.ok(/Importe no válido: Importe neto disponible/.test(t)); assert.ok(!/Total repartido/.test(t));
  p.ext('importe', ''); p.ext('provisiones', ''); assert.strictEqual(p.extra(), '');
});
test('T09: la tarjeta se ve en alemán e inglés y sigue ahí al cambiar de idioma con los datos conservados', () => {
  const p = conBonus(); p.idioma('de'); let t = plano(p.extra()); assert.ok(/Die Aufteilung ergibt genau 1\.000 €/.test(t)); assert.ok(/Aktuelle monatliche Überweisung auf Konto B: 900 €/.test(t));
  p.idioma('en'); t = plano(p.extra()); assert.ok(/The split adds up to exactly 1,000 €|The split adds up to exactly 1\.000 €/.test(t)); assert.ok(/Current monthly transfer to account B: 900 €/.test(t));
});
test('T09: si el consumo mensual aún no se conoce, la nota no inventa una transferencia', () => {
  const p = pagina('es'); BONUS.forEach(([k, v]) => p.ext(k, v)); const t = plano(p.extra());
  assert.ok(!/Transferencia mensual actual/.test(t)); assert.ok(/no cambia la transferencia mensual a la cuenta B/.test(t));
});

console.log('\nEnlace desde el inicio (index.html)');
const indice = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8'), traducciones = fs.readFileSync(path.join(RAIZ, 'i18n.js'), 'utf8');
test('el menú «Herramientas» tiene la entrada y el inicio sabe abrir la página, resaltar «Herramientas» y titular el marco', () => {
  assert.ok(/<button type="button" data-go="doscuentas">Mi plan de dos cuentas<\/button>/.test(indice), 'entrada del menú');
  assert.ok(/doscuentas:\{url:'\.\/dos-cuentas\.html',el:null,ready:false\}/.test(indice), 'MOD');
  assert.ok(/SWITCH_MORE_VIEWS=\[[^\]]*'doscuentas'[^\]]*\]/.test(indice), 'resalte de Herramientas');
  assert.ok(/view==='doscuentas'\?'Mi plan de dos cuentas'/.test(indice), 'título del marco');
});
test('el script principal del inicio sigue siendo JavaScript válido tras el cambio', () => {
  const m = indice.match(/<script>([\s\S]*?)<\/script>/g).map((x) => x.replace(/^<script>|<\/script>$/g, ''));
  m.forEach((c) => { assert.doesNotThrow(() => new vm.Script(c)); });
});
test('la entrada del menú se traduce al inglés y al alemán en el diccionario del inicio', () => {
  const d = new Function(traducciones + ';return {EN:SHELL_I18N_EN,DE:SHELL_I18N_DE};')();
  assert.strictEqual(d.EN['Mi plan de dos cuentas'], 'My two-account plan'); assert.strictEqual(d.DE['Mi plan de dos cuentas'], 'Mein Zwei-Konten-Plan');
});
test('el inicio cambia el idioma llamando a window.applyLang: la página lo expone, conserva los datos y no acepta idiomas raros', () => {
  const p = conDatos(pagina('es')); BONUS.forEach(([k, v]) => p.ext(k, v));
  assert.strictEqual(typeof p.applyLang, 'function'); p.applyLang('de');
  assert.ok(/Auf das Konsumkonto überweisen/.test(plano(p.res()))); assert.ok(/Die Aufteilung ergibt genau/.test(plano(p.extra()))); assert.ok(/900 €/.test(plano(p.res())));
  p.applyLang('fr'); assert.ok(/Transferir a la cuenta de consumo/.test(plano(p.res())), 'un idioma no previsto vuelve a español');
});

console.log('\n' + passed + ' correctas, ' + failed + ' fallidas'); process.exit(failed ? 1 : 0);
