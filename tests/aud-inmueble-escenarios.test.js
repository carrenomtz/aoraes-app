// Tarifa Bauspar por tramos y los cuatro escenarios de la herramienta de asesoría (§8.4).
const test=require('node:test'), assert=require('node:assert'), fs=require('fs'), path=require('path'), vm=require('vm');
const root=path.join(__dirname,'..');
function ctx(){
  const c={console,Intl,Math,Date,JSON,Object,Array,String,Number,isFinite,isNaN,parseFloat,parseInt,
    eur:v=>Math.round(v).toLocaleString('de-DE')+' €', esc:x=>String(x), pct:v=>v+' %',
    window:{addEventListener(){}}, document:{addEventListener(){},querySelector(){return null},querySelectorAll(){return []},getElementById(){return null}}, localStorage:{getItem:()=>null,setItem(){}}};
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(root,'calc.js'),'utf8'),c);
  vm.runInContext(fs.readFileSync(path.join(root,'ayuda.js'),'utf8'),c);
  vm.runInContext(fs.readFileSync(path.join(root,'inmueble.js'),'utf8'),c);
  return c;
}
test('tarifa por tramos: 2,45 hasta 30.000; 1,95 de 30.000 a 110.000; 1,75 por encima',()=>{
  const c=ctx();
  const t=s=>vm.runInContext('tarifaTipoBauspar('+s+')',c);
  assert.strictEqual(t(20000),2.45); assert.strictEqual(t(30000),2.45);
  assert.strictEqual(t(30001),1.95); assert.strictEqual(t(110000),1.95);
  assert.strictEqual(t(110001),1.75); assert.strictEqual(t(250000),1.75);
});
test('escenarios: ahorrar y comprar usan 4 ‰ de ahorro; solo comprar y los financiados llevan puente al 3 %',()=>{
  const c=ctx();
  const e=id=>vm.runInContext("inmuebleEscenarioBauspar('"+id+"',200000)",c);
  const a=e('ahorrar'), i=e('intermedio'), f=e('financiado'), p=e('comprar');
  assert.strictEqual(a.pagoAhorro,800); assert.strictEqual(a.interesPuente,0); assert.strictEqual(a.aportacionInicial,0);
  assert.strictEqual(i.pagoAhorro,0); assert.strictEqual(i.aportacionInicial,80000); assert.strictEqual(i.interesPuente,3);
  assert.strictEqual(f.interesPuente,3);
  assert.strictEqual(p.pagoAhorro,800); assert.strictEqual(p.interesPuente,3);
  assert.strictEqual(a.interesPrestamo,1.75); assert.strictEqual(a.pct,40); assert.strictEqual(a.comision,1.6);
});
test('el bloque de escenarios (paso ②) muestra los cuatro casos con su suma y el aviso de pendiente con Badenia',()=>{
  const c=ctx();
  const h=vm.runInContext("inmuebleEscenariosHTML('a',Object.assign(defaultInmueble().a,{}),200000)",c);
  ['Ahorrar y esperar','Crédito intermedio','Con el ahorro financiado','Comprar pronto'].forEach(t=>assert.ok(h.includes(t),t));
  assert.ok(h.includes('data-inm-bsum="200000"'));
  assert.ok(h.includes('pendientes de confirmar con Badenia'));
});
test('el manejador de clic aplica el escenario a la tarjeta (sin valores inventados en el código)',()=>{
  const src=fs.readFileSync(path.join(root,'inmueble.js'),'utf8');
  assert.ok(src.includes("closest('[data-inm-escenario]')"));
  assert.ok(src.includes("querySelector('.inm-card[data-inm-card=\"'+resc.getAttribute('data-inm-cardopt')"));
  assert.ok(src.includes('inmuebleEscenarioBauspar(resc.getAttribute'));
});
