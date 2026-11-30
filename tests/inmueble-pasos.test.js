// Pasos numerados ①②③ del Proyecto inmobiliario (vista de compra): están en el código y en el orden correcto.
const test=require('node:test'), assert=require('node:assert'), fs=require('fs'), path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','inmueble.js'),'utf8');
test('los pasos ①②③ aparecen en orden en la vista de compra', ()=>{
  const a=src.indexOf('<b>①</b> La vivienda'), b=src.indexOf('<b>②</b> Bauspar frente al banco'), c=src.indexOf('<b>③</b> El resultado');
  assert.ok(a>0 && b>a && c>b, 'orden de los pasos: '+[a,b,c]);
});
