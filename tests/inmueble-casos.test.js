// «¿Cuánto aporta de golpe?»: los cuatro casos solo rellenan campos existentes y la tabla sale de calcInmuebleOption (sin cambiar cálculos).
const test=require('node:test'), assert=require('node:assert'), vm=require('vm'), fs=require('fs'), path=require('path');
function cargar(){
  const root=path.join(__dirname,'..');
  const ctx={console,Math,Date,JSON,Object,Array,String,Number,isNaN,parseFloat,parseInt,RegExp,Error,setTimeout,clearTimeout,
    localStorage:{getItem:()=>null,setItem(){}},window:{addEventListener(){}},
    document:{addEventListener(){},getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[]},APP_HOST:{wsRec:null},
    esc:s=>String(s==null?'':s),eur:n=>Math.round(n)+' €',ayudaIcono:()=>'',AYUDA_CAMPO:{}};
  vm.createContext(ctx);
  for(const f of ['calc.js','inmueble.js']) vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
  vm.runInContext('_inmAdv=true',ctx);
  return ctx;
}
test('los cuatro casos para un contrato de 200.000 €: 80.000, 40.000, 20.000 y 0 de golpe', ()=>{
  const c=cargar();
  const v=k=>vm.runInContext('inmuebleCasoAporte("'+k+'",200000)',c);
  assert.strictEqual(v('todo').aportacionInicial,80000);   assert.strictEqual(v('todo').pagoAhorro,0);
  assert.strictEqual(v('mitad').aportacionInicial,40000);  assert.strictEqual(v('mitad').pagoAhorro,400);
  assert.strictEqual(v('cuarto').aportacionInicial,20000); assert.strictEqual(v('cuarto').pagoAhorro,400);
  assert.strictEqual(v('nada').aportacionInicial,0);       assert.strictEqual(v('nada').pagoAhorro,400);
  assert.deepStrictEqual(Object.keys(v('mitad')).sort(),Object.keys(vm.runInContext('inmuebleEscenarioBauspar("comprar",200000)',c)).sort());
  assert.strictEqual(JSON.stringify(v('otro')),'{}');
});
test('la tabla sale en el bloque de Comprar y aporta más = espera menos', ()=>{
  const c=cargar(); c.rec={inmueble:{precio:200000,a:{pct:40,aportacionInicial:40000,pagoAhorro:400}}};
  const out=JSON.parse(vm.runInContext(`(function(){var inm=normalizeInmueble(rec); var h=inmuebleBlock(rec); var bs=inmuebleFin(inm);
    var m=function(k){ var p=inmuebleCasoAporte(k,bs); return calcInmuebleOption(bs,Object.assign({},inm.a,p)).mesesAhorro; };
    return JSON.stringify({tabla:h.indexOf('inm-casos-tabla')>0, botones:(h.match(/data-inm-caso=/g)||[]).length, activos:(h.match(/<tr class="on">/g)||[]).length,
      todo:m('todo'),mitad:m('mitad'),cuarto:m('cuarto'),nada:m('nada')});})()`,c));
  assert.ok(out.tabla); assert.strictEqual(out.botones,4); assert.strictEqual(out.activos,1);
  assert.ok(out.todo<out.mitad && out.mitad<out.cuarto && out.cuarto<out.nada, JSON.stringify(out));
});
test('cada caso de aportación trae su panel «Ver el camino» con los mismos números que la fila', ()=>{
  const fs=require('fs'), path=require('path'), vm=require('vm');
  const ctx={console,Math,Date,JSON,Object,Array,String,Number,isNaN,parseFloat,parseInt,RegExp,Error,localStorage:{getItem:()=>null,setItem(){}},window:{addEventListener(){}},
    document:{addEventListener(){},getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[]},APP_HOST:{wsRec:null},
    esc:s=>String(s==null?'':s),eur:n=>Math.round(n).toLocaleString('de-DE')+' €',ayudaIcono:()=>'',AYUDA_CAMPO:{}};
  vm.createContext(ctx);
  for(const f of ['calc.js','inmueble.js']) vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),ctx,{filename:f});
  vm.runInContext('_inmAdv=true',ctx);
  ctx.rec={inmueble:{precio:200000}};
  const h=vm.runInContext('inmuebleBlock(rec)',ctx);
  assert.strictEqual((h.match(/<tr class="inm-caso-camino">/g)||[]).length,5);   // los 4 casos + «Ahorro financiado»
  assert.ok(h.indexOf('Ver el camino de «Todo el 40 %» paso a paso')>0);
  assert.ok(h.indexOf('Contrato de 200.000 €: ahorro de 80.000 € más préstamo Bauspar de 120.000 €')>0);
  // Ahorro financiado: misma espera que «Todo el 40 %» (43 meses) + intereses de financiar 80.000 € al 4 % (banco directo): 80.000·4/1200·43 = 11.467 €
  assert.ok(h.indexOf('Ahorro financiado')>0 && h.indexOf('0 € propios')>0);
  assert.ok(h.indexOf('32.967 €')>0, 'intereses = puente 21.500 (tarifa) + financiación del ahorro 11.467 (banco al 4 %)');
  assert.ok(h.indexOf('Supuesto por confirmar con Badenia')>0);
});
