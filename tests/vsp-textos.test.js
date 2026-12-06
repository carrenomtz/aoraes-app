// Textos de vsp.html alineados con las respuestas técnicas (6-dic-2026): la VSP agrupa contratos independientes, Básico/Medio/Pro son categorías internas,
// Hausrat/Wohngebäude se basan en la superficie declarada y los descuentos no se presentan como seguros. `node tests/vsp-textos.test.js`
const test=require('node:test'), assert=require('node:assert'), fs=require('fs'), path=require('path');
const h=fs.readFileSync(path.join(__dirname,'..','vsp.html'),'utf8');
const txt=(s)=>s.replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ');
test('la VSP se presenta como un paquete de contratos independientes, sin cifras de descuento ni precios',()=>{
  assert.ok(h.indexOf('id="vsp-estructura"')>0 && /La VSP agrupa varios contratos independientes/.test(h));
  const bloque=txt(h.slice(h.indexOf('id="vsp-estructura"'),h.indexOf('id="vsp-estructura"')+420));
  assert.ok(!/\d+\s*%|€/.test(bloque.replace(/,\s*cada uno con sus propias condiciones/,'')),'ese párrafo no lleva porcentajes ni importes: la vigencia de la tabla de descuentos está por confirmar');
});
test('Básico/Medio/Pro son categorías internas, no variantes comerciales de Generali ni recomendaciones de suma',()=>{
  assert.ok(/categorías internas de AORAES/.test(h) && /variante comercial del producto/.test(h) && /no recomiendan sumas aseguradas/.test(h));
});
test('se avisa de que las descripciones no son las condiciones de una póliza concreta y de confirmar ramo, variante y vigencia',()=>{
  assert.ok(h.indexOf('id="vsp-estado-info"')>0 && /no equivalen a las condiciones de una póliza concreta/.test(h) && /confirma ramo, variante y fecha de vigencia/.test(h));
});
test('el VSP-Nachlass de ADVOCARD se presenta como posible y sujeto a confirmación (no como seguro)',()=>{
  assert.ok(/puede aplicar un 5&nbsp;% de descuento adicional \(VSP-Nachlass\), sujeto a confirmación/.test(h)); assert.ok(!/aplica un 5&nbsp;% de descuento adicional \(VSP-Nachlass\)/.test(h));
});
test('Hausrat y Wohngebäude se basan en la superficie declarada (Wohnflächenmodell); no se calcula una suma asegurada',()=>{
  assert.ok(/se basan en esta superficie declarada \(Wohnflächenmodell\), no en una suma asegurada que se calcule aquí/.test(h));
  assert.ok(!/650\s*€\s*\/\s*m/.test(h),'sin el cálculo de 650 €/m²');
});
test('los textos nuevos tienen traducción al alemán y al inglés',()=>{
  ['La VSP agrupa varios contratos independientes','categorías internas de AORAES para ordenar la conversación','no equivalen a las condiciones de una póliza concreta','puede aplicar un 5 % de descuento adicional (VSP-Nachlass), sujeto a confirmación','se basan en esta superficie declarada (Wohnflächenmodell)'].forEach(k=>{
    const n=h.split(k).length-1; assert.ok(n>=2,'falta traducción: '+k+' ('+n+')'); });
});
