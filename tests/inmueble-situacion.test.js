// Preguntas de situación antes de las tarjetas (estado federal y uso). La tasa por estado sale al lado del estado; no cambia el % de gastos total.
const test=require('node:test'), assert=require('node:assert'), vm=require('vm'), fs=require('fs'), path=require('path');
function cargar(){
  const root=path.join(__dirname,'..');
  const ctx={console,Math,Date,JSON,Object,Array,String,Number,isNaN,parseFloat,parseInt,RegExp,Error,setTimeout,clearTimeout,
    localStorage:{getItem:()=>null,setItem(){}},window:{addEventListener(){}},
    document:{addEventListener(){},getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[]},APP_HOST:{wsRec:null},
    esc:s=>String(s==null?'':s),eur:n=>Math.round(n)+' €',ayudaIcono:()=>'',AYUDA_CAMPO:{}};
  vm.createContext(ctx);
  for(const f of ['calc.js','inmueble.js']) vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
  return ctx;
}
test('el bloque de preguntas sale antes de las tarjetas y trae los 16 estados', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000}};
  const h=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(h.indexOf('inm-situ')>0 && h.indexOf('inm-situ')<h.indexOf('¿Cuál es el caso de tu cliente?'), 'preguntas antes de las tarjetas');
  assert.strictEqual((h.match(/<option value="[A-Z]{2}">/g)||[]).length, 16);
});
test('elegir estado no cambia el % de gastos total', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000,gastosPct:12}};
  vm.runInContext('normalizeInmueble(rec).estadoFederal="BY"',c);
  assert.strictEqual(c.rec.inmueble.gastosPct,12);
  assert.strictEqual(c.rec.inmueble.estadoFederal,'BY');
  const h=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(h.indexOf('3,5 %')>0, 'muestra la tasa de Baviera');
  assert.ok(h.indexOf('Finanzamt Brandenburg')>0, 'muestra la fuente');
  assert.ok(h.indexOf('Baviera · 3,5 %')>0, 'la tasa sale al lado del estado en el desplegable');
});
test('uso no propio muestra el aviso de Bauspar solo para vivienda', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000,usoPropio:false}};
  const h=vm.runInContext('inmuebleBlock(rec)',c);
  assert.ok(h.indexOf('indica que el Bausparvertrag sirve para fines de vivienda')>0);
  c.rec={inmueble:{precio:200000,usoPropio:true}};
  assert.strictEqual(vm.runInContext('inmuebleBlock(rec)',c).indexOf('solo financia vivienda')>0, false);
});
