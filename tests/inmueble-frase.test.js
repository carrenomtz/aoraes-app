// Frase grande del paso ③: se calcula desde las diferencias que ya existen (_inmDif), sin cálculo nuevo.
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
test('sin resultado calculado, la frase está vacía', ()=>{
  const c=ctx();
  assert.strictEqual(vm.runInContext('inmuebleFraseResultadoHTML()',c),'');
});
test('diferencia grande a favor del Bauspar: frase con el importe y "menos intereses"', ()=>{
  const c=ctx();
  vm.runInContext('_inmDif={dif:5000, difPuente:4000, puente:0, igual:true}',c);
  const h=vm.runInContext('inmuebleFraseResultadoHTML()',c);
  assert.match(h,/paga <b>5\.000 €<\/b> menos/);
});
test('diferencia pequeña: "casi lo mismo"', ()=>{
  const c=ctx();
  vm.runInContext('_inmDif={dif:400, difPuente:400, puente:0, igual:true}',c);
  assert.match(vm.runInContext('inmuebleFraseResultadoHTML()',c),/casi lo mismo/);
});
test('con cuotas distintas no publica la diferencia en euros', ()=>{
  const c=ctx();
  vm.runInContext('_inmDif={dif:9000, difPuente:9000, puente:0, igual:false}',c);
  const h=vm.runInContext('inmuebleFraseResultadoHTML()',c);
  assert.ok(!/<b>/.test(h)); assert.match(h,/compara las dos columnas/);
});
