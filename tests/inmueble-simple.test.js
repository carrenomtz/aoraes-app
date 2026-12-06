const test=require('node:test'), assert=require('node:assert'), fs=require('fs'), path=require('path'), vm=require('vm');
function cargar(){
  const ctx={console,Math,Date,JSON,Object,Array,String,Number,isNaN,parseFloat,parseInt,RegExp,Error,setTimeout,clearTimeout,
    localStorage:{getItem:()=>null,setItem(){}},window:{addEventListener(){}},
    document:{addEventListener(){},getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[]},APP_HOST:{wsRec:null},
    esc:s=>String(s==null?'':s),eur:n=>Math.round(n).toLocaleString('de-DE')+' €',ayudaIcono:()=>'',AYUDA_CAMPO:{}};
  vm.createContext(ctx);
  for(const f of ['calc.js','inmueble.js']) vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),ctx,{filename:f});
  return ctx;
}
const EMOJI=/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
test('la vista simple de Comprar pregunta el ritmo, muestra los costes del primer día y no lleva emojis', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:250000,capitalPropio:50000}};
  vm.runInContext('_inmAdv=false',c);
  const h0=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(h0.indexOf('Elija arriba cómo quiere poner el dinero')>0 && h0.indexOf('Primer día')<0, 'sin elegir no hay resultado');
  vm.runInContext('(function(){var inm=normalizeInmueble(rec); Object.assign(inm.a,inmuebleCasoAporte("todo",inmuebleFinBauspar(inm))); inm.estrategia="a";})()',c);
  const h=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(h.indexOf('¿Cómo quiere poner el dinero?')>0);
  assert.ok(h.indexOf('Hoy pone')>0 && h.indexOf('tendrá libre un crédito de')>0, 'titular en lenguaje llano');
  assert.ok(h.indexOf('data-inm-field="aportacionInicial"')>0 && h.indexOf('data-inm-field="pagoAhorro"')>0);
  assert.ok(h.indexOf('Hay que reunir')>0 && h.indexOf('Costes de apertura (1,6 %)')>0, 'costes de apertura visibles');
  assert.ok(h.indexOf('id="inm-resumen"')>0 && h.indexOf('Hoy pone')<h.indexOf('¿Cómo quiere poner el dinero?'), 'resumen fijo arriba');
  assert.ok(!EMOJI.test(h.replace(/[✓★]/g,'')), 'sin emojis: '+(h.match(EMOJI)||[]));
  // el ritmo va antes del camino; lo complejo está en secciones cerradas (sin atributo open)
  assert.ok(h.indexOf('inm-ritmo')<h.indexOf('inm-results-wrap'));
  assert.strictEqual((h.match(/<details class="inm-sec" open/g)||[]).length,0);
  assert.ok(h.indexOf('Comparar con el banco')>h.indexOf('inm-results-wrap'));
});
test('en la vista simple el gráfico (Bausparvertrag, cuotas del préstamo) se ve sin abrir nada y no empieza por el banco', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:250000,capitalPropio:50000}};
  vm.runInContext('_inmAdv=false',c);
  vm.runInContext('inmuebleBlock(rec)',c);
  assert.strictEqual(vm.runInContext('normalizeInmueble(rec).curvaModo',c),'bauspar');
  vm.runInContext('(function(){var inm=normalizeInmueble(rec); Object.assign(inm.a,inmuebleCasoAporte("todo",inmuebleFinBauspar(inm))); inm.estrategia="a";})()',c);
  const h=vm.runInContext('inmuebleResultadoSimpleHTML(normalizeInmueble(rec))',c);
  assert.ok(h.indexOf('inm-curve-svg')>0 && h.indexOf('inm-curve-svg')<h.indexOf('<details class="inm-sec"'), 'el gráfico va antes de las secciones cerradas');
  assert.ok(h.indexOf('Gráfico: cuánto queda por pagar')<0);
});
test('aportar de golpe el 40 % reduce la espera y el primer día incluye la comisión del 1,6 %', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:250000,capitalPropio:50000}};
  const o=JSON.parse(vm.runInContext(`(function(){var inm=normalizeInmueble(rec),bs=inmuebleFinBauspar(inm),T=INM_TARIFA_BAUSPAR;
    var t=inmuebleCasoAporte('todo',bs),n=inmuebleCasoAporte('nada',bs);
    return JSON.stringify({bs:bs,com:bs*T.comision/100,ap:t.aportacionInicial,esp:calcInmuebleOption(bs,Object.assign({},inm.a,t)).mesesAhorro,espN:calcInmuebleOption(bs,Object.assign({},inm.a,n)).mesesAhorro});})()`,c));
  assert.strictEqual(o.ap,Math.round(o.bs*0.4));
  assert.ok(o.esp<o.espN);
  vm.runInContext('_inmAdv=false; (function(){var inm=normalizeInmueble(rec); Object.assign(inm.a,inmuebleCasoAporte("todo",inmuebleFinBauspar(inm))); inm.estrategia="a";})()',c);
  const h=vm.runInContext('inmuebleResultadoSimpleHTML(normalizeInmueble(rec))',c);
  const total=Math.round(o.ap+o.com).toLocaleString('de-DE')+' €';
  const tit=vm.runInContext('_inmTitular',c);
  assert.ok(tit.indexOf('<b>'+total+'</b>')>0, 'hoy pone = aportación + comisión: '+total+' en '+tit);
  assert.ok(tit.indexOf('costes de apertura')>0);
});
test('sin fondo de ahorro: la nota avisa cuando el líquido no cubre 3 meses de gastos', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:250000}};
  const f=vm.runInContext('inmuebleReservaNota({flujo:{liquido:2000,gastosTotales:2500}})',c);
  assert.ok(f.indexOf('Sin fondo de ahorro')>0);
  const g=vm.runInContext('inmuebleReservaNota({flujo:{liquido:30000,gastosTotales:2500}})',c);
  assert.ok(g.indexOf('3 meses')>0 && g.indexOf('Sin fondo')<0);
});

test('el primer paso dice «Crédito que se pide» (no «Precio») y se avisa si el primer día no cabe en el ahorro líquido', ()=>{
  const c=cargar(); c.rec={data:{fields:{'sit:ahorroLiquido':'150000','inc:salarioNeto_A':'4000','exp:vida':'3000'}},inmueble:{precio:200000,capitalPropio:132000,baseBauspar:'resto',desdeCliente:{capital:132000}}};
  vm.runInContext('_inmAdv=false; (function(){var inm=normalizeInmueble(rec); Object.assign(inm.a,inmuebleCasoAporte("todo",inmuebleFin(inm))); inm.estrategia="a";})()',c);
  const h=vm.runInContext('inmuebleResultadoSimpleHTML(normalizeInmueble(rec))',c);
  assert.ok(h.indexOf('Crédito que se pide:')>0 && h.indexOf('la vivienda cuesta')>0);
  assert.ok(h.indexOf('más que el ahorro líquido del análisis')>0, 'aviso de disponibilidad');
  c.rec.data.fields['sit:ahorroLiquido']='400000';
  assert.ok(vm.runInContext('inmuebleResultadoSimpleHTML(normalizeInmueble(rec))',c).indexOf('más que el ahorro líquido')<0);
});

test('por defecto el Bausparvertrag cubre el precio entero: 40 % de 200.000 € = 80.000 € y costes del 1,6 % = 3.200 €', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000,capitalPropio:132000}};
  vm.runInContext('_inmAdv=false',c);
  assert.strictEqual(vm.runInContext('inmuebleFinBauspar(normalizeInmueble(rec))',c),200000);
  const h=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(h.indexOf('<b>80.000 €</b>')>0 && h.indexOf('<b>3.200 €</b>')>0, 'ahorro y costes sobre el precio entero');
  assert.ok(h.indexOf('data-inm-base="resto"')>0 && h.indexOf('El precio entero')>0);
  vm.runInContext('normalizeInmueble(rec).baseBauspar="resto"',c);
  assert.strictEqual(vm.runInContext('inmuebleFinBauspar(normalizeInmueble(rec))',c),68000);
});
test('con el precio entero se avisa si el primer día supera el dinero propio, y si sobra se dice cuánto', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000,capitalPropio:50000}};
  vm.runInContext('_inmAdv=false; (function(){var inm=normalizeInmueble(rec); Object.assign(inm.a,inmuebleCasoAporte("todo",inmuebleFinBauspar(inm)));})()',c);
  assert.ok(vm.runInContext('inmuebleResultadoSimpleHTML(normalizeInmueble(rec))',c).indexOf('es más que el dinero propio indicado')>0);
  vm.runInContext('normalizeInmueble(rec).capitalPropio=132000',c);
  const h=vm.runInContext('inmuebleResultadoSimpleHTML(normalizeInmueble(rec))',c);
  assert.ok(h.indexOf('es más que el dinero propio')<0 && vm.runInContext('_inmTitular',c).indexOf('Le sobran <b>48.800 €</b>')>0, 'sobran 132.000 − 83.200');
});

test('la fecha de asignación de la Modellrechnung manda sobre los 3,6 años (caso de Badenia: 200.000 €, 80.000 € + 100 €/mes, asignación 66 meses después)', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000,inicio:'2026-12'}};
  const o=JSON.parse(vm.runInContext(`(function(){var inm=normalizeInmueble(rec); Object.assign(inm.a,{aportacionInicial:80000,pagoAhorro:100,asigFecha:'2032-06',tilgungsbeitragPerMille:6,pagoPrestamo:1200}); inmuebleAplicarAsig(inm,'a');
    var r=calcInmuebleOption(200000,inm.a); return JSON.stringify({meses:r.mesesAhorro,prest:Math.round(r.capitalPrestamo),cuota:r.cuotaPrestamo,mp:r.mesesPrestamo,anios:inm.a.anios});})()`,c));
  assert.strictEqual(o.meses,66); assert.strictEqual(o.cuota,1200); assert.strictEqual(o.mp,105);
  assert.ok(Math.abs(o.prest-115930.82)<600, 'préstamo cercano al de Badenia: '+o.prest);
  vm.runInContext('(function(){var inm=normalizeInmueble(rec); delete inm.a.asigFecha; inmuebleAplicarAsig(inm,"a");})()',c);
  const a=vm.runInContext('normalizeInmueble(rec).a',c);
  assert.strictEqual(a.sinMinimoAhorro,undefined); assert.strictEqual(a.anios,3.6);
});
test('la vista simple trae la ficha de la Modellrechnung con la fecha de asignación editable', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000}};
  vm.runInContext('_inmAdv=false',c);
  const h=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(h.indexOf('id="inm-mr-asig"')>0 && h.indexOf('id="inm-mr-inicio"')>0 && h.indexOf('Asignación según la Modellrechnung')>0 && h.indexOf('Cuota del préstamo según la Modellrechnung')>0);
});

test('las pestañas del gráfico van en el orden Ahorro del Bauspar, Banco, Plazo del Bauspar', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:250000,capitalPropio:50000}};
  vm.runInContext('_inmAdv=false; (function(){var inm=normalizeInmueble(rec); Object.assign(inm.a,inmuebleCasoAporte("todo",inmuebleFinBauspar(inm))); inm.estrategia="a";})()',c);
  const h=vm.runInContext('inmuebleResultadoSimpleHTML(normalizeInmueble(rec))',c);
  const i=h.indexOf('>Ahorro del Bauspar<'), j=h.indexOf('>Banco<'), k=h.indexOf('>Plazo del Bauspar<');
  assert.ok(i>0&&i<j&&j<k,'orden de pestañas '+[i,j,k]);
});
