// Pruebas de riester.js: cifras del régimen vigente en 2026 y fecha de la reforma de 2027. `node tests/riester.test.js`
const test=require('node:test'), assert=require('node:assert'), fs=require('fs'), path=require('path');
const R=require('../riester.js');
const leer=(f)=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('régimen vigente en 2026: cifras de §§ 84–86 y 10a EStG',()=>{
  const a=R.antiguo;
  assert.strictEqual(a.grundzulage,175); assert.strictEqual(a.kinderzulageNueva,300); assert.strictEqual(a.kinderzulageAntigua,185);
  assert.strictEqual(a.corteNacimiento,2008); assert.strictEqual(a.sockelbetrag,60); assert.strictEqual(a.mindesteigenbeitragPct,0.04); assert.strictEqual(a.hoechstbetrag,2100);
  assert.strictEqual(a.bonusEntrada,200); assert.strictEqual(a.edadBonusEntrada,25);
});
test('la reforma se aplica desde el 01/01/2027: hasta el 31/12/2026 aún se abren contratos con la regla antigua, desde el 01/01/2027 no',()=>{
  assert.strictEqual(R.REFORMA_DESDE,'2027-01-01'); assert.strictEqual(R.antiguo.ultimoDiaContratoNuevo,'2026-12-31');
  const antes=R.estado('2026-12-31'), despues=R.estado('2027-01-01');
  assert.strictEqual(antes.reformaVigente,false); assert.strictEqual(antes.nuevosContratosRegimenAntiguo,true);
  assert.strictEqual(despues.reformaVigente,true); assert.strictEqual(despues.nuevosContratosRegimenAntiguo,false);
  assert.strictEqual(R.estado(new Date(2026,5,15)).reformaVigente,false); assert.strictEqual(R.estado(new Date(2028,0,1)).reformaVigente,true);
});
test('no hay cifras del régimen nuevo hasta confirmarlas con el texto publicado (⟦PENDIENTE⟧)',()=>{
  assert.deepStrictEqual(Object.keys(R.REGIMENES),['antiguo']);
});
test('Jubilación y Análisis cargan riester.js y avisan del cambio de 2027; ya no repiten las cifras',()=>{
  const jub=leer('jubilacion.html'), ana=leer('analisis.html');
  assert.ok(/<script src="\.\/riester\.js\?v=[0-9a-f]{8}"><\/script>/.test(jub) && /<script src="\.\/riester\.js\?v=[0-9a-f]{8}"><\/script>/.test(ana));
  assert.ok(jub.indexOf('id="riester-vigencia"')>0 && jub.indexOf('Solo hasta el 31/12/2026 se puede abrir un Riester con esta regla')>0 && jub.indexOf('ya no se abren contratos Riester con esta regla')>0);
  assert.ok(jub.indexOf('no está incorporada porque aún falta confirmarla')>0, 'no se calcula con la ayuda del sistema nuevo');
  assert.ok(/Altersvorsorgedepot/.test(jub));
});
test('los textos nuevos de Jubilación tienen traducción al alemán y al inglés',()=>{
  const jub=leer('jubilacion.html');
  ['De ellos, nacidos antes de {0} (Kinderzulage de {1} €)','Solo hasta el {0} se puede abrir un Riester con esta regla.','Desde el {0} ya no se abren contratos Riester con esta regla.','No incluye el bonus de entrada de {3} €'].forEach(k=>{
    const n=jub.split(JSON.stringify(k).slice(1,-1)).length-1; assert.ok(n>=2,'falta traducción DE/EN: '+k);
  });
});
