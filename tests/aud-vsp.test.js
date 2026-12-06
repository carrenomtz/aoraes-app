/* AOR-VSP-001..003 — vsp.html calcPricing() se ejecuta extraído. La matriz de elegibilidad de VSP 2021 es un FIXTURE de prueba, no una regla vigente:
   fuente = Generali Wissen, «Zusatzvereinbarungen zur Vermögenssicherungspolice und Young & Home», generación VSP 2021, p. 258 y 261 (consulta del 09-11-2026, citada en el documento de auditoría). */
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','vsp.html'),'utf8');
const near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t,`${a} ≠ ${b}`), has=re=>assert.ok(re.test(src),'no encontrado: '+re);
function ex(n){ const i=src.indexOf('function '+n+'('); assert.ok(i>=0,n); let d=0,j=src.indexOf('{',i); for(;j<src.length;j++){ if(src[j]==='{')d++; else if(src[j]==='}'){d--; if(!d)break;} } return src.slice(i,j+1); }
const RAMO_KEYS=['haftpflicht','hausrat','glas','wohngebaude','rechtsschutz','gesundheit','unfall'];
function precio(activos,primas,freq='mensual',años='5'){
  const R={}; RAMO_KEYS.concat(['kfz']).forEach(k=>R[k]={active:false,premium:0}); activos.forEach((k,i)=>{ R[k].active=true; R[k].premium=primas[i]||0; });
  const $=id=>({value:id==='v-payment-freq'?freq:años});
  const KUNDENBONUS_RAMOS=['haftpflicht','hausrat','glas','wohngebaude','unfall'];
  return new Function('R','RAMO_KEYS','KUNDENBONUS_RAMOS','$',ex('calcPricing')+'; return calcPricing();')(R,RAMO_KEYS,KUNDENBONUS_RAMOS,$);
}
// ---- Matriz de la VSP 2021 (FIXTURE, pendiente de validación para 2026) ----
const M2021={haftpflicht:{cuenta:true,bonus:true},hausrat:{cuenta:true,bonus:true},glas:{cuenta:true,bonus:true},wohngebaude:{cuenta:true,bonus:true},unfall:{cuenta:true,bonus:true},
  rechtsschutz:{cuenta:false,bonus:false},gesundheit:{cuenta:false,bonus:false}};
const nivel=n=>n>=6?25:n>=5?20:n>=4?15:n>=3?10:0;
function precioPorMatriz(activos,primas,m=M2021){
  const el=activos.filter(k=>m[k]&&m[k].cuenta); const base=activos.reduce((s,k,i)=>s+(m[k]&&m[k].bonus?(primas[i]||0):0),0), sub=primas.reduce((a,b)=>a+(b||0),0);
  return {n:el.length,pct:nivel(el.length),subtotal:sub,baseBonus:base,total:sub-base*nivel(el.length)/100};
}

test('VSP-001: porcentaje por nº de tipos ELEGIBLES activos 3/4/5 → 10/15/20 %, pago anual 5 %, semestral 2 %, duración <5 años +10 %; Kfz, ADVOCARD y Salud no cuentan para el nivel',()=>{
  const el=['haftpflicht','hausrat','glas','wohngebaude','unfall'];
  [[0,0],[1,0],[2,0],[3,10],[4,15],[5,20]].forEach(([n,p])=>assert.equal(precio(el.slice(0,n),Array(n).fill(10)).kundenbonusPct,p,String(n)));
  // Rechtsschutz (ADVOCARD) y Gesundheit activos no suben el nivel: con 2 elegibles siguen en 0 % y con 5 elegibles no llegan a 25 %
  assert.equal(precio(['haftpflicht','hausrat','rechtsschutz','gesundheit'],[10,10,10,10]).kundenbonusPct,0);
  assert.equal(precio(el.concat(['rechtsschutz','gesundheit']),Array(7).fill(10)).kundenbonusPct,20);
  assert.equal(precio(['haftpflicht'],[10],'anual').paymentBonusPct,5); assert.equal(precio(['haftpflicht'],[10],'semestral').paymentBonusPct,2); assert.equal(precio(['haftpflicht'],[10],'mensual').paymentBonusPct,0);
  assert.equal(precio(['haftpflicht'],[10],'mensual','3').surchargePct,10); assert.equal(precio(['haftpflicht'],[10],'mensual','5').surchargePct,0); assert.equal(precio(['haftpflicht'],[10],'mensual','').surchargePct,0);
  has(/var RAMO_KEYS=\['haftpflicht','hausrat','glas','wohngebaude','rechtsschutz','gesundheit','unfall'\];/); has(/Kfz no es un ramo de la VSP/);
});
test('VSP-001: total = subtotal × (1 − pago/100 + recargo/100) − Kundenbonus sobre la base elegible, nunca negativo, prima 0 -> 0',()=>{
  const p=precio(['haftpflicht','hausrat','glas'],[10,20,30],'anual','3'); near(p.total,60*(1-5/100+10/100)-60*10/100); assert.equal(precio(['haftpflicht'],[0]).total,0);
  assert.ok(precio(['haftpflicht','hausrat','glas','wohngebaude','unfall','rechtsschutz'],[1,1,1,1,1,1],'anual').total>=0);
});
test('VSP-001 (hallazgo C, resuelto): RECHTSSCHUTZ y GESUNDHEIT ya no cuentan para el nivel — una sola lista de tipos elegibles (KUNDENBONUS_RAMOS) para el nivel, la base del descuento y el aviso del Kfz',()=>{
  has(/var KUNDENBONUS_RAMOS=\['haftpflicht','hausrat','glas','wohngebaude','unfall'\];/);
  assert.ok(!/KFZ_KUNDENBONUS_RAMOS/.test(src),'no debe quedar una segunda copia de la lista');
  const activos=['haftpflicht','hausrat','rechtsschutz'], primas=[10,10,10];
  const hoy=precio(activos,primas), ref=precioPorMatriz(activos,primas);
  assert.equal(hoy.kundenbonusPct,0); assert.equal(ref.pct,0); assert.equal(hoy.nElegibles,2); assert.equal(hoy.n,3);
  near(hoy.total,30); near(ref.total,30);                                           // ya no hay 3 € de descuento que la matriz 2021 no concede
});
test('VSP-001 (hallazgo C, resuelto): el descuento se aplica solo a la prima de los ramos elegibles; ADVOCARD y Salud entran a precio completo',()=>{
  // 3 elegibles de 100 + ADVOCARD de 100: 10 % sobre 300 = 30 → 370 €, no 360 €
  const p=precio(['haftpflicht','hausrat','glas','rechtsschutz'],[100,100,100,100]);
  assert.equal(p.subtotal,400); assert.equal(p.baseBonus,300); assert.equal(p.kundenbonusPct,10); near(p.kundenbonusEur,30); near(p.total,370);
  near(p.total,precioPorMatriz(['haftpflicht','hausrat','glas','rechtsschutz'],[100,100,100,100]).total);
  // la misma lógica del ejemplo de la matriz: dos primas de 100 con una sola que recibe el bonus ⇒ 190 €, no 180 €
  const parcial={a:{cuenta:true,bonus:true},b:{cuenta:true,bonus:false},c:{cuenta:true,bonus:false}};
  near(precioPorMatriz(['a','b','c'],[100,0,0],parcial).total,90);
  near(100+100-100*0.10,190); assert.notEqual(190,180);
});
test('VSP-001: ejemplo de auditoría con primas hipotéticas — RC 100, Hausrat 180, Glas 60, ADVOCARD 300, Salud 600 (subtotal 1.240 €): 3 elegibles ⇒ 10 % sobre 340 = 34 € ⇒ 1.206 €; con Wohngebäude 250 ⇒ 15 % sobre 590 = 88,50 € ⇒ 1.401,50 €',()=>{
  const a=precio(['haftpflicht','hausrat','glas','rechtsschutz','gesundheit'],[100,180,60,300,600]);
  assert.equal(a.subtotal,1240); assert.equal(a.baseBonus,340); assert.equal(a.kundenbonusPct,10); near(a.kundenbonusEur,34); near(a.total,1206);
  const b=precio(['haftpflicht','hausrat','glas','wohngebaude','rechtsschutz','gesundheit'],[100,180,60,250,300,600]);
  assert.equal(b.subtotal,1490); assert.equal(b.baseBonus,590); assert.equal(b.kundenbonusPct,15); near(b.kundenbonusEur,88.5); near(b.total,1401.5);
});
test('VSP-001: las líneas de la pantalla cuadran — subtotal − Kundenbonus − Zahlungsbonus + recargo = total, para cualquier combinación de ramos, forma de pago y duración',()=>{
  const claves=RAMO_KEYS; let comprobadas=0;
  for(let mask=1;mask<(1<<claves.length);mask++){
    const act=claves.filter((_,i)=>mask&(1<<i)), primas=act.map((_,i)=>37.5+53*i);
    [['mensual','5'],['anual','5'],['semestral','3'],['anual','3']].forEach(([f,y])=>{
      const p=precio(act,primas,f,y);
      near(p.total,p.subtotal-p.kundenbonusEur-p.subtotal*p.paymentBonusPct/100+p.subtotal*p.surchargePct/100,1e-9);
      if(f==='mensual'&&y==='5') near(p.total,precioPorMatriz(act,primas).total,1e-9);   // sin pago ni recargo coincide con la matriz de referencia
      comprobadas++;
    });
  }
  assert.equal(comprobadas,127*4);
});
test('VSP-001: la pantalla enseña la base del Kundenbonus y avisa de que es una estimación pendiente de confirmar',()=>{
  has(/id="pt-kundenbonus-base"/); has(/p\.baseBonus/); has(/id="pt-kundenbonus-aviso"/);
  has(/Estimación del Kundenbonus: según la documentación VSP 2021 consultada, cuentan solo Haftpflicht, Hausrat, Glas, Wohngebäude y Unfall \(ADVOCARD y Salud no cuentan\)/);
  has(/para no descontarlo dos veces/);
  ['I18N_DE_VSP','I18N_EN_VSP'].forEach(n=>{ const i=src.indexOf('window.'+n), l=src.slice(i,src.indexOf('\n',i)); assert.ok(l.includes('Estimación del Kundenbonus'),n); assert.ok(l.includes('hacen falta {1} para tener Kundenbonus'),n); assert.ok(l.includes('el descuento se aplica sobre {1} € de los {2} € del subtotal'),n); });
});
test('VSP-001: Photovoltaik Plus (recibe bonus sin contar) y contratos que cuentan sin bonus no están modelados — no existe ningún campo de elegibilidad por contrato',()=>{
  assert.ok(!/countsTowardTier|receivesKundenbonus/.test(src));
  has(/Kundenbonus\/Zahlungsbonus\/Laufzeitzuschlag: reglas reales del tarifario PK 700 de Generali/);   // el código cita otra fuente (PK 700, guía VSP §22-23), sin generación ni fecha
});
test('VSP-002: la prima por ramo la escribe el asesor; no se registra periodicidad (solo «Prima mensual»), si incluye impuestos, si ya lleva el bonus ni la generación tarifaria',()=>{
  has(/data-prem="haftpflicht"|data-prem="'\+k|data-prem="gesundheit"/); has(/La prima la introduce el asesor a partir de la tarificación real de Generali — la app no calcula precios/);
  assert.ok(!/premiumNeta|incluyeBonus|generacionTarifa|premiumFreq/.test(src));
  // riesgo: una prima ya neta de bonus se descuenta otra vez
  near(precio(['haftpflicht','hausrat','glas'],[90,90,90]).total,270*0.9);
});
test('VSP-003: presets Básico/Medio/Pro y checkboxes — franquicias, ZÜRS, Elementar y límites no se validan contra condiciones (aviso de que no es oferta)',()=>{
  has(/Básico|basico/i); has(/Optimal|XXL/); has(/prop-disclaimer/);
});
