// Datos del proyecto del cliente antes de las tarjetas: estado federal y sugerencias calculadas del precio (orientativas).
const test=require('node:test'), assert=require('node:assert'), vm=require('vm'), fs=require('fs'), path=require('path');
function cargar(){
  const root=path.join(__dirname,'..');
  const ctx={console,Math,Date,JSON,Object,Array,String,Number,isNaN,parseFloat,parseInt,RegExp,Error,setTimeout,clearTimeout,
    localStorage:{getItem:()=>null,setItem(){}},window:{addEventListener(){}},
    document:{addEventListener(){},getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[]},APP_HOST:{wsRec:null},
    esc:s=>String(s==null?'':s),eur:n=>Math.round(n).toLocaleString('de-DE')+' €',ayudaIcono:()=>'',AYUDA_CAMPO:{}};
  vm.createContext(ctx);
  for(const f of ['calc.js','inmueble.js']) vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
  vm.runInContext('_inmAdv=true',ctx);
  return ctx;
}
test('las sugerencias salen del precio: 200.000 € → 40.000 de aportación y 400 €/mes de ahorro', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000}};
  const s=JSON.parse(vm.runInContext('JSON.stringify((function(){var inm=normalizeInmueble(rec);return inmuebleSugerencias(inm);})())',c));
  assert.strictEqual(s.capital,40000); assert.strictEqual(s.ahorro,400); assert.strictEqual(s.gastos,10);
  assert.ok(s.ingreso>0, 'ingreso sugerido positivo');
});
test('el bloque trae las preguntas, los 16 estados y los botones de sugerencia cuando no hay dato', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000}};
  const h=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(h.indexOf('inm-situ')>0 && h.indexOf('inm-situ')<h.indexOf('¿Cuál es el caso de tu cliente?'), 'antes de las tarjetas');
  assert.strictEqual((h.match(/<option value="[A-Z]{2}">/g)||[]).length, 16);
  for(const k of ['capital','ahorro','ingreso','gastos']) assert.ok(h.indexOf('data-inm-sugerir="'+k+'"')>0, 'botón '+k);
  assert.ok(h.indexOf('data-inm-uso="1"')>0, 'pregunta de uso');
});
test('elegir estado no cambia el % de gastos total', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000,gastosPct:12}};
  vm.runInContext('normalizeInmueble(rec).estadoFederal="BY"',c);
  assert.strictEqual(c.rec.inmueble.gastosPct,12);
  assert.strictEqual(c.rec.inmueble.estadoFederal,'BY');
  const h=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(h.indexOf('Baviera · 3,5 %')>0, 'la tasa sale al lado del estado');
});

test('la pregunta de uso no cambia las cifras; solo añade el aviso de impuestos', ()=>{
  const c=cargar();
  c.rec={inmueble:{precio:200000,usoPropio:true}};
  const hA=vm.runInContext('inmuebleBlock(rec)',c);
  const calcA=vm.runInContext('JSON.stringify(calcInmuebleOption(200000,normalizeInmueble(rec).banco))',c);
  c.rec={inmueble:{precio:200000,usoPropio:false}};
  const hB=vm.runInContext('inmuebleBlock(rec)',c);
  const calcB=vm.runInContext('JSON.stringify(calcInmuebleOption(200000,normalizeInmueble(rec).banco))',c);
  assert.strictEqual(calcA,calcB);
  assert.ok(hB.indexOf('pendiente de verificar con un asesor fiscal')>0);
  assert.ok(hA.indexOf('pendiente de verificar con un asesor fiscal')<0);
});
test('con análisis del cliente: la nota dice de dónde salen el capital (ahorro − 6 meses de gastos) y el ingreso', ()=>{
  const c=cargar();
  c.rec={inmueble:{precio:200000},data:{fields:{'sit:ahorroLiquido':'30000','inc:salarioNeto_A':'3000','exp:comida':'1000'}}};
  c.APP_HOST.wsRec=c.rec;
  const h=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(h.indexOf('Traído del análisis financiero del cliente')>0);
  assert.strictEqual(c.rec.inmueble.capitalPropio,24000);
});
test('sin análisis no aparece la nota de origen', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000}}; c.APP_HOST.wsRec=c.rec;
  assert.ok(vm.runInContext('inmuebleBlock(rec)',c).indexOf('Traído del análisis')<0);
});
test('los importes de las preguntas llevan separador de miles', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000,capitalPropio:32800,ingresoNeto:3000}}; c.APP_HOST.wsRec=c.rec;
  const h=vm.runInContext('inmuebleSituacionHTML(normalizeInmueble(rec))',c);
  assert.ok(h.indexOf('<b>32.800 €</b>')>0); assert.ok(h.indexOf('<b>3.000 €/mes</b>')>0);
});
test('las tarjetas de caso marcan el caso elegido solo mientras los datos coinciden', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000}}; c.APP_HOST.wsRec=c.rec;
  const hSin=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(hSin.indexOf('✓ Elegido')<0, 'nada elegido al principio');
  vm.runInContext('(function(){var inm=normalizeInmueble(rec); Object.assign(inm.a,inmuebleEscenarioBauspar("ahorrar",inmuebleFin(inm))); inm.escenarioElegido="ahorrar";})()',c);
  const h=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(h.indexOf('✓ Elegido · Elegir: ahorrar y esperar')>0); assert.ok(h.indexOf('inm-cam-a inm-cam-sel')>0);
  vm.runInContext('normalizeInmueble(rec).a.pagoAhorro=1',c);
  assert.ok(vm.runInContext('inmuebleBlock(rec)',c).indexOf('✓ Elegido')<0, 'editar a mano lo desmarca');
});
test('las dos opciones de Bausparvertrag llevan nombre distinto aunque tengan el mismo % de ahorro', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000,a:{pct:40},b:{pct:40}}}; c.APP_HOST.wsRec=c.rec;
  const h=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(h.indexOf('>Opción A · 40% ahorro</button>')>0); assert.ok(h.indexOf('>Opción B · 40% ahorro</button>')>0);
  assert.ok(h.indexOf('Bausparvertrag · Opción A · 40% ahorro')>0 || h.indexOf('Bausparvertrag · Opción B · 40% ahorro')>0);
});
