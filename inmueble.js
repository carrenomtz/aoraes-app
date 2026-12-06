/* Proyecto inmobiliario — pantalla (Comprar y Refinanciar), presentación, informe A4, guardado y eventos.
   Los cálculos viven en calc.js; esto solo pinta y reacciona. Se carga como script clásico ANTES del script principal de index.html:
   las funciones quedan como globales y el script principal las llama (inmuebleBlock, refreshInmuebleResults, presOpen, ...).
   Lo que necesita del resto de la app (cliente abierto, almacenamiento) lo recibe por APP_HOST, que define index.html:
   APP_HOST.wsRec / wsId (el cliente abierto), CLIENTS_KEY, readLocalClientsRaw(), writeClientFile(id). */
var inmSaveTimer=null;

// Préstamo puente: un selector decide si se usa el interés del banco (campo a cero) o un tipo ofrecido por Badenia.
// Solo cambia cómo se introduce el dato: el cálculo sigue leyendo interesPuente igual que antes.
function inmuebleInteresPuenteHTML(opt,cfg){
  var v=cfg.interesPuente||0, modo=(v>0)?'badenia':'banco';
  var campo=inmuebleOptField(opt,'interesPuente','Interés del préstamo puente',v,'0.01','%','min="0" max="20"');
  if(modo==='banco') campo=campo.replace('<label class="inm-f">','<label class="inm-f" hidden>');
  return '<div class="inm-f inm-puente-modo"><span>Tipo del préstamo puente'+ayudaIcono('puente')+'</span>'+
    '<select class="inm-inp" data-inm-puente-modo="'+opt+'">'+
    '<option value="banco"'+(modo==='banco'?' selected':'')+'>Utilizar el interés del banco</option>'+
    '<option value="badenia"'+(modo==='badenia'?' selected':'')+'>Introducir tipo ofrecido por Badenia</option></select></div>'+campo;
}
function inmuebleOptField(opt,key,label,val,step,suffix,extra,ayuda){
  ayuda=ayuda||(typeof AYUDA_CAMPO!=='undefined'?AYUDA_CAMPO[key]:'');
  return '<label class="inm-f"><span>'+esc(label)+(ayuda?ayudaIcono(ayuda):'')+'</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" data-inm-opt="'+opt+'" data-inm-field="'+key+'" value="'+val+'" step="'+step+'" '+(extra||'')+'><span class="inm-suf">'+suffix+'</span></span></label>';
}

// Botones de valores típicos para rellenar un campo numérico de un toque, en vez de tener que
// escribirlo — el campo objetivo se lee de data-inm-quickfield, así sirve para cualquier campo
// (interesPrestamo, tilgungInicial, tilgungsbeitragPerMille), no solo para el tipo del banco.
function inmuebleQuickButtons(field,values,unit){
  return '<div class="inm-quick">'+values.map(function(v){return '<button type="button" data-inm-quickfield="'+field+'" data-inm-quickval="'+v+'">'+String(v).replace('.',',')+unit+'</button>';}).join('')+'</div>';
}

// Solo el precio/plazo del ahorro y el tipo del préstamo se ven a simple vista — son los
// datos que un cliente sin idea de inmuebles reconoce al momento. El resto (Tilgung/
// Tilgungsbeitrag, comisión, Zinsbindung, interés del ahorro) ya trae puesto el valor
// estándar que usaría un banco/Bausparkasse por defecto, y queda oculto en "Opciones
// avanzadas" — ahí sigue disponible por si hay que ajustar uno a una oferta real concreta.
// Resultado del banco del último cálculo (lo fijan inmuebleResultsHTML / inmuebleRefiResultsHTML) para el recuadro "Pago mensual del cliente" de su tarjeta.
var _inmLiveBanco=null, _inmLiveEst=null, _inmLiveEstRefi=false;
function inmuebleLiveBancoHTML(){
  var r=_inmLiveBanco; if(!r||!(r.capitalPrestamo>0)) return '';
  if(r.noAmortiza) return '<div class="inm-live-line"><span>Con este pago el préstamo no se amortiza en menos de 100 años.</span></div>';
  var h='<div class="inm-live-line"><span>Pago mensual del cliente</span><b>'+eur(r.cuotaPrestamo)+'/mes</b><span>durante</span><b>'+inmuebleAniosUnos(r.mesesPrestamo)+'</b></div>';
  if(r.sondertilgung>0) h+='<div class="inm-live-line inm-live-sub"><span>Más un pago extra anual de</span><b>'+eur(r.sondertilgung)+'/año</b><span>(unos</span><b>'+eur(r.sondertilgung/12)+'/mes</b><span>)</span></div>';
  if(r.recargoST>0) h+='<div class="inm-live-line inm-live-sub"><span>Incluye un recargo de interés de</span><b>'+String(Math.round(r.recargoST*100)/100).replace('.',',')+' puntos</b></div>';
  return h;
}
// Lo mismo para el Bausparvertrag: ahorro mensual y su duración, y luego el préstamo (o solo el préstamo si no hay ahorro).
function inmuebleLiveEstHTML(){
  var r=_inmLiveEst; if(!r||!(r.capitalPrestamo>0||r.cuotaAhorro>0)) return '';
  var h='';
  if(r.cuotaAhorro>0) h+='<div class="inm-live-line"><span>Ahorro mensual</span><b>'+eur(r.cuotaAhorro)+'/mes</b><span>durante</span><b>'+inmuebleAniosUnos(r.mesesAhorro)+'</b></div>';
  if(r.capitalPrestamo>0){
    if(r.noAmortiza) h+='<div class="inm-live-line"><span>Con este pago el préstamo no se amortiza en menos de 100 años.</span></div>';
    else h+='<div class="inm-live-line'+(r.cuotaAhorro>0?' inm-live-next':'')+'"><span>'+(r.cuotaAhorro>0?'Después, préstamo':'Pago mensual del cliente')+'</span><b>'+eur(r.cuotaPrestamo)+'/mes</b><span>durante</span><b>'+inmuebleAniosUnos(r.mesesPrestamo)+'</b></div>';
  }
  // Aviso suave (sin cifras) cuando el ahorro se alarga mucho: suele ser un pago de ahorro fijado sin querer. Solo en Comprar.
  if(!_inmLiveEstRefi&&r.cuotaAhorro>0&&r.mesesAhorro>120) h+='<div class="inm-live-warn" role="status">Con este pago el ahorro tarda mucho: confirma que es lo que buscas.</div>';
  if(r.cuotaAhorro>0&&r.sonderAhorro>0) h+='<div class="inm-live-line inm-live-sub"><span>Más un pago extra anual de</span><b>'+eur(r.sonderAhorro)+'/año</b><span>en el ahorro</span></div>';
  if(r.capitalPrestamo>0&&r.sondertilgung>0) h+='<div class="inm-live-line inm-live-sub"><span>Más un pago extra anual de</span><b>'+eur(r.sondertilgung)+'/año</b><span>en el préstamo</span></div>';
  return h;
}
function inmuebleUpdateLiveBanco(){
  var el=document.getElementById('inm-live-banco')||document.getElementById('inm-live-refiBanco'); if(el) el.innerHTML=inmuebleLiveBancoHTML();
  var ee=document.querySelector('.inm-live-est'); if(ee) ee.innerHTML=inmuebleLiveEstHTML();
}

// Bloque "¿Cuál es el caso de tu cliente?": cuatro escenarios de la tarifa Bauspar. Va en el paso ②, encima de las tarjetas.
function inmuebleEscenariosHTML(opt,cfg,bausparsumme,elegido){
  var bsCard=(cfg.bausparsumme>0)?Math.min(cfg.bausparsumme,bausparsumme||cfg.bausparsumme):(bausparsumme||0);
  // Un caso está «elegido» si fue el último que se pulsó y los datos siguen siendo los que ese caso fija (si se edita a mano, deja de estarlo).
  var on=function(esc){ if(elegido!==esc) return false; var pt=inmuebleEscenarioBauspar(esc,bsCard); return Object.keys(pt).every(function(k){ return Number(cfg[k])===Number(pt[k]); }); };
  var btn=function(esc,texto){ var sel=on(esc); return '<button type="button" data-inm-escenario="'+esc+'" data-inm-cardopt="'+opt+'" data-inm-bsum="'+bsCard+'" aria-pressed="'+(sel?'true':'false')+'"'+(sel?' class="on"':'')+'>'+(sel?'✓ Elegido · ':'')+texto+'</button>'; };
  var camSel=function(esc){ return on(esc)?' inm-cam-sel':''; };
  // Tarjetas de caminos (etapa 3): la de Comprar pronto va primero, porque es la que más explica la financiación puente.
  var cards=
    '<div class="inm-cam inm-cam-b'+camSel('intermedio')+camSel('comprar')+'"><h5>Comprar pronto</h5>'+
      '<p><b>Cómo funciona:</b> la Bausparkasse te adelanta el dinero hoy. Mientras tanto pagas intereses y construyes tu ahorro.</p>'+
      '<p><b>Ventaja:</b> vives en tu vivienda desde ya.</p>'+
      '<p><b>Condición:</b> sujeto a aprobación del crédito y garantías.</p>'+
      '<p class="inm-cam-q">¿Ya tiene el 40 % ahorrado?</p>'+
      btn('intermedio','Sí: Crédito intermedio')+btn('comprar','No: prefinanciación')+'</div>'+
    '<div class="inm-cam inm-cam-a'+camSel('ahorrar')+'"><h5>Ahorrar y esperar</h5>'+
      '<p><b>Cómo funciona:</b> ahorras cada mes. Cuando el contrato se asigna, recibes el préstamo Bauspar.</p>'+
      '<p><b>Ventaja:</b> la opción con menos intereses.</p>'+
      '<p><b>Condición:</b> hay que esperar a la asignación, que es estimada y no está garantizada.</p>'+
      btn('ahorrar','Elegir: ahorrar y esperar')+'</div>'+
    '<div class="inm-cam inm-cam-c'+camSel('financiado')+'"><h5>Con el ahorro financiado</h5>'+
      '<p><b>Cómo funciona:</b> también se presta el ahorro mínimo, así que el contrato es mayor de lo que necesitas.</p>'+
      '<p><b>Ventaja:</b> no hace falta tener ahorro previo.</p>'+
      '<p><b>Condición:</b> tiene costes adicionales. El cálculo de esta opción todavía es aproximado.</p>'+
      btn('financiado','Elegir: con el ahorro financiado')+'</div>';
  return '<div class="inm-escenarios"><span class="inm-escenarios-tit">¿Cuál es el caso de tu cliente?'+ayudaIcono('escenarios')+'</span>'+
    '<div class="inm-cams">'+cards+'</div>'+
    '<p class="inm-eff-note"><span>Tipo del préstamo para esta suma: '+String(tarifaTipoBauspar(bsCard)).replace('.',',')+' %. Las condiciones de la tarifa están pendientes de confirmar con Badenia. «Con el ahorro financiado» da hoy las mismas cifras que el crédito intermedio: el coste de financiar el 40 % del ahorro se ve aparte, en la fila «Ahorro financiado» de la tabla «¿Cuánto aporta de golpe?».</span></p></div>';
}
// Situación de la futura propietaria: estado federal y uso. El estado (Bundesland) fija la Grunderwerbsteuer; la ciudad no cambia el impuesto.
// Tasas por estado: tabla de la Finanzverwaltung de Brandeburgo (finanzamt.brandenburg.de, Grunderwerbsteuer, consultada el 04.12.2026).
// Es una fuente oficial, pero de un solo Land que compara a todos: confirmar cada tasa con la ley de su Land (⟦PENDIENTE⟧).
// Thüringen (5,0) se infiere de la tabla; Bayern no trae fecha. El % de gastos no cambia solo: la tasa es solo el impuesto.
var INM_ESTADOS=[['BW','Baden-Württemberg'],['BY','Baviera'],['BE','Berlín'],['BB','Brandeburgo'],['HB','Bremen'],['HH','Hamburgo'],['HE','Hesse'],['MV','Mecklemburgo-Pomerania Occidental'],['NI','Baja Sajonia'],['NW','Renania del Norte-Westfalia'],['RP','Renania-Palatinado'],['SL','Sarre'],['SN','Sajonia'],['ST','Sajonia-Anhalt'],['SH','Schleswig-Holstein'],['TH','Turingia']];
var INM_GRUNDERWERB={BW:5,BY:3.5,BE:6,BB:6.5,HB:5,HH:5.5,HE:6,MV:6,NI:5,NW:6.5,RP:5,SL:6.5,SN:5.5,ST:5,SH:6.5,TH:5};
// Sugerencias para lo que el cliente aún no sabe, calculadas del precio (orientativas: no son datos del cliente ni cifras oficiales).
function inmuebleSugerencias(inm){
  var precio=Math.max(0,inm.precio||0), cuota=0;
  try{ cuota=calcInmuebleOption(inmuebleFin(inm),inm.banco).cuotaPrestamo||0; }catch(err){ cuota=0; }
  return {
    capital: Math.round(precio*0.2/1000)*1000,            // 20 % del precio como aportación propia habitual
    ahorro: Math.round(precio*0.002),                     // 2 ‰ del contrato al mes (el ejemplo de Badenia usa 6 ‰ de cuota; el ahorro de la tarifa ronda 4 ‰)
    gastos: 10,                                           // punto medio del rango típico 7–12 %
    ingreso: Math.ceil(cuota/0.35/100)*100               // ingreso neto para que la cuota no pase del 35 %
  };
}
// Preguntas que un cliente responde para su proyecto. Si no sabe la respuesta, la sugerencia sale al lado y se pulsa para usarla.
function inmuebleSituacionHTML(inm){
  var est=inm.estadoFederal||'', tasa=(est&&INM_GRUNDERWERB[est]!=null)?INM_GRUNDERWERB[est]:null;
  var sug=inmuebleSugerencias(inm), est2=(inm.estrategia==='b')?inm.b:inm.a, uso=(inm.usoPropio!==false);
  var opts='<option value="">Elige el estado…</option>'+INM_ESTADOS.map(function(p){ var tp=INM_GRUNDERWERB[p[0]]; return '<option value="'+p[0]+'"'+(est===p[0]?' selected':'')+'>'+esc(p[1])+(tp!=null?' · '+String(tp).replace('.',',')+' %':'')+'</option>'; }).join('');
  var nota=!est?'':(tasa!=null
    ?'<p class="inm-eff-note"><span>Impuesto de transmisiones (Grunderwerbsteuer) de este estado: '+String(tasa).replace('.',',')+' %. Fuente: Finanzamt Brandenburg, tabla de todos los Länder (consulta 04.12.2026); conviene confirmarla con la ley de este Land. El % de gastos total (notaría, registro, agencia) no cambia solo.</span></p>'
    :'<p class="inm-eff-note"><span>Impuesto de transmisiones (Grunderwerbsteuer) de este estado: pendiente de verificar con fuente oficial. El % de gastos no cambia solo.</span></p>');
  var dcl=inm.desdeCliente||{}, partes=[];
  if(dcl.capital>0) partes.push('dinero propio '+eur(dcl.capital)+' (ahorro líquido —cuenta y Tagesgeld— menos 6 meses de gastos como reserva)');
  if(dcl.ingreso>0) partes.push('ingresos netos del hogar '+eur(dcl.ingreso)+'/mes');
  var notaAna=partes.length?'<p class="inm-eff-note"><span>Traído del análisis financiero del cliente: '+partes.join('; ')+'. Puedes cambiarlo; si no lo tocas, se actualiza con el análisis.</span></p>':'';
  function fila(pregunta, dato, sugKey, sugVal, sugTxt, unidad){
    var tiene=(dato>0);
    return '<div class="inm-q-row"><div class="inm-q-preg">'+pregunta+'</div>'+
      '<div class="inm-q-dato">'+(tiene?'<b>'+(unidad.indexOf('€')>=0?esc(eur(dato))+unidad.replace(' €',''):esc(String(dato).replace('.',','))+unidad)+'</b>':'<span class="inm-eff-hint">sin dato</span>')+'</div>'+
      (tiene?'':'<div class="inm-q-sug"><span>Sugerido: '+esc(sugTxt)+'</span> <button type="button" data-inm-sugerir="'+sugKey+'" data-inm-valor="'+sugVal+'">usar</button></div>')+
      '</div>';
  }
  return '<div class="inm-situ"><span class="inm-escenarios-tit">Datos del proyecto del cliente</span>'+
    '<label class="inm-f"><span>¿En qué estado federal (Bundesland) está la vivienda?</span><select class="inm-inp" id="inm-estado">'+opts+'</select></label>'+nota+
    '<div class="inm-f"><span>¿La vivienda es para vivir ustedes mismos?</span><div class="inm-quick">'+
      '<button type="button" data-inm-uso="1" aria-pressed="'+(uso?'true':'false')+'">Sí, para vivir</button>'+
      '<button type="button" data-inm-uso="0" aria-pressed="'+(uso?'false':'true')+'">No: alquilar o invertir</button></div></div>'+
    notaAna+
    (uso?'':'<p class="inm-eff-note"><span>Las cifras son las mismas. Los impuestos (por ejemplo, lo que se puede deducir en la declaración si se alquila) no están incluidos: pendiente de verificar con un asesor fiscal.</span></p>')+
    fila('¿Cuánto puede aportar al firmar (dinero propio)?', inm.capitalPropio, 'capital', sug.capital, eur(sug.capital)+' (20 % del precio)', ' €')+
    fila('¿Cuánto puede ahorrar cada mes en el Bausparvertrag?', est2.pagoAhorro, 'ahorro', sug.ahorro, eur(sug.ahorro)+'/mes (2 ‰ del contrato)', ' €/mes')+
    fila('¿Cuánto ingresa al mes su hogar (neto)?', inm.ingresoNeto, 'ingreso', sug.ingreso, eur(sug.ingreso)+'/mes (cuota ≤ 35 %)', ' €/mes')+
    fila('¿Cuánto cuestan los gastos de compra (% del precio)?', inm.gastosPct, 'gastos', sug.gastos, sug.gastos+' % (7–12 % típico)', ' %')+
    '<p class="inm-eff-note"><span>Las sugerencias son orientativas: confírmalas con el cliente. No son datos oficiales.</span></p></div>';
}
// «¿Cuánto aporta de golpe?»: cuatro casos para quien compra hoy con Bausparvertrag. Aporta una parte del 40 % de ahorro de una vez
// (todo, la mitad, una cuarta parte o nada) y el resto lo ahorra al mes (2 ‰ del contrato). Solo rellena campos que ya existen
// (aportación inicial, ahorro al mes, interés del puente) con el mismo mecanismo que los escenarios; no cambia ningún cálculo.
var INM_CASOS_APORTE=[{k:'todo',f:1,t:'Todo el 40 %'},{k:'mitad',f:0.5,t:'La mitad'},{k:'cuarto',f:0.25,t:'Una cuarta parte'},{k:'nada',f:0,t:'Solo los costes'}];
var INM_CASOS_AHORRO_PERMIL=2;
function inmuebleCasoAporte(k,bausparsumme){
  var s=Math.max(0,bausparsumme||0), T=INM_TARIFA_BAUSPAR, caso=null;
  INM_CASOS_APORTE.forEach(function(c){ if(c.k===k) caso=c; });
  if(!caso) return {};
  if(caso.f===1) return inmuebleEscenarioBauspar('intermedio',s);
  return Object.assign(inmuebleEscenarioBauspar('comprar',s),{aportacionInicial:Math.round(s*T.pct/100*caso.f), pagoAhorro:Math.round(s*INM_CASOS_AHORRO_PERMIL/1000)});
}
function inmuebleCasosAporteHTML(opt,cfg,bausparsumme,tasaFin){
  var bs=(cfg.bausparsumme>0)?Math.min(cfg.bausparsumme,bausparsumme||cfg.bausparsumme):(bausparsumme||0);
  if(!(bs>0)) return '';
  var com=(cfg.comision>=0?cfg.comision:INM_TARIFA_BAUSPAR.comision)/100*bs;
  var filas=INM_CASOS_APORTE.map(function(c){
    var p=inmuebleCasoAporte(c.k,bs), r=calcInmuebleOption(bs,Object.assign({},cfg,p));
    var meses=r.mesesAhorro||0, puenteMes=bs*(p.interesPuente||0)/1200, puente=inmuebleCostePuente(bs,p.interesPuente||0,meses);
    var activo=(Math.round(cfg.aportacionInicial||0)===p.aportacionInicial && Math.round(cfg.pagoAhorro||0)===p.pagoAhorro);
    return '<tr'+(activo?' class="on"':'')+'><td><button type="button" data-inm-caso="'+c.k+'" data-inm-cardopt="'+opt+'" data-inm-bsum="'+bs+'" aria-pressed="'+(activo?'true':'false')+'">'+c.t+'</button><span class="inm-caso-eur">'+eur(p.aportacionInicial)+'</span></td>'+
      '<td>'+eur(p.aportacionInicial+com)+'</td><td>'+inmuebleAnios(meses)+'</td><td>'+eur(puenteMes+p.pagoAhorro)+'</td><td>'+eur(puente)+'</td><td>'+inmuebleAnios(meses+(r.mesesPrestamo||0))+'</td></tr>'+
      // Panel grande de este caso (se abre a petición; puede haber varios abiertos a la vez). Mismos números que la fila, en cuatro pasos.
      (function(){
        var ahorroC=bs*(cfg.pct>=0?cfg.pct:INM_TARIFA_BAUSPAR.pct)/100, li=function(cuando,txt){ return '<li><b>'+cuando+'</b><span>'+txt+'</span></li>'; };
        return '<tr class="inm-caso-camino"><td colspan="6"><details><summary>Ver el camino de «'+esc(c.t)+'» paso a paso</summary><ol class="inm-caso-pasos">'+
          li('Hoy · firmas y compras','Pones '+eur(p.aportacionInicial+com)+' ('+eur(p.aportacionInicial)+' de aportación + '+eur(com)+' de comisión). Una financiación inicial paga la vivienda.')+
          li('Durante '+inmuebleAnios(meses)+' · esperas la asignación','Pagas ≈ '+eur(puenteMes+p.pagoAhorro)+' al mes ('+eur(puenteMes)+' de intereses'+(p.pagoAhorro>0?' + '+eur(p.pagoAhorro)+' de ahorro':'')+'). Intereses del puente en total: '+eur(puente)+'.')+
          li('Se asigna tu contrato','Contrato de '+eur(bs)+': ahorro de '+eur(ahorroC)+' más préstamo Bauspar de '+eur(bs-ahorroC)+'. El préstamo sustituye a la financiación inicial.')+
          li('Después · '+inmuebleAnios(r.mesesPrestamo||0)+' pagando tu préstamo','Pagas '+eur(r.cuotaPrestamo||0)+' al mes. Desde hoy, '+inmuebleAnios(meses+(r.mesesPrestamo||0))+' en total.')+
          '</ol><p class="inm-eff-note"><span>Estimación: la asignación no está garantizada y la compra está sujeta a la aprobación del crédito.</span></p></details></td></tr>';
      })();
  }).join('');
  // Quinto caso: el 40 % del ahorro también se financia (0 € propios salvo la comisión). Supuesto del modelo, por confirmar con Badenia:
  // se pide prestado a un tipo de banco, solo intereses hasta la asignación, y el ahorro del contrato lo devuelve al asignarse.
  // Misma espera y mismo préstamo Bauspar que «Todo el 40 %»; añade los intereses de esa financiación. No toca el cálculo del Bausparvertrag.
  (function(){
    var tf=Math.max(0,tasaFin||0), pT=inmuebleCasoAporte('todo',bs), rT=calcInmuebleOption(bs,Object.assign({},cfg,pT)), mT=rT.mesesAhorro||0;
    var ahorroF=bs*(cfg.pct>=0?cfg.pct:INM_TARIFA_BAUSPAR.pct)/100, finMes=ahorroF*tf/1200, finTot=finMes*mT, puenteMesT=bs*(pT.interesPuente||0)/1200, puenteT=inmuebleCostePuente(bs,pT.interesPuente||0,mT);
    var li=function(cuando,txt){ return '<li><b>'+cuando+'</b><span>'+txt+'</span></li>'; };
    filas+='<tr class="inm-caso-fin"><td><span class="inm-caso-lab">Ahorro financiado</span><span class="inm-caso-eur">0 € propios</span></td>'+
      '<td>'+eur(com)+'</td><td>'+inmuebleAnios(mT)+'</td><td>'+eur(puenteMesT+finMes)+'</td><td>'+eur(puenteT+finTot)+'</td><td>'+inmuebleAnios(mT+(rT.mesesPrestamo||0))+'</td></tr>'+
      '<tr class="inm-caso-camino"><td colspan="6"><details><summary>Ver el camino de «Ahorro financiado» paso a paso</summary><ol class="inm-caso-pasos">'+
        li('Hoy · firmas y compras','Pones solo la comisión de apertura ('+eur(com)+'). Una financiación inicial paga la vivienda y otra financia el ahorro mínimo del contrato ('+eur(ahorroF)+').')+
        li('Durante '+inmuebleAnios(mT)+' · esperas la asignación','Pagas ≈ '+eur(puenteMesT+finMes)+' al mes: '+eur(puenteMesT)+' de intereses de la financiación inicial + '+eur(finMes)+' de intereses de financiar el ahorro (al '+String(tf).replace('.',',')+' %). Intereses en total: '+eur(puenteT+finTot)+'.')+
        li('Se asigna tu contrato','El ahorro del contrato ('+eur(ahorroF)+') devuelve la financiación del ahorro. Queda el préstamo Bauspar de '+eur(bs-ahorroF)+', que sustituye a la financiación inicial.')+
        li('Después · '+inmuebleAnios(rT.mesesPrestamo||0)+' pagando tu préstamo','Pagas '+eur(rT.cuotaPrestamo||0)+' al mes. Desde hoy, '+inmuebleAnios(mT+(rT.mesesPrestamo||0))+' en total.')+
      '</ol><p class="inm-eff-note"><span>Supuesto por confirmar con Badenia: el ahorro se financia a un tipo de banco (el del banco directo de esta herramienta, '+String(tf).replace('.',',')+' %), solo intereses hasta la asignación. La asignación no está garantizada.</span></p></details></td></tr>';
  })();
  return '<div class="inm-casos"><span class="inm-escenarios-tit">¿Cuánto aporta de golpe?'+ayudaIcono('aporte')+'</span>'+
    '<p class="inm-eff-note"><span>Si compra hoy, cuanto más aporta al firmar, menos espera y menos intereses paga mientras tanto. Lo que no aporta de golpe, lo ahorra al mes (2 ‰ del contrato: '+eur(Math.round(bs*INM_CASOS_AHORRO_PERMIL/1000))+'). Los costes de apertura ('+String(cfg.comision>=0?cfg.comision:INM_TARIFA_BAUSPAR.comision).replace('.',',')+' %: '+eur(com)+') se suman al primer pago.</span></p>'+
    '<div class="inm-casos-scroll"><table class="inm-casos-tabla"><thead><tr><th>Aporta de golpe</th><th>Dinero el primer día</th><th>Espera</th><th>Al mes mientras espera</th><th>Intereses del puente</th><th>Total hasta terminar</th></tr></thead><tbody>'+filas+'</tbody></table></div>'+
    '<p class="inm-eff-note"><span>Con esta herramienta la comisión no se descuenta del saldo del contrato; en una Modellrechnung de Badenia sí, y la espera sería algo mayor. El tipo del puente es un supuesto. La asignación es estimada y no está garantizada.</span></p></div>';
}
function inmuebleOptionCard(opt,title,cfg,note,bausparsumme,inmCtx){
  var basic='', advanced='';
  var withAhorro=(opt==='a'||opt==='b'||opt==='refiA'||opt==='refiB');
  var withAnios=(opt==='a'||opt==='b');
  if(opt==='refiA'||opt==='refiB'){
    // El ritmo de ahorro mensual es de lo primero que el cliente quiere ajustar (puede no llegar a la cuota calculada y
    // compensarlo con Sondertilgung), así que va visible también en modo simple.
    basic+=inmuebleOptField(opt,'pagoAhorro','Ahorro al mes hasta refinanciar',cfg.pagoAhorro||0,'50','€/mes','min="0"');
    basic+=inmuebleOptField(opt,'aportacionInicial','Pago inicial (opcional)',cfg.aportacionInicial||0,'1000','€','min="0"');
    advanced+=inmuebleOptField(opt,'pagoPrestamo','Cuota al mes (automática si está a cero)',cfg.pagoPrestamo||0,'50','€/mes','min="0"');
  }
  if(withAnios){
    basic+=inmuebleOptField(opt,'pagoAhorro','Ahorro al mes',cfg.pagoAhorro||0,'50','€/mes','min="0"');
    var bsCard=(cfg.bausparsumme>0)?Math.min(cfg.bausparsumme,bausparsumme||cfg.bausparsumme):(bausparsumme||0), ahorroTarifa=Math.round(bsCard*0.004);
    if(ahorroTarifa>0) basic+='<div class="inm-quick"><button type="button" data-inm-quickfield="pagoAhorro" data-inm-quickval="'+ahorroTarifa+'"><span>Aportación de referencia para este contrato</span> <b>'+eur(ahorroTarifa)+'/mes</b></button></div>'+
      '<p class="inm-eff-note"><span>Con el ahorro habitual de la tarifa (unos cuatro por mil del contrato al mes), la asignación suele tardar unos ocho o nueve años. El mínimo de unos tres años y medio exige ahorrar mucho más o ingresar casi todo de golpe.</span></p>';
    basic+=inmuebleOptField(opt,'aportacionInicial','Pago inicial (opcional)',cfg.aportacionInicial||0,'1000','€','min="0"');
    basic+=inmuebleInteresPuenteHTML(opt,cfg);
    basic+=inmuebleOptField(opt,'bausparsumme','Importe del contrato',cfg.bausparsumme||0,'5000','€','min="0"');
    advanced+=inmuebleOptField(opt,'pagoPrestamo','Cuota al mes (automática si está a cero)',cfg.pagoPrestamo||0,'50','€/mes','min="0"');
  }
  if(withAhorro){
    basic+='<div class="inm-adv">'+inmuebleOptField(opt,'pct','% ahorrado',cfg.pct,'1','%','min="0" max="100"');
    if(withAnios) basic+=inmuebleOptField(opt,'anios','Años de ahorro (mínimo '+String(BAUSPAR_MIN_ANIOS).replace('.',',')+')',cfg.anios,'0.1','años','min="3.6" max="40"');
    // Lo básico que se ve sin abrir "Opciones avanzadas": cuánto dura el ahorro (mínimo real,
    // normalmente 3,5 años) y cuánto dura el préstamo — este último SÍ lo elige el cliente, así
    // que va aquí, no escondido. Por debajo se sigue guardando como Tilgungsbeitrag fijo en ‰;
    // ver bausparPlazoActual() y el manejador de data-inm-plazo más abajo.
    basic+='<label class="inm-f"><span>Plazo del préstamo</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" data-inm-opt="'+opt+'" data-inm-plazo="1" value="'+bausparPlazoActual(bausparsumme,cfg)+'" step="any" min="1" max="40"><span class="inm-suf">años</span></span></label></div>';
    advanced+=inmuebleOptField(opt,'sonderAhorro','Pago extra al año (opcional)',cfg.sonderAhorro||0,'500','€/año','min="0"');
    advanced+=inmuebleOptField(opt,'interesAhorro','Interés del ahorro',cfg.interesAhorro,'0.01','%','min="0" max="20"');
    // Aviso: el Guthabenzins de un Bausparvertrag ronda el 0,05 %; más de 0,5 % suele ser el interés del préstamo escrito en el campo equivocado.
    advanced+='<div class="inm-warn inm-warn-ahorro"'+((cfg.interesAhorro>0.5)?'':' hidden')+'><span>Un interés del ahorro superior al 0,5 % es poco habitual en un Bausparvertrag.</span> <span>¿Lo has confundido con el interés del préstamo?</span><div class="inm-quick"><span>Valor habitual</span><button type="button" data-inm-quickfield="interesAhorro" data-inm-quickval="0.05">0,05 %</button></div></div>';
  }
  basic+=(withAhorro?'<div class="inm-adv">':'')+inmuebleOptField(opt,'interesPrestamo','Interés del préstamo',cfg.interesPrestamo,'0.01','%','min="0" max="20"')+(withAhorro?'</div>':'');
  if(opt==='banco'||opt==='refiBanco'){
    basic+=inmuebleQuickButtons('interesPrestamo',[2,3,4,4.2,5],'%');
    // Plazo y Zinsbindung del banco, a la vista: es lo primero que se ajusta con el cliente ("¿a 30 años?"). El plazo se guarda como la
    // Tilgung inicial equivalente (ver tilgungParaPlazo) y se mantiene al cambiar el interés mientras no se toque la Tilgung a mano.
    basic+='<label class="inm-f"><span>Plazo del préstamo</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" data-inm-opt="'+opt+'" data-inm-bankplazo="1" value="'+bancoPlazoActual(cfg)+'" step="any" min="5" max="40"><span class="inm-suf">años</span></span></label>';
    basic+=inmuebleOptField(opt,'zinsbindung','Años con tipo fijo',cfg.zinsbindung,'1','años','min="1" max="40"','zinsbindung');
    if(opt==='banco') advanced+=inmuebleOptField(opt,'tipoRenovacion','Interés después del tipo fijo',cfg.tipoRenovacion||0,'0.1','%','min="0" max="20"');
  }
  basic+=inmuebleOptField(opt,'sondertilgung','Pago extra al año para terminar antes (opcional)',cfg.sondertilgung||0,'500','€/año','min="0"');
  if(opt==='banco'&&inmCtx&&inmCtx.modo==='refi') basic+='';
  else if(opt==='banco'||opt==='refiBanco') basic+='<div class="inm-live" id="inm-live-'+opt+'"><!--INMLIVE--></div>';
  else basic+='<div class="inm-live inm-live-est"><!--INMLIVEEST--></div>';
  // La Tilgung/Tilgungsbeitrag salió de "Opciones avanzadas" a pedido explícito — el valor por
  // defecto (el mismo que ya traía cada campo) sigue usándose en el cálculo tal cual, solo que
  // ya no se ve ni se puede tocar desde aquí; confundía más de lo que ayudaba a explicar.
  if(opt==='banco'||opt==='refiBanco') advanced+=inmuebleOptField(opt,'recargoST','Recargo por pagos extra',cfg.recargoST||0,'0.05','puntos','min="0" max="5"');
  advanced+=inmuebleOptField(opt,'topeST','Límite de pagos extra',cfg.topeST||0,'0.5','% del préstamo','min="0" max="100"');
  advanced+=inmuebleOptField(opt,'comision','Comisión de apertura',cfg.comision,'0.1','%','min="0" max="10"');
  if((opt==='banco'&&!(inmCtx&&inmCtx.modo==='refi'))||opt==='refiBanco'){
    advanced+='<label class="inm-f"><span>Líneas de la gráfica (opcional)</span><span class="inm-inp-wrap"><input type="text" class="inm-inp" id="inm-curva-tipos" inputmode="decimal" value="'+esc(((inmCtx&&inmCtx.curvaCuotas&&inmCtx.curvaCuotas[inmuebleCurvaModo(inmCtx)])||[]).map(function(x){ return String(x).replace('.',','); }).join('; '))+'" placeholder="automáticas"></span></label>';
  }
  if(opt==='banco'){
    advanced+=inmuebleOptField(opt,'marcaAnios','Línea dorada (opcional)',cfg.marcaAnios==null?10:cfg.marcaAnios,'1','años','min="0" max="40"');
  }
  if(opt==='banco'||opt==='refiBanco'){
    advanced+=inmuebleOptField(opt,'pagoPre','Cuota durante el tipo fijo (automática si está a cero)',cfg.pagoPre||0,'50','€/mes','min="0"');
  }
  return '<div class="inm-card" data-inm-card="'+opt+'"><h4>'+esc(title)+'</h4>'+(note?'<p class="inm-note inm-adv">'+esc(note)+'</p>':'')+basic+
    '<details class="inm-advanced inm-adv"><summary>Más opciones</summary>'+advanced+'</details></div>';
}

// 'Comprar y refinanciar' es el modo refi con inm.refi.compraNueva (ver inmuebleSyncCompraRefi en calc.js).
function inmuebleModoClave(inm){ return (inm.modo==='refi')?(inm.refi.compraNueva?'comb':'refi'):'compra'; }
function inmuebleModeToggle(modo){
  return '<div class="inm-mode" role="tablist" aria-label="Modo del proyecto inmobiliario">'+
    ['compra:Comprar','comb:Comprar y refinanciar','refi:Refinanciar'].map(function(p){var a=p.split(':');var on=(a[0]===modo);return '<button type="button" data-inm-mode="'+a[0]+'"'+(on?' class="active"':'')+' aria-pressed="'+(on?'true':'false')+'">'+a[1]+'</button>';}).join('')+
  '</div>';
}

// Nombre único para cada estrategia, usado en el selector, la tarjeta de entrada y la de
// resultado — antes decían "clásica"/"acelerada" en unos sitios y el % en otros, y la propia
// "acelerada" tenía MÁS años que la "clásica" (5 contra 3,5): confundía porque el nombre
// prometía velocidad que el dato no cumplía. El % ahorrado es lo único que de verdad define
// cada estrategia — los años son solo un dato editable, no una promesa del nombre.
// En Comprar, cada estrategia tiene su propio cfg.anios (editable). En Refinanciar, refi.a/refi.b
// no tienen "anios" propio — los años de ahorro son los que quedan hasta la fecha de
// refinanciación, calculados aparte — así que aquí se puede forzar con aniosOverride en vez de
// leer un campo que en refi simplemente no existe (por eso salía "undefined años").
// Con letra («Opción A · 40% ahorro») para que dos opciones con el mismo % de ahorro no se llamen igual en el selector y en las tarjetas.
function inmuebleEstNombre(cfg,letra){
  return (letra?'Opción '+letra+' · ':'')+(cfg.pct||0)+'% ahorro';
}

// Una sola estrategia Bausparvertrag a la vez frente al banco (no las dos fusionadas): deja
// sitio a la tarjeta para la línea de tiempo y el resto de detalle.
function inmuebleStrategyToggle(activeKey,opts){
  return '<div class="inm-strategy" role="tablist" aria-label="Estrategia Bausparvertrag a comparar">'+
    opts.map(function(o){var on=(o.key===activeKey);return '<button type="button" data-inm-strategy="'+o.key+'"'+(on?' class="active"':'')+' aria-pressed="'+(on?'true':'false')+'">'+esc(o.label)+'</button>';}).join('')+
  '</div>';
}

function inmuebleRefiCurrentCard(refi){
  return '<div class="inm-card"><h4>Tu crédito actual</h4><p class="inm-note">Cuéntanos del crédito que el cliente ya tiene.</p>'+
    inmuebleOptField('refiActual','importeOriginal','¿Cuánto pidió prestado originalmente?',refi.importeOriginal,'1000','€','min="0"')+
    inmuebleOptField('refiActual','interesOriginal','¿Qué tasa de interés le dieron?',refi.interesOriginal,'0.01','%','min="0" max="20"')+
    inmuebleOptField('refiActual','plazoOriginal','¿A cuántos años lo pidió?',refi.plazoOriginal,'1','años','min="1" max="40"')+
    '<div class="inm-adv">'+inmuebleOptField('refiActual','cuotaActual','Cuota mensual actual (0 = calculada)',refi.cuotaActual||0,'50','€/mes','min="0"')+
    inmuebleOptField('refiActual','saldoHoy','Saldo pendiente hoy (0 = calculado)',refi.saldoHoy||0,'1000','€','min="0"')+'</div>'+
    '<label class="inm-f"><span>¿Cuándo empezó el crédito?</span><input type="date" class="inm-inp" id="inm-refi-fecha-inicio" value="'+esc(refi.fechaInicio||'')+'"></label>'+
    '<label class="inm-f inm-adv"><span>¿Cuándo planea refinanciar?</span><input type="date" class="inm-inp" id="inm-refi-fecha-objetivo" value="'+esc(refi.fechaRefi||'')+'"></label>'+
    '<div id="inm-refi-saldo-wrap">'+inmuebleRefiSaldoHTML(refi)+'</div>'+
  '</div>';
}

function inmuebleRefiSaldoHTML(refi){
  var rem=calcRefiRemaining(refi);
  var fr=fechaRefiEfectiva(refi);
  var mesesHastaRefi=mesesEntreFechas(todayISO(),fr);
  var saldoAtRefi=saldoEnFecha(refi,fr);
  return '<div class="ws-field"><span class="k">Saldo pendiente hoy</span><span class="v">'+eur(rem.saldoPendiente)+'</span></div>'+
    '<div class="ws-field"><span class="k">Años hasta refinanciar</span><span class="v">'+inmuebleAnios(mesesHastaRefi)+'</span></div>'+
    '<div class="ws-field"><span class="k">Saldo estimado en esa fecha</span><span class="v">'+eur(saldoAtRefi)+'</span></div>';
}

// La barra de tiempo, no solo el número: el mismo objetivo que la comparación de precio —
// que el cliente lo vea de un vistazo, sin tener que leer las cifras. "risk" marca el banco
// directo porque su certeza de tipo durante TODO el plazo es el caso favorable, no lo habitual
// (ver aviso de Zinsbindung/Anschlussfinanzierung en la cabecera del bloque).
// esperaMeses: en Refinanciar, los meses que aún quedan pagando el crédito ACTUAL antes de que
// arranque siquiera la nueva opción — sin sumarlos aquí, la barra y el total "hasta terminar de
// pagar" contradecían a la frase de cabecera (inmuebleFraseRefi), que sí los cuenta.
function inmuebleTimeRow(r,maxMeses,isBanco,esperaMeses){
  esperaMeses=esperaMeses||0;
  // Refinanciar con ahorro en paralelo (Badenia): el ahorro corre DURANTE la espera, no después, así que el total desde hoy es espera + préstamo.
  var ahorroParalelo=(esperaMeses>0&&(r.mesesTotal-r.mesesPrestamo)>0);
  var totalConEspera=inmuebleMesesDesdeHoy(r,esperaMeses);
  var pctWidth=maxMeses>0?Math.max(4,Math.round(totalConEspera/maxMeses*100)):0;
  var detalle=(r.mesesAhorro>0)
    ?(inmuebleAnios(r.mesesAhorro)+' de ahorro + '+inmuebleAnios(r.mesesPrestamo)+' de préstamo')
    :(inmuebleAnios(r.mesesPrestamo)+' de préstamo');
  if(ahorroParalelo) detalle=inmuebleAnios(esperaMeses)+' de espera, con ahorro en paralelo + '+inmuebleAnios(r.mesesPrestamo)+' de préstamo';
  else if(esperaMeses>0) detalle=inmuebleAnios(esperaMeses)+' de espera + '+detalle;
  return '<div class="inm-time"><div class="inm-time-lab"><span>Tiempo total hasta terminar de pagar</span><b>'+inmuebleAnios(totalConEspera)+'</b></div>'+
    '<div class="inm-time-bar inm-detalle'+(isBanco?' risk':'')+'"><span style="width:'+pctWidth+'%"></span></div>'+
    '<div class="inm-time-lab inm-detalle"><span>'+detalle+'</span></div></div>';
}

// Cuántos años del plazo del préstamo tienen el tipo REALMENTE fijado. En un Bausparvertrag
// es todo el plazo: el tipo se pacta hoy con la Bausparkasse para toda la Darlehensphase (así lo
// dice el propio Lernskript: "Zinssicherungskonto... sichert langfristig niedrige Zinsen"). En un
// banco directo, tal como se modela aquí con una cuota constante todo el plazo, solo está
// fijado durante la Zinsbindung que el asesor indique — el resto es el caso favorable, no
// lo habitual: pasada la Zinsbindung, el saldo (Restschuld) se refinancia al tipo que haya
// entonces (Anschlussfinanzierung), y la cuota puede subir.
function inmuebleCertRow(r,zinsbindungAnios,isBanco){
  var totalAnios=r.mesesPrestamo/12;
  var certAnios=isBanco?Math.min(zinsbindungAnios||0,totalAnios):totalAnios;
  var pctCert=totalAnios>0?Math.max(0,Math.min(100,Math.round(certAnios/totalAnios*100))):100;
  var nota=isBanco
    ?(pctCert>=100
      ?'El tipo fijo indicado cubre todo el plazo del préstamo — caso favorable, confírmalo con la oferta real del banco.'
      :'Al terminar el tipo fijo, el saldo pendiente se renueva al tipo que haya en ese momento — la cuota puede subir.')
    :'Tipo pactado hoy con la Bausparkasse para toda la fase de préstamo, no depende del mercado en ese momento.';
  return '<div class="inm-cert inm-detalle"><div class="inm-cert-lab"><span>Tipo fijado</span><b>'+inmuebleAnios(certAnios*12)+' de '+inmuebleAnios(totalAnios*12)+'</b></div>'+
    '<div class="inm-cert-bar"><span class="cert" style="width:'+pctCert+'%"></span><span class="uncert" style="width:'+(100-pctCert)+'%"></span></div>'+
    '<div class="inm-cert-note">'+nota+'</div></div>';
}

// extra (opcional): {zuteilung: mes de la Zuteilung, ahorro:{hasta:mes, total:€, base:'precio'|'banco'}} — marca el ahorro acumulado (zona
// sombreada entre la línea de arriba y la del Bausparvertrag hasta la Zuteilung) y dibuja la línea de la Zuteilung.
function inmuebleCurvaSVG(precio,ptsEst,ptsBanco,mesesAhorroEst,mesesZinsbindung,extra){
  var W=600,H=246,padL=44,padR=10,padT=34,padB=24;
  var maxMeses=Math.max(ptsEst[ptsEst.length-1].meses,ptsBanco[ptsBanco.length-1].meses,1);
  var escAct=(extra&&extra.escenarios||[]).filter(function(e){ return e.activo; });
  escAct.forEach(function(e){ maxMeses=Math.max(maxMeses,e.pts[e.pts.length-1].meses); });
  var maxY=Math.max(precio,1);
  var colorBanco='var(--gold-deep)';
  function px(m){ return padL+(m/maxMeses)*(W-padL-padR); }
  function py(v){ return padT+(1-(v/maxY))*(H-padT-padB); }
  function path(pts){ return pts.map(function(p,i){ return (i===0?'M':'L')+px(p.meses).toFixed(1)+','+py(p.pendiente).toFixed(1); }).join(' '); }
  var valorEn=inmuebleValorEn;
  var gridY=[0,0.25,0.5,0.75,1].map(function(f){
    var v=maxY*f, yy=py(v);
    return '<line x1="'+padL+'" y1="'+yy.toFixed(1)+'" x2="'+(W-padR)+'" y2="'+yy.toFixed(1)+'" stroke="var(--line-soft)" stroke-width="1"/>'+
      '<text x="'+(padL-6)+'" y="'+(yy+3).toFixed(1)+'" font-size="9" fill="var(--faint)" text-anchor="end">'+Math.round(v/1000)+'k</text>';
  }).join('');
  var maxAnios=Math.ceil(maxMeses/12), stepAnios=maxAnios<=10?2:(maxAnios<=20?5:10), gridX='';
  for(var a=0;a<=maxAnios;a+=stepAnios){
    var xx=px(a*12);
    gridX+='<line x1="'+xx.toFixed(1)+'" y1="'+padT+'" x2="'+xx.toFixed(1)+'" y2="'+(H-padB)+'" stroke="var(--line-soft)" stroke-width="1"/>'+
      '<text x="'+xx.toFixed(1)+'" y="'+(H-padB+13)+'" font-size="9" fill="var(--faint)" text-anchor="middle">'+a+'</text>';
  }
  gridX+='<text x="2" y="10" font-size="9" fill="var(--muted)">miles de €</text><text x="'+(W-padR)+'" y="'+(H-2)+'" font-size="9" fill="var(--muted)" text-anchor="end">años</text>';
  var marca=(mesesAhorroEst>0 && mesesAhorroEst<maxMeses && mesesAhorroEst!==mesesZinsbindung)?'<line x1="'+px(mesesAhorroEst).toFixed(1)+'" y1="'+padT+'" x2="'+px(mesesAhorroEst).toFixed(1)+'" y2="'+(H-padB)+'" stroke="var(--gold)" stroke-width="1" stroke-dasharray="3,3"/>':'';
  // Marca aparte (distinto color/trazo que la Zuteilung) para la Zinsbindung del banco directo —
  // el momento real en que un banco tradicional obliga a refinanciar (Anschlussfinanzierung),
  // no cuando termina de pagarse el Bausparvertrag. Sin esto, esa fecha solo aparecía como texto
  // más abajo, y en el gráfico no había forma de "verla" comparada contra ambas curvas.
  var marcaZins=(mesesZinsbindung>0 && mesesZinsbindung<maxMeses)
    ?'<line x1="'+px(mesesZinsbindung).toFixed(1)+'" y1="'+padT+'" x2="'+px(mesesZinsbindung).toFixed(1)+'" y2="'+(H-padB)+'" stroke="var(--navy-2)" stroke-width="1" stroke-dasharray="2,4"/>'+
      '<text x="'+px(mesesZinsbindung).toFixed(1)+'" y="'+(padT-5).toFixed(1)+'" font-size="9" font-weight="700" fill="var(--navy-2)" text-anchor="middle" stroke="var(--surface)" stroke-width="3" paint-order="stroke" stroke-linejoin="round">Fin del tipo fijo</text>'
    :'';
  // Franja "ya lo tienes pagado": desde que el Bausparvertrag llega a cero hasta el final del
  // banco, el hueco entre las dos líneas es la ventaja ya conseguida — se sombrea en dorado
  // suave bajo la curva del banco, no se resalta la del banco como si fuera el problema.
  var finEst=ptsEst[ptsEst.length-1].meses, area='', callout='';
  if(finEst<maxMeses-1){
    var yBase=py(0);
    var poly=[px(finEst).toFixed(1)+','+yBase.toFixed(1)];
    ptsBanco.filter(function(p){return p.meses>=finEst;}).forEach(function(p){ poly.push(px(p.meses).toFixed(1)+','+py(p.pendiente).toFixed(1)); });
    poly.push(px(maxMeses).toFixed(1)+','+yBase.toFixed(1));
    area='<polygon points="'+poly.join(' ')+'" fill="var(--gold)" fill-opacity="0.13"/>';
    var yBancoAhi=valorEn(ptsBanco,finEst);
    callout='<circle cx="'+px(finEst).toFixed(1)+'" cy="'+yBase.toFixed(1)+'" r="3.5" fill="var(--navy)"/>'+
      '<text x="'+px(finEst).toFixed(1)+'" y="'+(yBase-8).toFixed(1)+'" font-size="10" font-weight="700" fill="var(--navy)" text-anchor="middle" stroke="var(--surface)" stroke-width="3" paint-order="stroke" stroke-linejoin="round">Pagado ('+inmuebleAnios(finEst)+')</text>'+
      '<circle class="inm-detalle" cx="'+px(finEst).toFixed(1)+'" cy="'+py(yBancoAhi).toFixed(1)+'" r="3.5" fill="'+colorBanco+'"/>'+
      // eur() usa Intl.NumberFormat, que en es-ES separa el número del símbolo con un espacio
      // de NO separación (U+00A0) — un .replace(' €','') con espacio normal no lo detecta y
      // dejaba el símbolo duplicado ("112.356 € € aún"). \s sí cubre el NBSP.
      '<text class="inm-detalle" x="'+px(finEst).toFixed(1)+'" y="'+(py(yBancoAhi)-8).toFixed(1)+'" font-size="10" font-weight="700" fill="var(--gold-text,#7d611c)" text-anchor="middle" stroke="var(--surface)" stroke-width="3" paint-order="stroke" stroke-linejoin="round">'+eur(yBancoAhi).replace(/\s*€/,'')+' € aún</text>';
  }
  var ahorroArea='', zuteil='';
  if(extra && extra.ahorro && extra.ahorro.hasta>0 && extra.ahorro.total>0){
    var hA=extra.ahorro.hasta, poly2=[];
    if(extra.ahorro.bruta&&ptsEst.ahorro){
      // Deuda bruta: el ahorro es un activo aparte y se dibuja desde el eje, no como hueco entre dos líneas de deuda.
      poly2.push(px(0).toFixed(1)+','+py(0).toFixed(1));
      ptsEst.filter(function(p){return p.meses<=hA;}).forEach(function(p){ poly2.push(px(p.meses).toFixed(1)+','+py(ptsEst.ahorro(p.meses)).toFixed(1)); });
      poly2.push(px(hA).toFixed(1)+','+py(ptsEst.ahorro(hA)).toFixed(1));
      poly2.push(px(hA).toFixed(1)+','+py(0).toFixed(1));
    } else if(extra.ahorro.base==='banco'){
      ptsBanco.filter(function(p){return p.meses<=hA;}).forEach(function(p){ poly2.push(px(p.meses).toFixed(1)+','+py(p.pendiente).toFixed(1)); });
      poly2.push(px(hA).toFixed(1)+','+py(valorEn(ptsBanco,hA)).toFixed(1));
      poly2.push(px(hA).toFixed(1)+','+py(valorEn(ptsEst,hA)).toFixed(1));
      ptsEst.filter(function(p){return p.meses<hA;}).reverse().forEach(function(p){ poly2.push(px(p.meses).toFixed(1)+','+py(p.pendiente).toFixed(1)); });
    } else {
      poly2.push(px(0).toFixed(1)+','+py(precio).toFixed(1));
      ptsEst.filter(function(p){return p.meses<=hA;}).forEach(function(p){ poly2.push(px(p.meses).toFixed(1)+','+py(p.pendiente).toFixed(1)); });
      poly2.push(px(hA).toFixed(1)+','+py(valorEn(ptsEst,hA)).toFixed(1));
      poly2.push(px(hA).toFixed(1)+','+py(precio).toFixed(1));
    }
    ahorroArea='<polygon points="'+poly2.join(' ')+'" fill="var(--navy)" fill-opacity="0.10"/>'+
      '<text x="'+(px(hA)-9).toFixed(1)+'" y="'+((extra.ahorro.bruta&&ptsEst.ahorro)?(py(ptsEst.ahorro(hA))-6):(py(valorEn(ptsEst,hA))+16)).toFixed(1)+'" font-size="10" font-weight="700" fill="var(--navy)" text-anchor="end" stroke="var(--surface)" stroke-width="3" paint-order="stroke" stroke-linejoin="round">Ahorrado</text>';
  }
  if(extra && extra.zuteilung>0 && extra.zuteilung<maxMeses){
    var zx=px(extra.zuteilung).toFixed(1);
    zuteil='<line x1="'+zx+'" y1="'+padT+'" x2="'+zx+'" y2="'+(H-padB)+'" stroke="var(--navy)" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="4,3"/>'+
      '<circle cx="'+zx+'" cy="'+py(valorEn(ptsEst,extra.zuteilung)).toFixed(1)+'" r="3.5" fill="var(--navy)"/>'+
      // Con los años la etiqueta es larga: si la línea cae cerca del eje, se escribe hacia la derecha para no tapar las cifras del eje.
      '<text x="'+(zx<padL+60?(+zx+5):zx)+'" y="'+(padT-5)+'" font-size="9" font-weight="700" fill="var(--navy)" text-anchor="'+(zx<padL+60?'start':'middle')+'" stroke="var(--surface)" stroke-width="3" paint-order="stroke" stroke-linejoin="round">Asignación ('+inmuebleAnios(extra.zuteilung)+')</text>';
    // La etiqueta de la Zinsbindung baja una fila si cae pegada a la de la Zuteilung.
    if(marcaZins && Math.abs(px(mesesZinsbindung)-px(extra.zuteilung))<(px(extra.zuteilung)<padL+60?155:100)) marcaZins=marcaZins.replace('y="'+(padT-5).toFixed(1)+'"','y="'+(padT-17).toFixed(1)+'"');
  }
  var escLineas=escAct.map(function(e){
    var fin=e.pts[e.pts.length-1];
    return '<path d="'+path(e.pts)+'" fill="none" stroke="'+e.color+'" stroke-width="1.8" stroke-dasharray="5,3"/>'+
      '<text x="'+(px(fin.meses)-2).toFixed(1)+'" y="'+(py(0)-6).toFixed(1)+'" font-size="9" font-weight="700" fill="'+e.color+'" text-anchor="end">'+(e.lab||eur(e.r))+'</text>';
  }).join('');
  var descGraf='Cuánto queda por pagar, comparado en el tiempo. La línea azul termina en '+inmuebleAnios(ptsEst[ptsEst.length-1].meses)+'; la dorada, en '+inmuebleAnios(ptsBanco[ptsBanco.length-1].meses)+'.';
  return '<svg viewBox="0 0 '+W+' '+H+'" class="inm-curve-svg" role="img" aria-label="'+esc(descGraf)+'">'+
    area+ahorroArea+gridY+gridX+marca+marcaZins+zuteil+escLineas+
    '<path d="'+path(ptsBanco)+'" fill="none" stroke="'+colorBanco+'" stroke-width="2.5"/>'+
    '<path d="'+path(ptsEst)+'" fill="none" stroke="var(--navy)" stroke-width="2.5"/>'+
    callout+
    '</svg>';
}

// Selector de qué cuota se varía en la gráfica (banco o Bausparvertrag) y botones discretos para encender/apagar cada línea
// (el tooltip da la duración total de ese caso).
function inmuebleCurvaChips(escen,modo){
  var sel='<span class="inm-curve-modo" role="group" aria-label="Qué cuota se compara">'+[['bauspar','Ahorro del Bauspar'],['banco','Banco'],['plazo','Plazo del Bauspar']].map(function(m){
    return '<button type="button" class="inm-modo'+(m[0]===modo?' on':'')+'" data-curva-modo="'+m[0]+'" aria-pressed="'+(m[0]===modo?'true':'false')+'">'+m[1]+'</button>';
  }).join('')+'</span>';
  return '<div class="inm-curve-chips" role="group" aria-label="Otras cuotas mensuales">'+sel+(escen.length?'<span>Otras opciones</span>':'')+escen.map(function(e){
    return '<button type="button" class="inm-chip'+(e.activo?'':' off')+'" data-curva-tipo="'+e.r+'" aria-pressed="'+(e.activo?'true':'false')+'" style="--c:'+e.color+'"'+(e.cuota>0?' title="Préstamo a '+e.r+' años"':(e.meses>0?' title="Duración total: '+inmuebleAniosUnos(e.meses)+'"':''))+'><i></i>'+e.etq+' · '+eur(modo==='plazo'?e.cuota:e.r)+'/mes</button>';
  }).join('')+'</div>';
}
// Cuadro de hitos: en cada fecha, lo que QUEDA POR PAGAR con el banco y con el Bausparvertrag (las mismas cifras que las líneas de la gráfica).
// No se muestra la cifra ahorrada (en la gráfica solo la zona sombreada "Ahorrado"): una cantidad grande a la vista asusta al cliente.
function inmuebleHitosHTML(rows,nombreBaus,zFin){
  if(!rows.length) return '';
  var hayPost=false;
  var body=rows.map(function(r){
    var post=(zFin>0&&r.m>zFin&&r.banco>0.5); if(post) hayPost=true;
    return '<tr><td>'+r.n+'</td><td>'+inmuebleAnios(r.m)+'<small>'+inmuebleMesAnio(r.m)+'</small></td><td>'+eur(r.banco)+(post?'*':'')+'</td><td>'+eur(r.baus)+'</td></tr>';
  }).join('');
  return '<h6 class="inm-hitos-tit inm-detalle">Cuánto queda por pagar en cada hito</h6><table class="inm-tabla inm-hitos inm-detalle"><thead><tr><th>Hito</th><th>Cuándo</th><th>Banco</th><th>'+nombreBaus+'</th></tr></thead><tbody>'+body+'</tbody></table>'+
    (hayPost?'<p class="inm-curve-note inm-detalle"><span>* Al terminar el tipo fijo el banco renueva la financiación al tipo de ese momento: la cifra supone que el tipo no cambia.</span></p>':'');
}

// Titulares de la comparación. Antes decían "ahorras X € y terminas N años antes", pero esa cifra
// compara pagos mensuales distintos (p. ej. 1.979 €/mes durante el ahorro frente a 917 €/mes
// del banco) y años en los que el cliente aún no es propietario — presentarla como un ahorro
// induce a error. Ahora cada titular dice la diferencia de intereses y comisiones como lo que
// es (nominal), el pago mensual de cada camino y qué NO incluye. Cada variable va en su propio
// <b> para que el texto estático de alrededor siga siendo un nodo traducible por separado.
function inmuebleFraseRefi(d){
  // Cada frase en su <span>: si dos frases compartieran nodo de texto, el traductor no encontraría ninguna de las dos en el diccionario.
  var h=d.comb?'<span>Comprando con el banco pagas <b>'+eur(d.cuotaCompra)+'/mes</b> hasta refinanciar.</span> <span>Después, con el banco pagarás <b>'+eur(d.cuotaBanco)+'/mes</b>.</span>'
    :'<span>Con el banco pagarás <b>'+eur(d.cuotaBanco)+'/mes</b> tras refinanciar.</span>';
  h+=(d.cuotaAhorro>0)
    ?' <span>Con la opción Badenia, mientras esperas pagas además <b>'+eur(d.cuotaAhorro)+'/mes</b> de ahorro y después <b>'+eur(d.cuotaEst)+'/mes</b>.</span>'+
      (d.cuotaCompra>0?' <span>En total, hasta refinanciar:</span> <b>'+eur(d.cuotaCompra+d.cuotaAhorro)+'/mes</b> <span>(crédito + ahorro).</span>':'')
    :' <span>Con la opción Badenia pagarás <b>'+eur(d.cuotaEst)+'/mes</b> tras refinanciar.</span>';
  h+=(inmuebleAnios(d.mesesBanco)===inmuebleAnios(d.mesesEst))
    ?' <span>Duración total:</span> <b>'+inmuebleAniosUnos(d.mesesBanco)+'</b> <span>con las dos opciones.</span>'
    :' <span>Duración total: con el banco,</span> <b>'+inmuebleAniosUnos(d.mesesBanco)+'</b><span>; con la opción Badenia,</span> <b>'+inmuebleAniosUnos(d.mesesEst)+'</b>.';
  if(d.bancoParcial) h+=' <span>El tipo de la opción Badenia queda fijado todo el plazo; el del banco, solo una parte.</span>';
  return '<div class="inm-headline">'+h+'<div class="inm-headline-sub">No incluye alquiler, revalorización, impuestos ni lo que rendiría tu ahorro en otra parte.</div></div>';
}

function inmuebleFraseComprar(rEst,rk,igual,custom,puente,ext){
  var h, sub; ext=ext||{cuota:0,interes:0};
  var costeEst=rEst.interesTotalPrestamo+rEst.comision-rEst.interesGanadoAhorro+(ext.interes||0);
  if(igual){
    h='<span>'+(custom?'Con un pago mensual del banco de':'Con el mismo pago mensual de')+' <b>'+eur(rk.cuotaPrestamo)+'/mes</b>, el banco termina en <b>'+inmuebleAnios(inmuebleMesesDesdeHoy(rk,0))+'</b> y paga <b>'+eur(rk.interesTotalPrestamo+rk.comision)+'</b> de intereses y comisiones; el Bausparvertrag termina en <b>'+inmuebleAnios(inmuebleMesesDesdeHoy(rEst,0))+'</b> y paga <b>'+eur(costeEst)+'</b>';
    // Comprar hoy (puente): eres propietario desde el día 0 y el Bausparvertrag suma los intereses del puente; el alquiler de equilibrio
    // solo tiene sentido en la compra futura (esperar), donde no hay puente y no se es propietario durante el ahorro.
    var conPuente=(puente>0&&rEst.mesesAhorro>0);
    if(conPuente) h=h.replace('<b>'+eur(costeEst)+'</b>','<b>'+eur(costeEst+puente)+'</b>');
    h+=conPuente?(' en intereses y comisiones, incluidos <b>'+eur(puente)+'</b> de puente hasta la asignación, para comprar hoy.</span>')
      :((rEst.mesesAhorro>0)?(' en intereses y comisiones, pero durante los primeros <b>'+inmuebleAnios(rEst.mesesAhorro)+'</b>, todavía no eres propietario.</span>'):' en intereses y comisiones.</span>');
    // Alquiler de equilibrio: ambos caminos terminan pagando el mismo precio, así que la diferencia
    // de desembolso en efectivo (costeTotal) es solo intereses y comisiones. Durante los meses de
    // ahorro el cliente del Bausparvertrag además sigue pagando su alquiler actual.
    var rentaEq=(rEst.mesesAhorro>0)?(rk.costeTotal-rEst.costeTotal)/rEst.mesesAhorro:null;
    if(conPuente){
      sub='Hipótesis: un banco adelanta la financiación solo con intereses hasta la asignación, que no está garantizada. Si prefieres esperar y comprar al asignarse el contrato, no hay puente, pero no eres propietario durante los primeros <b>'+inmuebleAnios(rEst.mesesAhorro)+'</b>. Sin contar revalorización, impuestos ni el rendimiento del ahorro.';
    } else if(rentaEq!=null && isFinite(rentaEq) && rentaEq>0){
      sub='Si hoy pagas más de <b>'+eur(rentaEq)+'/mes</b> de alquiler, el banco sale más barato en efectivo; si pagas menos, el Bausparvertrag. Sin contar revalorización, impuestos ni el rendimiento del ahorro.';
    } else if(rentaEq!=null && isFinite(rentaEq)){
      sub='El banco sale más barato en efectivo aun sin alquiler. Sin contar revalorización, impuestos ni el rendimiento del ahorro.';
    } else {
      sub='No incluye alquiler, revalorización, impuestos ni lo que rendiría tu ahorro en otra parte.';
    }
  } else {
    // Titular sencillo: cuánto se paga al mes con cada opción y cuánto dura, sin cifras grandes de coste (esas van en las tarjetas y el informe).
    h=(rEst.mesesAhorro>0&&puente>0)
      ?'<span>Con el Bausparvertrag, mientras ahorras, pagas en total</span> <b>'+eur(rEst.cuotaAhorro+puente/rEst.mesesAhorro+ext.cuota)+'/mes</b> <span>'+(ext.cuota>0?'(ahorro + intereses del puente + banco para el resto) y después':'(ahorro + intereses del puente) y después')+'</span> <b>'+eur(rEst.cuotaPrestamo+ext.cuota)+'/mes</b>.'
      :(rEst.mesesAhorro>0)
      ?'<span>Con el Bausparvertrag ahorras <b>'+eur(rEst.cuotaAhorro)+'/mes</b> y después pagas <b>'+eur(rEst.cuotaPrestamo)+'/mes</b>.</span>'
      :'<span>Con el Bausparvertrag pagas <b>'+eur(rEst.cuotaPrestamo)+'/mes</b> desde el principio.</span>';
    h+=' <span>Con el banco pagas <b>'+eur(rk.cuotaPrestamo)+'/mes</b> desde el principio.</span>';
    h+=(inmuebleAnios(inmuebleMesesDesdeHoy(rEst,0))===inmuebleAnios(inmuebleMesesDesdeHoy(rk,0)))
      ?' <span>Duración total:</span> <b>'+inmuebleAniosUnos(inmuebleMesesDesdeHoy(rEst,0))+'</b> <span>con las dos opciones.</span>'
      :' <span>Duración total: con el Bausparvertrag,</span> <b>'+inmuebleAniosUnos(inmuebleMesesDesdeHoy(rEst,0))+'</b><span>; con el banco,</span> <b>'+inmuebleAniosUnos(inmuebleMesesDesdeHoy(rk,0))+'</b>.';
    sub='No incluye alquiler, revalorización, impuestos ni lo que rendiría tu ahorro en otra parte. Con «Mismo pago mensual» comparas en igualdad.';
  }
  return '<div class="inm-headline">'+h+'<div class="inm-headline-sub">'+sub+'</div></div>';
}

// mm/aaaa a N meses desde hoy — numérico a propósito (sin nombres de mes) para que no dependa del
// idioma con el que se dibujó el bloque.
// Modo simple (por defecto) u opciones avanzadas del Proyecto inmobiliario: en simple solo se ven los datos esenciales
// (precio, tipo del banco, opción de Bausparvertrag; en Refinanciar, el crédito actual); fechas, pagos fijos, Sondertilgung y
// el Bausparvertrag detallado quedan automáticos y aparecen al pulsar "Opciones avanzadas". Se recuerda por navegador.
var _inmAdv=false;

try{ _inmAdv=(localStorage.getItem('aoraes_inm_adv')==='1'); }catch(e){}

var _inmInicio='', _presRawPago={};

function inmuebleMesAnio(meses){
  var d=inmuebleInicioDate(_inmInicio); d.setMonth(d.getMonth()+Math.round(meses));
  return ('0'+(d.getMonth()+1)).slice(-2)+'/'+d.getFullYear();
}

function inmuebleCompareToggle(c,efectivo,pagoIgual){
  var hint=(c==='igual')
    ?(efectivo
      ?'El banco paga cada mes lo mismo que la cuota de ahorro del Bausparvertrag, desde el primer día — así se comparan en igualdad.'
      :'El pago mensual del Bausparvertrag no supera al del banco: no hace falta igualarlos.')
    :'Cada opción con sus propios pagos. El Bausparvertrag pide más al mes durante el ahorro; pulsa «Mismo pago mensual» para ver el banco con el mismo esfuerzo mensual.';
  return '<div class="inm-cmp-wrap"><span class="inm-cmp-lab">Cómo comparar</span></div><div class="inm-mode inm-cmp" role="tablist" aria-label="Cómo comparar">'+
    [['real','Cada camino como es'],['igual','Mismo pago mensual']].map(function(p){var on=(p[0]===c);return '<button type="button" data-inm-cmp="'+p[0]+'"'+(on?' class="active"':'')+' aria-pressed="'+(on?'true':'false')+'">'+p[1]+'</button>';}).join('')+
    '</div><p class="inm-eff-note inm-cmp-note">'+hint+'</p>'+
    (c==='igual'?'<label class="inm-f inm-inicio inm-adv"><span>Pago mensual igualado (0 = la cuota de ahorro)</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" id="inm-pago-igual" step="50" min="0" value="'+(pagoIgual||0)+'"><span class="inm-suf">€/mes</span></span></label>'+(pagoIgual>0?'<p class="inm-eff-note inm-adv"><span>Importe escrito a mano. Ponlo en cero para usar la cuota de ahorro calculada.</span></p>':''):'');
}

// Roadmap de Refinanciar y de Comprar y refinanciar: mismas etapas que en Comprar, con la carga total mientras se espera.
function inmuebleRoadmapRefiHTML(o){
  if(o.rEst.noAmortiza||o.rBanco.noAmortiza) return '';
  function pctTxt(v){ return String(Math.round((v||0)*100)/100).replace('.',',')+' %'; }
  function paso(num,tit,cuando,big,sub,cls){
    return '<li class="inm-rm-paso'+(cls?' '+cls:'')+'"><span class="inm-rm-num">'+num+'</span><div class="inm-rm-body"><span class="inm-rm-tit">'+tit+'</span>'+
      '<span class="inm-rm-cuando">'+cuando+'</span><b class="inm-rm-big">'+big+'</b>'+(sub?'<span class="inm-rm-sub">'+sub+'</span>':'')+'</div></li>';
  }
  var m0=o.mesesHastaRefi, rE=o.rEst, rB=o.rBanco, zM=Math.round((o.zinsbindung||0)*12), n=0, e='', b='';
  var finE=inmuebleMesesDesdeHoy(rE,m0), finB=inmuebleMesesDesdeHoy(rB,m0);
  var hoyTit=o.comb?'<span>Compras con el banco</span>':'<span>Sigues con tu crédito</span>';
  e+=paso(++n,o.comb?'<span>Compras con el banco y ahorras</span>':'<span>Sigues con tu crédito y ahorras</span>','<span>Desde hoy,</span> <b>'+inmuebleAnios(m0)+'</b>',eur(o.cuotaActual+rE.cuotaAhorro)+'/mes',rE.cuotaAhorro>0?'<span>crédito + ahorro</span>':'<span>crédito actual</span>');
  e+=paso(++n,'<span>Refinanciación con Badenia</span>','<b>'+inmuebleMesAnio(m0)+'</b> <span>(estimada, no garantizada)</span>',eur(rE.capitalPrestamo),'<span>de préstamo; tu ahorro cubre</span> <b>'+eur(rE.objetivoAhorro)+'</b>');
  if(rE.capitalPrestamo>0) e+=paso(++n,'<span>Pagas el préstamo</span>','<span>Durante</span> <b>'+inmuebleAniosUnos(rE.mesesPrestamo)+'</b>',eur(rE.cuotaPrestamo)+'/mes','<span>tipo fijo del</span> <b>'+pctTxt(o.tipoEst)+'</b> <span>todo el plazo</span>');
  e+=paso(++n,'<span>Vivienda pagada</span>','<b>'+inmuebleMesAnio(finE)+'</b> <span>·</span> <b>'+inmuebleAnios(finE)+'</b>',eur(o.intEst),'<span>de intereses y comisiones desde hoy</span>','inm-rm-fin');
  n=0;
  b+=paso(++n,hoyTit,'<span>Desde hoy,</span> <b>'+inmuebleAnios(m0)+'</b>',eur(o.cuotaActual)+'/mes','<span>sin ahorro aparte</span>');
  b+=paso(++n,'<span>Refinancias con el banco</span>','<b>'+inmuebleMesAnio(m0)+'</b>',eur(rB.cuotaPrestamo)+'/mes','<span>tipo fijo del</span> <b>'+pctTxt(o.tipoBanco)+'</b>'+((zM>0&&zM<rB.mesesPrestamo)?' <span>durante</span> <b>'+inmuebleAnios(zM)+'</b>':''));
  if(zM>0&&zM<rB.mesesPrestamo) b+=paso(++n,'<span>Fin del tipo fijo</span>','<b>'+inmuebleMesAnio(m0+zM)+'</b>',eur(rB.restschuldZinsbindung||0),'<span>aún por pagar: se renueva al tipo que haya entonces</span>','inm-rm-riesgo');
  b+=paso(++n,'<span>Vivienda pagada</span>','<b>'+inmuebleMesAnio(finB)+'</b> <span>·</span> <b>'+inmuebleAnios(finB)+'</b>',eur(o.intBanco)+((zM>0&&zM<rB.mesesPrestamo)?'*':''),'<span>de intereses y comisiones desde hoy</span>','inm-rm-fin');
  return '<div class="inm-curve-card inm-rm"><div class="inm-curve-head"><h5>Tu camino, paso a paso</h5></div>'+
    '<div class="inm-rm-fila"><span class="inm-rm-lab">Badenia</span><ol class="inm-rm-pasos">'+e+'</ol></div>'+
    '<div class="inm-rm-fila inm-rm-banco"><span class="inm-rm-lab">Banco</span><ol class="inm-rm-pasos">'+b+'</ol></div>'+
    (o.intSeguir>0&&!o.comb?'<p class="inm-rm-clave"><span>Si sigues igual, sin refinanciar, pagarías</span> <b>'+eur(o.intSeguir)+'</b> <span>de intereses desde hoy.</span></p>':'')+
    '<p class="inm-curve-note"><span>Cálculo orientativo: no es una oferta.</span>'+((zM>0&&zM<rB.mesesPrestamo)?' <span>* Supone que el banco mantiene el mismo tipo tras el tipo fijo.</span>':'')+'</p></div>';
}
function inmuebleRefiResultsHTML(refi,asParts,inm){
  var comb=!!refi.compraNueva;
  var rem=calcRefiRemaining(refi);
  var fr=fechaRefiEfectiva(refi);
  var mesesHastaRefi=mesesEntreFechas(todayISO(),fr);
  var anosDisponibles=mesesHastaRefi/12;
  var saldoAtRefi=saldoEnFecha(refi,fr);
  var estKey=(refi.estrategia==='refiB')?'refiB':'refiA';
  var estCfg=(estKey==='refiB')?refi.b:refi.a;
  var estTitle='Badenia · '+inmuebleEstNombre(estCfg);
  // Si la fecha de refinanciación cae después de que el crédito original ya se habría
  // terminado de pagar solo, no se sigue pagando cuota en ese tramo — se limita al tiempo
  // que el crédito original realmente sigue vivo.
  var costeMientrasTanto=rem.cuotaOriginal*Math.min(mesesHastaRefi,rem.mesesRestantes);
  var rBanco=_inmLiveBanco=calcInmuebleOption(saldoAtRefi,{pct:0,anios:0,interesAhorro:0,interesPrestamo:refi.banco.interesPrestamo,tilgungInicial:refi.banco.tilgungInicial,comision:refi.banco.comision,zinsbindung:refi.banco.zinsbindung,sondertilgung:refi.banco.sondertilgung,recargoST:refi.banco.recargoST,topeST:refi.banco.topeST,pagoPre:refi.banco.pagoPre});
  _inmLiveEstRefi=true;
  var rEst=_inmLiveEst=calcInmuebleOption(saldoAtRefi,{sinMinimoAhorro:true,pct:estCfg.pct,anios:anosDisponibles,interesAhorro:estCfg.interesAhorro,interesPrestamo:estCfg.interesPrestamo,tilgungsbeitragPerMille:estCfg.tilgungsbeitragPerMille,comision:estCfg.comision,sondertilgung:estCfg.sondertilgung,topeST:estCfg.topeST,sonderAhorro:estCfg.sonderAhorro,aportacionInicial:estCfg.aportacionInicial,pagoAhorro:estCfg.pagoAhorro,pagoPrestamo:estCfg.pagoPrestamo,ahorroPorTiempo:true});
  var costeBancoAbs=costeMientrasTanto+rBanco.costeTotal;
  var costeEstAbs=costeMientrasTanto+rEst.costeTotal;
  var maxMeses=Math.max(inmuebleMesesDesdeHoy(rBanco,mesesHastaRefi),inmuebleMesesDesdeHoy(rEst,mesesHastaRefi),1);
  function baseRow(){
    return '<div class="inm-res-card"><h5>'+(comb?'Compra con el banco, sin refinanciar':'Tu crédito actual')+'</h5>'+
      '<div class="inm-res-line"><span>'+(comb?'Cuota del banco':'Cuota actual')+'</span><b>'+eur(rem.cuotaOriginal)+'/mes</b></div>'+
      '<div class="inm-res-line inm-detalle"><span>Interés restante</span><b>'+eur(rem.interesRestante)+'</b></div>'+
      '<div class="inm-res-line total"><span>'+(comb?'Coste total':'Coste total restante')+'</span><b>'+eur(rem.costeTotalSeguirIgual)+'</b></div>'+
    '</div>';
  }
  function row(title,r,costeAbs,destacar,isBanco){
    var ahorroVs=rem.costeTotalSeguirIgual-costeAbs;
    return '<div class="inm-res-card"><h5>'+esc(title)+'</h5>'+
      (r.cuotaAhorro>0?'<div class="inm-res-line"><span>Tu ahorro cada mes</span><b>'+eur(r.cuotaAhorro)+'/mes</b></div>':'')+
      (r.cuotaAhorro>0&&r.sonderAhorro>0?'<div class="inm-res-line"><span>Pago extra anual al ahorro</span><b>'+eur(r.sonderAhorro)+'/año</b></div>':'')+
      (r.sonderAhorroTope?'<div class="inm-res-line inm-eff-hint"><span>El pago extra se ha recortado: por sí solo cubriría casi todo el ahorro.</span></div>':'')+
      '<div class="inm-res-line"><span>Cuota préstamo</span><b>'+eur(r.cuotaPrestamo)+'/mes</b></div>'+
      ((!isBanco&&r.cuotaAhorro>0&&mesesHastaRefi<BAUSPAR_MIN_MESES)?'<div class="inm-res-warn"><span>Faltan menos de '+String(BAUSPAR_MIN_ANIOS).replace('.',',')+' años hasta la refinanciación: el Bausparvertrag no puede activarse antes.</span> <span>Esta comparación solo es realizable con una fecha de refinanciación posterior.</span></div>':'')+
      (r.noAmortiza?'<div class="inm-res-warn"><span>Con este pago el préstamo no se amortiza en menos de 100 años.</span> <span>Los años y los intereses son solo el tope del cálculo.</span></div>':'')+
      '<div class="inm-res-line inm-detalle"><span>Intereses estimados en total</span><b>'+eur(r.interesTotalPrestamo)+'</b></div>'+
      (r.restschuldZinsbindung!=null?'<div class="inm-res-line'+(r.restschuldZinsbindung>0.5?'':' inm-detalle')+'"><span>Deuda pendiente al terminar el tipo fijo</span><b>'+eur(r.restschuldZinsbindung)+'</b></div>':'')+
      (r.sondertilgung>0?'<div class="inm-res-line inm-detalle"><span>Con un pago extra de '+eur(r.sondertilgung)+'/año, intereses menos</span><b>'+eur(r.ahorroInteresST)+'</b></div><div class="inm-res-line inm-detalle"><span>Y terminas antes</span><b>'+inmuebleAnios(r.mesesAntesST)+'</b></div>':'')+
      (r.topeAplicado?'<div class="inm-res-line inm-eff-hint"><span>Tope aplicado: como máximo '+eur(r.sondertilgung)+'/año</span></div>':'')+
      (r.recargoST>0?'<div class="inm-res-line inm-eff-hint inm-detalle"><span>Con un recargo de interés de</span><b>'+String(Math.round(r.recargoST*100)/100).replace('.',',')+' puntos</b><span>por el pago extra (ya incluido en la cuota y los intereses)</span></div>':'')+
      (r.recargoSuperaAhorro?'<div class="inm-res-warn"><span>El recargo cuesta más de lo que ahorra el pago extra.</span></div>':'')+
      (r.tasaEfectiva!=null?'<div class="inm-res-line inm-eff inm-detalle"><span>Interés efectivo del préstamo<span class="inm-eff-hint"> · nominal '+String(r.tasaNominal).replace('.',',')+'%</span></span><b>'+(r.tasaEfectiva*100).toFixed(2).replace('.',',')+'%</b></div>':'')+
      '<div class="inm-res-line total"><span>Coste total</span><b>'+eur(costeAbs)+'</b></div>'+
      '<div class="inm-res-line save inm-detalle"><span>'+(ahorroVs>=0?'Menos intereses y comisiones que seguir igual':'Más intereses y comisiones que seguir igual')+'</span><b'+(ahorroVs>=0?' class="inm-ahorro"':'')+'>'+eur(Math.abs(ahorroVs))+'</b></div>'+
      inmuebleTimeRow(r,maxMeses,isBanco,mesesHastaRefi)+
      inmuebleCertRow(r,refi.banco.zinsbindung,isBanco)+
    '</div>';
  }
  var ptsBanco=inmuebleCurvaSaldoRefi(rem,refi,mesesHastaRefi,rBanco,refi.banco,false);
  var ptsEst=inmuebleCurvaSaldoRefi(rem,refi,mesesHastaRefi,rEst,estCfg,true);
  var modoR=inmuebleCurvaModo(inm), escen=[];
  var baseR=(modoR==='plazo')?rEst.mesesPrestamo/12:(modoR==='bauspar')?rEst.cuotaAhorro:rBanco.cuotaPrestamo;
  var listaR=inmuebleCurvaCuotas(inm,baseR);
  if(modoR==='banco') listaR=inmuebleCuotasBancoRealistas(listaR,rBanco.capitalPrestamo,(refi.banco.interesPrestamo||0)+inmuebleRecargoST(refi.banco),baseR);
  listaR.forEach(function(c){
    var rrE, ptsE;
    if(modoR!=='banco'){
      var cfgA=(modoR==='plazo')?Object.assign({},estCfg,{tilgungsbeitragPerMille:tilgungsbeitragParaPlazo(saldoAtRefi,rEst.capitalPrestamo,estCfg.interesPrestamo,c)}):Object.assign({},estCfg,{pagoAhorro:c});
      rrE=calcInmuebleOption(saldoAtRefi,{sinMinimoAhorro:true,pct:cfgA.pct,anios:anosDisponibles,interesAhorro:cfgA.interesAhorro,interesPrestamo:cfgA.interesPrestamo,tilgungsbeitragPerMille:cfgA.tilgungsbeitragPerMille,comision:cfgA.comision,sondertilgung:cfgA.sondertilgung,topeST:cfgA.topeST,sonderAhorro:cfgA.sonderAhorro,aportacionInicial:cfgA.aportacionInicial,pagoAhorro:cfgA.pagoAhorro,pagoPrestamo:cfgA.pagoPrestamo,ahorroPorTiempo:true});
      ptsE=inmuebleCurvaSaldoRefi(rem,refi,mesesHastaRefi,rrE,cfgA,true);
    }else{
      var cfgE=Object.assign({},refi.banco,{pagoPre:c});
      rrE=calcInmuebleOption(saldoAtRefi,{pct:0,anios:0,interesAhorro:0,interesPrestamo:refi.banco.interesPrestamo,tilgungInicial:refi.banco.tilgungInicial,comision:refi.banco.comision,zinsbindung:refi.banco.zinsbindung,sondertilgung:refi.banco.sondertilgung,recargoST:refi.banco.recargoST,topeST:refi.banco.topeST,pagoPre:c});
      ptsE=inmuebleCurvaSaldoRefi(rem,refi,mesesHastaRefi,rrE,cfgE,false);
    }
    if(rrE.noAmortiza) return;
    escen.push({r:c,etq:(modoR==='plazo'?(c<baseR):(c>baseR))?'Agresiva':'Pasiva',lab:eur((modoR==='plazo')?rrE.cuotaPrestamo:c),cuota:(modoR==='plazo')?rrE.cuotaPrestamo:0,color:INM_CURVA_COLORES[escen.length],activo:(((inm&&inm.curvaOff)||[]).indexOf(c)<0),meses:inmuebleMesesDesdeHoy(rrE,mesesHastaRefi),pts:ptsE});
  });
  var curvaHead='<div class="inm-curve-card"><div class="inm-curve-head"><h5>Cuánto queda por pagar, año a año</h5>'+
    '<div class="inm-curve-legend"><span><i style="background:var(--navy)"></i>'+esc(estTitle)+'</span><span><i style="background:var(--gold-deep)"></i>Refinanciar con banco · '+eur(rBanco.cuotaPrestamo)+'/mes</span></div></div>'+inmuebleCurvaChips(escen,modoR)+
    inmuebleCurvaSVG(rem.saldoPendiente,ptsEst,ptsBanco,mesesHastaRefi,Math.round((refi.banco.zinsbindung||0)*12)+mesesHastaRefi,{escenarios:escen,zuteilung:(rEst.cuotaAhorro>0?mesesHastaRefi:0),ahorro:{hasta:(rEst.cuotaAhorro>0?mesesHastaRefi:0),total:rEst.objetivoAhorro,base:'banco'}})+
    '<p class="inm-curve-note">La línea de puntos dorada marca la fecha de refinanciación. Hasta entonces, las dos siguen pagando '+(comb?'la hipoteca de la compra':'el crédito actual')+' — en la opción Badenia, el ahorro corre en paralelo y ya descuenta de lo pendiente. La franja sombreada es lo que ya llevas de ventaja una vez terminas de pagar.</p>';
  var hitosH=inmuebleHitosHTML(inmuebleHitosRefi(refi,mesesHastaRefi,rEst,rBanco,ptsEst,ptsBanco),'Badenia',mesesHastaRefi+Math.round((refi.banco.zinsbindung||0)*12));
  var curva=curvaHead+hitosH+'</div>', curvaSolo=curvaHead+'</div>', hitosCard=hitosH?('<div class="inm-curve-card">'+hitosH+'</div>'):'';
  // Tiempo total desde HOY: siempre vía inmuebleMesesDesdeHoy (calc.js), la única fuente de esa suma.
  var totalDesdeHoyEst=inmuebleMesesDesdeHoy(rEst,mesesHastaRefi), totalDesdeHoyBanco=inmuebleMesesDesdeHoy(rBanco,mesesHastaRefi);
  var frase=inmuebleFraseRefi({cuotaBanco:rBanco.cuotaPrestamo,cuotaEst:rEst.cuotaPrestamo,cuotaAhorro:rEst.cuotaAhorro,mesesBanco:totalDesdeHoyBanco,mesesEst:totalDesdeHoyEst,
    bancoParcial:(Math.min((refi.banco.zinsbindung||0)*12,rBanco.mesesPrestamo)<rBanco.mesesPrestamo),comb:comb,cuotaCompra:rem.cuotaOriginal});
  var cardsR='<div class="inm-results">'+baseRow()+row('Refinanciar con banco',rBanco,costeBancoAbs,false,true)+row(estTitle,rEst,costeEstAbs,false,false)+'</div>';
  var capR=inm?inmuebleCapacidadHTML(inm,comb?refi.importeOriginal:saldoAtRefi,(comb?[['Compra con el banco',rem.cuotaOriginal],['Banco + ahorro Badenia',rem.cuotaOriginal+rEst.cuotaAhorro]]:[['Tu crédito actual',rem.cuotaOriginal]]).concat([['Refinanciar con banco',rBanco.cuotaPrestamo],['Badenia · ahorro',rEst.cuotaAhorro],['Badenia · préstamo',rEst.cuotaPrestamo]])):'';
  var roadmapR=inmuebleRoadmapRefiHTML({comb:comb,mesesHastaRefi:mesesHastaRefi,rEst:rEst,rBanco:rBanco,zinsbindung:refi.banco.zinsbindung,cuotaActual:rem.cuotaOriginal,
    tipoEst:estCfg.interesPrestamo,tipoBanco:refi.banco.interesPrestamo,intEst:costeEstAbs-rem.saldoPendiente,intBanco:costeBancoAbs-rem.saldoPendiente,intSeguir:rem.interesRestante});
  return asParts?{roadmap:roadmapR,frase:frase,capacidad:capR,curva:curva,curvaSolo:curvaSolo,hitos:hitosCard,cards:cardsR,rem:rem,fr:fr,rEst:rEst,rBanco:rBanco}:(frase+roadmapR+capR+curva+cardsR);
}

// Roadmap para el cliente (Comprar): cada camino como una fila de etapas con una sola cifra grande por etapa, en vez de la gráfica
// técnica. Bausparvertrag: ahorro (+ puente si se compra hoy) → asignación → préstamo → pagado. Banco: préstamo → fin del tipo fijo
// (deuda que queda) → pagado. Debajo, la deuda que al banco aún le queda cuando el Bausparvertrag ya está pagado.
// Vista simple: la cuota de ahorro que ve el cliente es la que escribe el asesor (la comisión se paga el primer día). null = la del cálculo.
var _inmAhorroMes=null;
function inmuebleRoadmapComprarHTML(precio,rEst,rk,estCfg,puente,zMeses,ptsBanco,x){
  x=x||{}; var bsum=x.bsum||precio, rL=x.rL||null, rLc=rL?rL.cuotaPrestamo:0, renov=x.renov||null;
  if(!(precio>0)||rEst.noAmortiza||rk.noAmortiza||(rL&&rL.noAmortiza)) return '';
  function pctTxt(v){ return String(Math.round((v||0)*100)/100).replace('.',',')+' %'; }
  function paso(num,tit,cuando,big,sub,cls){
    return '<li class="inm-rm-paso'+(cls?' '+cls:'')+'"><span class="inm-rm-num">'+num+'</span><div class="inm-rm-body"><span class="inm-rm-tit">'+tit+'</span>'+
      '<span class="inm-rm-cuando">'+cuando+'</span><b class="inm-rm-big">'+big+'</b>'+(sub?'<span class="inm-rm-sub">'+sub+'</span>':'')+'</div></li>';
  }
  var finE=Math.max(inmuebleMesesDesdeHoy(rEst,0),rL?inmuebleMesesDesdeHoy(rL,0):0), finB=inmuebleMesesDesdeHoy(rk,0), hoy=(puente>0&&rEst.mesesAhorro>0), n=0, e='', b='';
  var intE=rEst.costeTotal-bsum+(hoy?puente:0)+(rL?rL.costeTotal-x.L:0), intB=renov?renov.interes:rk.costeTotal-precio;
  var conBanco=rL?' <span>+ banco para el resto</span>':'';
  if(rEst.mesesAhorro>0){
    e+=paso(++n,hoy?'<span>Compras y ahorras</span>':'<span>Ahorras, aún sin comprar</span>','<span>Desde hoy,</span> <b>'+inmuebleAnios(rEst.mesesAhorro)+'</b>',
      eur(((_inmAhorroMes!=null)?_inmAhorroMes:rEst.cuotaAhorro)+(hoy?puente/rEst.mesesAhorro:0)+rLc)+'/mes',(hoy?'<span>ahorro + intereses del puente</span>':'<span>de ahorro</span>')+conBanco+(rEst.aportacionInicial>0?' <span>· aportación inicial</span> <b>'+eur(rEst.aportacionInicial)+'</b>':''));
    e+=paso(++n,'<span>Asignación del contrato</span>','<b>'+inmuebleMesAnio(rEst.mesesAhorro)+'</b> <span>(estimada, pendiente de Badenia)</span>'+((rEst.mesesObjetivo<rEst.mesesAhorro)?' <span>· ahorro mínimo reunido</span> <b>'+(rEst.mesesObjetivo>0?inmuebleMesAnio(rEst.mesesObjetivo):'desde el inicio')+'</b>':''),
      eur(rEst.objetivoAhorro),'<span>ahorrados, más</span> <b>'+eur(rEst.capitalPrestamo)+'</b> <span>de préstamo</span>');
  }
  if(rEst.capitalPrestamo>0) e+=paso(++n,'<span>Pagas el préstamo</span>','<span>Durante</span> <b>'+inmuebleAniosUnos(rEst.mesesPrestamo)+'</b>',eur(rEst.cuotaPrestamo+rLc)+'/mes','<span>tipo fijo del</span> <b>'+pctTxt(estCfg.interesPrestamo)+'</b> <span>todo el plazo</span>'+conBanco);
  e+=paso(++n,'<span>Vivienda pagada</span>','<b>'+inmuebleMesAnio(finE)+'</b> <span>·</span> <b>'+inmuebleAnios(finE)+'</b>',eur(intE),'<span>de intereses y comisiones en total'+(hoy?', puente incluido':'')+'</span>','inm-rm-fin');
  n=0;
  b+=paso(++n,'<span>Compras con el banco</span>','<span>Desde hoy</span>',eur(rk.cuotaPrestamo)+'/mes',(zMeses>0&&zMeses<finB)?'<span>tipo fijo del</span> <b>'+pctTxt(rk.tasaNominal)+'</b> <span>durante</span> <b>'+inmuebleAnios(zMeses)+'</b>':'<span>tipo fijo del</span> <b>'+pctTxt(rk.tasaNominal)+'</b>');
  if(zMeses>0&&zMeses<finB) b+=paso(++n,'<span>Fin del tipo fijo</span>','<b>'+inmuebleMesAnio(zMeses)+'</b>',eur(rk.restschuldZinsbindung||inmuebleValorEn(ptsBanco,zMeses)),renov?('<span>aún por pagar; con un tipo supuesto del</span> <b>'+pctTxt(renov.tipo)+'</b> <span>la cuota pasa a</span> <b>'+eur(renov.cuota)+'/mes</b>'):'<span>aún por pagar: se renueva al tipo que haya entonces</span>','inm-rm-riesgo');
  b+=paso(++n,'<span>Vivienda pagada</span>','<b>'+inmuebleMesAnio(finB)+'</b> <span>·</span> <b>'+inmuebleAnios(finB)+'</b>',eur(intB)+((zMeses>0&&zMeses<finB&&!renov)?'*':''),'<span>de intereses y comisiones en total</span>','inm-rm-fin');
  var dif=(finE<finB-1)?'<p class="inm-rm-clave"><span>Cuando terminas de pagar el Bausparvertrag</span> <b>('+inmuebleMesAnio(finE)+')</b><span>, con el banco aún deberías</span> <b>'+eur(inmuebleValorEn(ptsBanco,finE))+'</b>.</p>':'';
  if(rL) e='<li class="inm-rm-nota"><span>Bausparvertrag de</span> <b>'+eur(bsum)+'</b> <span>+ banco para el resto:</span> <b>'+eur(x.L)+'</b> <span>con una cuota de</span> <b>'+eur(rLc)+'/mes</b></li>'+e;
  return '<div class="inm-curve-card inm-rm"><div class="inm-curve-head"><h5>Tu camino, paso a paso</h5></div>'+
    '<div class="inm-rm-fila"><span class="inm-rm-lab">Bausparvertrag</span><ol class="inm-rm-pasos">'+e+'</ol></div>'+
    '<div class="inm-rm-fila inm-rm-banco"><span class="inm-rm-lab">Banco directo</span><ol class="inm-rm-pasos">'+b+'</ol></div>'+dif+
    '<p class="inm-curve-note"><span>Cada camino tiene su propia cuota: el Bausparvertrag pide más al mes al principio y termina antes.</span>'+((zMeses>0&&zMeses<finB&&!renov)?' <span>* Supone que el banco mantiene el mismo tipo tras el tipo fijo.</span>':'')+' <span>Cálculo orientativo: no es una oferta.</span></p></div>';
}
// Etapa 4 — «Cómo funciona»: los cuatro momentos del camino elegido. No calcula nada nuevo: usa las cifras de inmuebleResultsHTML (P).
// Si falta un dato, el momento no muestra cifra inventada; el momento de la asignación lleva siempre su aviso de fecha estimada.
function inmuebleMomentosHTML(P){
  var r=P.rEst, rk=P.rk, precio=P.precio, puente=P.puente||0;
  if(!(precio>0)||!r||!(r.mesesAhorro>0)||r.noAmortiza||(rk&&rk.noAmortiza)) return '';
  var cA=(P.ahorroMes!=null)?P.ahorroMes:r.cuotaAhorro, hoy=(puente>0), conAhorro=(cA>0), extra=P.rL?(P.rLc||0):0;
  var finE=Math.max(inmuebleMesesDesdeHoy(r,0),P.rL?inmuebleMesesDesdeHoy(P.rL,0):0);
  var cuotaPre=(r.cuotaPrestamo||0)+extra;
  function mom(n,fase,ico,tit,cuerpo){
    return '<li class="inm-mom" style="--c:var(--fase-'+fase+')"><span class="inm-mom-n">'+n+'</span><b class="inm-mom-tit">'+tit+'</b>'+cuerpo+'</li>';
  }
  function band(fase,txt,val){ return '<div class="inm-mom-band" style="--c:var(--fase-'+fase+')"><span>'+txt+'</span> <b>'+val+'</b></div>'; }
  var prestamo='<p>'+(r.capitalPrestamo>0?'<span>Cuota de</span> <b>'+eur(cuotaPre)+'/mes</b> <span>durante</span> <b>'+inmuebleAniosUnos(r.mesesPrestamo)+'</b>.':'')+'</p>';
  var pagada='<p><span>Vivienda pagada:</span> <b>'+inmuebleMesAnio(finE)+'</b></p>';
  var m1,m2,m3,m4;
  if(hoy){
    var puMes=puente/r.mesesAhorro;
    m1=mom(1,'puente','🔑','Hoy compras tu vivienda',
      '<p>Una financiación inicial te da el dinero para la compra.</p>'+
      '<p class="inm-mom-aviso">Sujeto a aprobación del crédito y garantías.</p>'+
      '<p><span>'+(P.vivienda>precio?'Crédito que se pide:':'Precio:')+'</span> <b>'+eur(precio)+'</b>'+(P.vivienda>precio?' <span>(la vivienda cuesta '+eur(P.vivienda)+')</span>':'')+(r.aportacionInicial>0?' <span>· Aportación inicial:</span> <b>'+eur(r.aportacionInicial)+'</b>':'')+'</p>'+
      (P.comisionEur>0?'<p><span>Costes de apertura del contrato:</span> <b>'+eur(P.comisionEur)+'</b> <span>(se pagan hoy)</span></p>':''));
    m2=mom(2,'puente','🐷','Mientras vives en ella, construyes tu ahorro',
      band('puente','Intereses de la financiación inicial',eur(puMes)+'/mes')+
      (conAhorro
        ? band('ahorro','Ahorro en tu Bauspar',eur(cA)+'/mes')+'<div class="inm-mom-total"><span>Total al mes</span> <b>'+eur(cA+puMes)+'/mes</b></div>'
        : '<p>Solo intereses: aquí no ahorras cada mes.</p>')+
      '<p><span>Durante</span> <b>'+inmuebleAnios(r.mesesAhorro)+'</b>.</p>');
    m3=mom(3,'prestamo','★','Tu contrato llega a la asignación',
      '<p>Cuando el Bauspar te concede el préstamo, ese préstamo paga la financiación inicial.</p>'+
      '<p><span>Fecha estimada:</span> <b>'+inmuebleMesAnio(r.mesesAhorro)+'</b></p>'+
      '<p class="inm-mom-aviso">Fecha estimada. La asignación no está garantizada.</p>');
    m4=mom(4,'prestamo','📉','Pagas tu préstamo hasta terminar',prestamo+pagada);
  } else {
    m1=mom(1,'ahorro','🐷','Ahorras cada mes',
      band('ahorro','Tu ahorro cada mes',eur(cA)+'/mes')+
      '<p><span>Durante</span> <b>'+inmuebleAnios(r.mesesAhorro)+'</b>.</p>');
    m2=mom(2,'prestamo','★','Llega la asignación',
      '<p><span>Fecha estimada:</span> <b>'+inmuebleMesAnio(r.mesesAhorro)+'</b></p>'+
      '<p><span>Ahorro reunido:</span> <b>'+eur(r.objetivoAhorro)+'</b></p>'+
      '<p class="inm-mom-aviso">Fecha estimada. La asignación no está garantizada.</p>');
    m3=mom(3,'prestamo','🏠','Compras tu vivienda','<p><span>Préstamo Bauspar:</span> <b>'+eur(r.capitalPrestamo)+'</b></p>');
    m4=mom(4,'prestamo','📉','Pagas tu préstamo hasta terminar',prestamo+pagada);
  }
  return '<div class="inm-momentos"><h5 class="inm-mom-head">Cómo funciona, en cuatro momentos</h5><ol class="inm-mom-list">'+m1+m2+m3+m4+'</ol></div>';
}
// Suma dos curvas de deuda (Bausparvertrag + préstamo bancario para el resto) en una sola, mes a mes.
function inmuebleSumarCurvas(a,b){
  if(!b) return a;
  var finA=a[a.length-1].meses, finB=b[b.length-1].meses, ms={};
  a.concat(b).forEach(function(p){ ms[p.meses]=1; });
  function va(m){ return m>=finA?0:inmuebleValorEn(a,m); }
  function vb(m){ return m>=finB?0:inmuebleValorEn(b,m); }
  var out=Object.keys(ms).map(Number).sort(function(x,y){return x-y;}).map(function(m){ return {meses:m,pendiente:va(m)+vb(m)}; });
  out.exacto=function(m){ return va(m)+vb(m); }; out.ahorro=a.ahorro;
  return out;
}
// Renovación del banco al terminar el tipo fijo con un tipo supuesto (campo tipoRenovacion; vacío o cero = el mismo tipo):
// se recalcula la cuota sobre la deuda pendiente para el resto del plazo. Intereses = los del tipo fijo + los de después.
function inmuebleBancoRenovacion(rk,cfg,F,zM){
  var t=cfg&&cfg.tipoRenovacion;
  if(!(t>0)||!(zM>0)||!(rk.mesesPrestamo>zM)||rk.noAmortiza||rk.sondertilgung>0) return null;
  var R=balanceTrasMeses(F,rk.tasaNominal,rk.cuotaPrestamo,zM), n2=rk.mesesPrestamo-zM;
  if(!(R>0.5)) return null;
  var c2=annuityQuota(R,t,n2), int1=rk.cuotaPrestamo*zM-(F-R), int2=c2*n2-R;
  return {tipo:t,restschuld:R,cuota:c2,meses:n2,interes:int1+int2+(rk.comision||0)};
}
// Bausparvertrag: aportación inicial y las dos fechas que no hay que confundir — cuándo se reúne el ahorro mínimo (calculable) y
// cuándo se estima la asignación (exige además el tiempo mínimo y la Bewertungszahl de la tarifa, pendiente de confirmar con Badenia).
function inmuebleFechasAhorroHTML(r){
  if(!(r.mesesAhorro>0)) return '';
  var h='';
  if(r.aportacionInicial>0) h+='<div class="inm-res-line"><span>Aportación inicial al firmar</span><b>'+eur(r.aportacionInicial)+'</b></div>';
  h+='<div class="inm-res-line"><span>Ahorro mínimo reunido</span><b>'+(r.mesesObjetivo>0?inmuebleMesAnio(r.mesesObjetivo):'desde el inicio')+'</b></div>';
  h+='<div class="inm-res-line"><span>Asignación estimada (pendiente de confirmar con Badenia)</span><b>'+inmuebleMesAnio(r.mesesAhorro)+'</b></div>';
  if(r.mesesObjetivo<r.mesesAhorro) h+='<div class="inm-res-line inm-eff-hint inm-detalle"><span>Si compras hoy: prefinanciación hasta reunir el ahorro mínimo y crédito intermedio desde ahí hasta la asignación.</span></div>';
  if(r.pagoPedido>0&&r.mesesConPagoPedido>0) h+='<div class="inm-res-line inm-eff-hint"><span>Ahorrando</span> <b>'+eur(r.pagoPedido)+'/mes</b> <span>reunirías el ahorro mínimo en</span> <b>'+inmuebleAniosUnos(r.mesesConPagoPedido)+'</b><span>, pero la asignación no llega antes del tiempo mínimo: basta con</span> <b>'+eur(r.cuotaAhorro)+'/mes</b>.</div>';
  return h;
}
// Frase grande del paso ③: usa las diferencias que ya calcula inmuebleResultsHTML (_inmDif); no calcula nada nuevo.
var _inmDif=null;
function inmuebleFraseResultadoHTML(){
  var d=_inmDif; if(!d) return '';
  if(!d.igual) return '<div class="inm-frase"><span>Las cuotas del banco y del Bauspar son distintas: compara las dos columnas. La diferencia en euros no sirve en este caso.</span></div>';
  var v=(d.puente>0)?d.difPuente:d.dif, eurs=eur(Math.abs(v));
  var txt=(Math.abs(v)<1000)?'Las dos opciones cuestan casi lo mismo en intereses y comisiones.'
    :(v>0?'Con el Bausparvertrag, tu cliente paga <b>'+eurs+'</b> menos en intereses y comisiones que con el banco.'
          :'En este caso, el banco sale <b>'+eurs+'</b> más barato en intereses y comisiones.');
  return '<div class="inm-frase"><span>'+txt+'</span></div>';
}
function inmuebleResultsHTML(precio,inm,asParts){
  _inmInicio=inm.inicio||'';
  var estKey=(inm.estrategia==='b')?'b':'a';
  var estCfg=(estKey==='b')?inm.b:inm.a;
  var estTitle='Bausparvertrag · '+inmuebleEstNombre(estCfg);
  _inmLiveEstRefi=false;
  // Bausparvertrag parcial: el contrato cubre B (≤ F) y un préstamo bancario cubre el resto L = F − B, con las condiciones del banco.
  var bsum=(estCfg.bausparsumme>0)?Math.min(precio,estCfg.bausparsumme):precio, Lresto=Math.max(0,precio-bsum);
  var rEst=_inmLiveEst=calcInmuebleOption(bsum,estCfg), rk0=calcInmuebleOption(precio,inm.banco);
  var zMb=Math.round((inm.banco.zinsbindung||0)*12);
  var rL=(Lresto>0.5)?calcInmuebleOption(Lresto,inm.banco):null, rLc=rL?rL.cuotaPrestamo:0, renovL=rL?inmuebleBancoRenovacion(rL,inm.banco,Lresto,zMb):null;
  var rLint=rL?(renovL?renovL.interes:(rL.costeTotal-Lresto)):0;
  // Mismo pago mensual: el banco paga desde el mes 0 lo mismo que la cuota de ahorro. Solo tiene
  // sentido si esa cuota supera la del banco; si no, se deja como estaba.
  var payEq=(inm.pagoIgual>0)?inm.pagoIgual:(rEst.cuotaAhorro+rLc);
  var igual=(inm.comparar==='igual' && precio>0 && payEq>rk0.cuotaPrestamo+0.5);
  var cfgBanco=inm.banco;
  if(igual) cfgBanco=Object.assign({},inm.banco,{pagoPre:0,tilgungInicial:Math.max(0,payEq*1200/precio-(inm.banco.interesPrestamo||0)-inmuebleRecargoST(inm.banco))});
  var rk=_inmLiveBanco=igual?calcInmuebleOption(precio,cfgBanco):rk0;
  var bancoTitle=igual?'Banco directo · mismo pago mensual':'Banco directo';
  var maxMeses=Math.max(inmuebleMesesDesdeHoy(rEst,0),rL?inmuebleMesesDesdeHoy(rL,0):0,inmuebleMesesDesdeHoy(rk,0),1);
  var renov=igual?null:inmuebleBancoRenovacion(rk,inm.banco,precio,zMb);
  var costeEstComb=rEst.costeTotal+(rL?rL.costeTotal:0);
  var dif=rk.costeTotal-costeEstComb;
  // Comprar HOY con Bausparvertrag exige prefinanciar durante el ahorro (hipótesis: tipo del banco, solo intereses): el banco desembolsa
  // el día 0 y el Bausparvertrag no. Sin ese coste, la comparación favorece al Bausparvertrag de forma artificial.
  var puente=(rEst.mesesAhorro>0&&(rEst.cuotaAhorro>0||rEst.aportacionInicial>0)&&inmuebleRequierePuente(inm))?inmuebleCostePuente(bsum,(estCfg.interesPuente>0)?estCfg.interesPuente:inm.banco.interesPrestamo,rEst.mesesAhorro):0;
  var difPuente=rk.costeTotal-(costeEstComb+puente);
  _inmDif={dif:dif, difPuente:difPuente, puente:puente, igual:igual};
  var rEstV=Object.assign({},rEst,{mesesTotal:Math.max(rEst.mesesTotal,rL?rL.mesesTotal:0)});
  if(rL) rEstV.mesesPrestamo=rEstV.mesesTotal-(rEst.mesesAhorro||0);
  var marcaMeses=Math.round((inm.banco.marcaAnios==null?10:Math.max(0,inm.banco.marcaAnios))*12);
  var nfR=inmuebleNecesidadFondos(inm), costeCompra=nfR.costeTotalCompra||precio, capitalAportado=Math.max(0,costeCompra-precio);
  function row(title,r,isBanco){
    return '<div class="inm-res-card"><h5>'+esc(title)+'</h5>'+
      (r.cuotaAhorro>0?'<div class="inm-res-line"><span>Tu ahorro cada mes</span><b>'+eur(r.cuotaAhorro)+'/mes</b></div>':'')+
      (r.cuotaAhorro>0&&r.sonderAhorro>0?'<div class="inm-res-line"><span>Pago extra anual al ahorro</span><b>'+eur(r.sonderAhorro)+'/año</b></div>':'')+
      (r.sonderAhorroTope?'<div class="inm-res-line inm-eff-hint"><span>El pago extra se ha recortado: por sí solo cubriría casi todo el ahorro.</span></div>':'')+
      '<div class="inm-res-line"><span>Cuota préstamo</span><b>'+eur(r.cuotaPrestamo)+'/mes</b></div>'+
      (!isBanco?inmuebleFechasAhorroHTML(r):'')+
      (!isBanco&&!(r.objetivoAhorro>0)&&r.capitalPrestamo>0?'<div class="inm-res-warn"><span>Un Bausparvertrag exige un ahorro mínimo según la tarifa. Sin ahorro, este cálculo no es válido.</span></div>':'')+
      (r.minAhorroAplicado?'<div class="inm-res-line inm-eff-hint"><span>El Bausparvertrag no se puede activar antes de '+String(BAUSPAR_MIN_ANIOS).replace('.',',')+' años: se usa ese mínimo.</span></div>':'')+
      (r.noAmortiza?'<div class="inm-res-warn"><span>Con este pago el préstamo no se amortiza en menos de 100 años.</span> <span>Los años y los intereses son solo el tope del cálculo.</span></div>':'')+
      '<div class="inm-res-line inm-detalle"><span>Intereses estimados en total</span><b>'+eur(r.interesTotalPrestamo)+'</b></div>'+
      (r.restschuldZinsbindung!=null?'<div class="inm-res-line'+(r.restschuldZinsbindung>0.5?'':' inm-detalle')+'"><span>Deuda pendiente al terminar el tipo fijo</span><b>'+eur(r.restschuldZinsbindung)+'</b></div>':'')+
      (r.sondertilgung>0?'<div class="inm-res-line inm-detalle"><span>Con un pago extra de '+eur(r.sondertilgung)+'/año, intereses menos</span><b>'+eur(r.ahorroInteresST)+'</b></div><div class="inm-res-line inm-detalle"><span>Y terminas antes</span><b>'+inmuebleAnios(r.mesesAntesST)+'</b></div>':'')+
      (r.topeAplicado?'<div class="inm-res-line inm-eff-hint"><span>Tope aplicado: como máximo '+eur(r.sondertilgung)+'/año</span></div>':'')+
      (r.recargoST>0?'<div class="inm-res-line inm-eff-hint inm-detalle"><span>Con un recargo de interés de</span><b>'+String(Math.round(r.recargoST*100)/100).replace('.',',')+' puntos</b><span>por el pago extra (ya incluido en la cuota y los intereses)</span></div>':'')+
      (r.recargoSuperaAhorro?'<div class="inm-res-warn"><span>El recargo cuesta más de lo que ahorra el pago extra.</span></div>':'')+
      (r.tasaEfectiva!=null?'<div class="inm-res-line inm-eff inm-detalle"><span>Interés efectivo del préstamo<span class="inm-eff-hint"> · nominal '+String(r.tasaNominal).replace('.',',')+'%'+(isBanco?'':' · solo la fase de préstamo del Bausparvertrag, sin el puente')+'</span></span><b>'+(r.tasaEfectiva*100).toFixed(2).replace('.',',')+'%</b></div>':'')+
      // Comprar hoy con Bausparvertrag: el coste principal incluye el puente (sin él, el Bausparvertrag parecía más barato de lo que es y
      // el orden 40 % / 50 % se invertía). El coste sin puente solo vale si se espera a la asignación para comprar: va al detalle.
      // Lenguaje llano: lo que cuesta la vivienda (precio + gastos) más lo que cuesta el dinero prestado (intereses y comisiones). Antes
      // «Coste total» era préstamo + intereses, menos que el precio de la vivienda, y confundía.
      (function(){
        var conP=(!isBanco&&puente>0), rv=(isBanco&&renov)?renov:null;
        var intereses=isBanco?(rv?rv.interes:r.costeTotal-precio):(r.costeTotal-bsum+(conP?puente:0)+rLint);
        return (!isBanco&&rL?'<div class="inm-res-line"><span>Préstamo del banco para el resto</span><b>'+eur(Lresto)+'</b></div><div class="inm-res-line"><span>Cuota del banco para el resto</span><b>'+eur(rLc)+'/mes</b></div>':'')+
          (rv?'<div class="inm-res-line"><span>Cuota tras renovar al tipo supuesto</span><b>'+eur(rv.cuota)+'/mes</b></div>':'')+
          (conP?'<div class="inm-res-line"><span>Pago total al mes mientras ahorras (ahorro + intereses del puente'+(rL?' + banco':'')+')*</span><b>'+eur(r.cuotaAhorro+puente/Math.max(1,r.mesesAhorro)+rLc)+'/mes</b></div>':'')+
          '<div class="inm-res-line"><span>Precio + gastos de compra</span><b>'+eur(costeCompra)+'</b></div>'+
          '<div class="inm-res-line"><span>'+(conP?'Intereses y comisiones (puente incluido)*':'Intereses y comisiones')+'</span><b>'+eur(intereses)+'</b></div>'+
          (conP?'<div class="inm-res-line inm-detalle"><span>De ellos, intereses del puente hasta la asignación*</span><b>'+eur(puente)+'</b></div>':'')+
          '<div class="inm-res-line total"><span>Total que pagas por la vivienda</span><b>'+eur(costeCompra+intereses)+'</b></div>'+
          ((capitalAportado>0||(!isBanco&&r.aportacionInicial>0))?'<div class="inm-res-line inm-detalle"><span>De ello, lo pones tú al principio ('+((!isBanco&&r.aportacionInicial>0)?'capital propio + aportación inicial':'capital propio')+')</span><b>'+eur(capitalAportado+(isBanco?0:(r.aportacionInicial||0)))+'</b></div>':'')+
          (conP?'<div class="inm-res-line inm-detalle"><span>Total si esperas a la asignación para comprar (sin puente)</span><b>'+eur(costeCompra+intereses-puente)+'</b></div>':'');
      })()+
      // La comparación en euros solo se publica cuando ambos lados pagan lo mismo al mes (ORDEN 8.5 de la especificación): con pagos
      // distintos el banco queda en su cuota mínima a 30 años y la diferencia es un artefacto, no un ahorro.
      (!isBanco?(igual
        ?'<div class="inm-res-line save inm-detalle"><span>'+(puente>0?(dif>=0?'Menos intereses y comisiones que el banco (comprando al asignarse el contrato)':'Más intereses y comisiones que el banco (comprando al asignarse el contrato)'):(dif>=0?'Menos intereses y comisiones que el banco':'Más intereses y comisiones que el banco'))+'</span><b'+(dif>=0?' class="inm-ahorro"':'')+'>'+eur(Math.abs(dif))+'</b></div>'+
          (puente>0?'<div class="inm-res-line save inm-detalle"><span>'+(difPuente>=0?'Menos intereses y comisiones que el banco si compras hoy':'Más intereses y comisiones que el banco si compras hoy')+'</span><b'+(difPuente>=0?' class="inm-ahorro"':'')+'>'+eur(Math.abs(difPuente))+'</b></div>':'')
        :'<div class="inm-res-line inm-eff-hint"><span>Comparación en euros no disponible: los pagos mensuales de ambas opciones son distintos. Pulsa «Mismo pago mensual» para compararlas en igualdad.</span></div>'):'')+
      (!isBanco&&rEst.mesesAhorro>0&&!inmuebleRequierePuente(inm)?'<div class="inm-res-line inm-eff-hint inm-detalle"><span>Compra futura: se ahorra antes de comprar, así que no hay financiación puente. Hasta entonces no eres propietario.</span></div>':'')+
      (!isBanco&&puente>0&&!(estCfg.interesPuente>0)?'<div class="inm-res-warn"><span>El préstamo puente se calcula de momento con el tipo del banco. Puede tener un interés distinto: consulta el tipo que aplica a tu operación y escríbelo en «Interés del préstamo puente».</span></div>':'')+
      (!isBanco&&puente>0?'<div class="inm-res-line inm-eff-hint"><span>* Hipótesis: para comprar hoy, la Bausparkasse adelanta el importe del contrato y solo se pagan intereses hasta la asignación: prefinanciación mientras se reúne el ahorro mínimo y crédito intermedio desde ahí.</span> <span>Su tipo fijo puede terminar antes de la asignación, y durante ese tipo fijo no se puede amortizar antes sin indemnización.</span> <span>La fecha de asignación es una estimación, no está garantizada.</span></div>':'')+
      inmuebleTimeRow(isBanco?r:rEstV,maxMeses,isBanco)+
      inmuebleCertRow(r,inm.banco.zinsbindung,isBanco)+
      '</div>';
  }
  var brutaE=(rEst.mesesAhorro>0&&inmuebleRequierePuente(inm));   // comprando hoy la deuda durante el ahorro es la del puente, completa
  var ptsEst=inmuebleSumarCurvas(inmuebleCurvaSaldo(bsum,rEst,estCfg,brutaE),rL?inmuebleCurvaSaldo(Lresto,rL,inm.banco):null), ptsBanco=inmuebleCurvaSaldo(precio,rk,cfgBanco);
  var modoC=inmuebleCurvaModo(inm), escen=[];
  var baseC=(modoC==='plazo')?rEst.mesesPrestamo/12:(modoC==='bauspar')?rEst.cuotaAhorro:rk.cuotaPrestamo;
  var listaC=inmuebleCurvaCuotas(inm,baseC);
  if(modoC==='banco') listaC=inmuebleCuotasBancoRealistas(listaC,rk.capitalPrestamo,(cfgBanco.interesPrestamo||0)+inmuebleRecargoST(cfgBanco),baseC);
  listaC.forEach(function(c){
    var cfgE=(modoC==='plazo')?Object.assign({},estCfg,{tilgungsbeitragPerMille:tilgungsbeitragParaPlazo(bsum,rEst.capitalPrestamo,estCfg.interesPrestamo,c)}):(modoC==='bauspar')?Object.assign({},estCfg,{pagoAhorro:c}):Object.assign({},cfgBanco,{pagoPre:c});
    var bE=(modoC==='banco')?precio:bsum, rrE=calcInmuebleOption(bE,cfgE);
    if(rrE.noAmortiza||(modoC!=='banco'&&rrE.mesesAhorro===rEst.mesesAhorro&&rrE.mesesPrestamo===rEst.mesesPrestamo&&rrE.cuotaAhorro===rEst.cuotaAhorro&&rrE.cuotaPrestamo===rEst.cuotaPrestamo)) return;
    escen.push({r:c,etq:(modoC==='plazo'?(c<baseC):(c>baseC))?'Agresiva':'Pasiva',lab:eur((modoC==='plazo')?rrE.cuotaPrestamo:c),cuota:(modoC==='plazo')?rrE.cuotaPrestamo:0,color:INM_CURVA_COLORES[escen.length],activo:((inm.curvaOff||[]).indexOf(c)<0),meses:inmuebleMesesDesdeHoy(rrE,0),pts:(modoC==='banco')?inmuebleCurvaSaldo(precio,rrE,cfgE,brutaE):inmuebleSumarCurvas(inmuebleCurvaSaldo(bsum,rrE,cfgE,brutaE),rL?inmuebleCurvaSaldo(Lresto,rL,inm.banco):null)});
  });
  var curvaHead='<div class="inm-curve-card"><div class="inm-curve-head"><h5>Cuánto queda por pagar, año a año</h5>'+
    '<div class="inm-curve-legend"><span><i style="background:var(--navy)"></i>'+esc(estTitle)+'</span><span><i style="background:var(--gold-deep)"></i>'+esc(bancoTitle)+' · '+eur(rk.cuotaPrestamo)+'/mes</span></div></div>'+inmuebleCurvaChips(escen,modoC)+
    inmuebleCurvaSVG(precio,ptsEst,ptsBanco,marcaMeses,Math.round((inm.banco.zinsbindung||0)*12),{escenarios:escen,zuteilung:rEst.mesesAhorro,ahorro:{hasta:rEst.mesesAhorro,total:rEst.objetivoAhorro,base:'precio',bruta:brutaE}})+
    (rL?'<p class="inm-curve-note"><span>La línea del Bausparvertrag suma el préstamo del banco para el resto.</span></p>':'')+
    '<p class="inm-curve-note">'+((inm.banco.zinsbindung||0)>0?'<span>La línea vertical «Fin del tipo fijo» marca hasta cuándo está fijado el tipo del banco; después hay que renovar la financiación al tipo que haya entonces.</span> ':'')+(inmuebleMesesDesdeHoy(rEstV,0)<inmuebleMesesDesdeHoy(rk,0)-1?'<span>La zona dorada clara es lo que al banco aún le queda por pagar cuando el Bausparvertrag ya está pagado.</span> ':'')+(brutaE?'<span>La línea del Bausparvertrag es deuda bruta: mientras ahorras sigue la financiación puente completa, y el ahorro (zona gris) es un activo aparte que no reduce esa deuda hasta la asignación del contrato.</span>'
    :(rEst.mesesAhorro>0?'Mientras ahorras aún no hay deuda: la línea del Bausparvertrag muestra lo que falta por reunir (el precio menos el ahorro acumulado) y la zona sombreada es ese ahorro.':'La franja sombreada es lo que ya llevas de ventaja una vez terminas de pagar.'))+'</p>';
  var hitosH=inmuebleHitosHTML(inmuebleHitosComprar(bsum,rEstV,rk,ptsEst,ptsBanco,Math.round((inm.banco.zinsbindung||0)*12)),'Bausparvertrag',Math.round((inm.banco.zinsbindung||0)*12));
  var curva=curvaHead+hitosH+'</div>', curvaSolo=curvaHead+'</div>', hitosCard=hitosH?('<div class="inm-curve-card">'+hitosH+'</div>'):'';
  var roadmap=inmuebleRoadmapComprarHTML(precio,rEst,rk,estCfg,puente,zMb,ptsBanco,{bsum:bsum,rL:rL,L:Lresto,renov:renov,ptsEst:ptsEst});
  var parts={roadmap:roadmap,frase:inmuebleFraseComprar(rEst,rk,igual,inm.pagoIgual>0,puente,{cuota:rLc,interes:rLint}),capacidad:inmuebleCapacidadHTML(inm,precio,[['Banco directo',rk.cuotaPrestamo],(puente>0&&rEst.mesesAhorro>0)?['Bausparvertrag · ahorro + puente'+(rL?' + banco':''),rEst.cuotaAhorro+puente/rEst.mesesAhorro+rLc]:['Bausparvertrag · ahorro'+(rL?' + banco':''),rEst.cuotaAhorro+rLc],['Bausparvertrag · préstamo'+(rL?' + banco':''),rEst.cuotaPrestamo+rLc]],rk.cuotaPrestamo),curva:curva,curvaSolo:curvaSolo,hitos:hitosCard,
    cards:'<div class="inm-results">'+row(estTitle,rEst,false)+row(bancoTitle,rk,true)+'</div>'+((puente>0&&!rL&&rEst.mesesAhorro>0&&!rEst.noAmortiza)?inmuebleFlujoHTML(inm,bsum,rEst,puente,capitalAportado):''),rEst:rEst,rk:rk,estCfg:estCfg,precio:precio,puente:puente,bsum:bsum,rL:rL,rLc:rLc};
  return asParts?parts:(parts.frase+parts.roadmap+parts.capacidad+parts.curva+parts.cards);
}

// Cuerpo del paso ③ de Comprar. Lo usan el primer pintado y el refresco en vivo, para que los cuatro momentos y la frase
// no desaparezcan al editar un campo. Lo esencial va a la vista (frase, cuatro momentos, hoja de ruta); la capacidad de pago, la
// gráfica y las dos tarjetas de comparación quedan plegadas en «Ver detalle» (abiertas en Opciones avanzadas). No cambia ningún cálculo.
// ---- Vista simple de Comprar: el asesor responde unas pocas preguntas y ve el camino del crédito con Bausparvertrag, sin banco. ----
// Lo demás (comparar con el banco, gráfico, tabla de aportaciones, datos del cliente, impuestos) está en secciones cerradas que el
// asesor abre cuando las necesita. No cambia ningún cálculo: usa los mismos campos (aportacionInicial, pagoAhorro) y las mismas funciones.
// Base del Bausparvertrag en la vista simple: el precio entero (el dinero propio entra como aportación) o solo lo que falta tras el dinero propio.
// Comparación con los MISMOS pagos (para quien revisa los números): el banco recibe el mismo dinero al inicio y paga cada mes lo mismo que el
// Bausparvertrag (ahorro + puente, luego la cuota del préstamo). Así los dos terminan a la vez y se ve cuánto interés paga cada uno y cuánta deuda
// le queda al banco. Usa solo valores que ya muestra el cálculo; el tipo del banco es un supuesto del asesor, no una oferta.
function inmuebleSimBancoFlujo(F,U,pagos,tipo){
  var bal=Math.max(0,F-U), paid=U, inter=0, rm=(tipo||0)/1200;
  for(var i=0;i<pagos.length&&bal>0.005;i++){ var it=bal*rm, pg=Math.min(pagos[i],bal+it); inter+=it; bal=bal+it-pg; paid+=pg; }
  return {pagado:paid,intereses:inter,restante:Math.max(0,bal)};
}
function inmuebleFlujoBauspar(r,puente){
  var mA=r.mesesAhorro||0, mP=r.mesesPrestamo||0, pagos=[], i, full=Math.floor(mP+1e-9), frac=mP-full;
  for(i=0;i<mA;i++) pagos.push((r.cuotaAhorro||0)+puente/Math.max(1,mA));
  for(i=0;i<full;i++) pagos.push(r.cuotaPrestamo||0);
  if(frac>1e-6) pagos.push((r.cuotaPrestamo||0)*frac);
  var inicio=r.aportacionInicial||0, total=inicio; pagos.forEach(function(x){ total+=x; });
  return {inicio:inicio,pagos:pagos,total:total};
}
function inmuebleFlujoHTML(inm,F,r,puente,capitalAportado){
  var fb=inmuebleFlujoBauspar(r,puente), base=(inm.banco.interesPrestamo>=0)?inm.banco.interesPrestamo:4, tipos=[base,base+1,base+2];
  function pc(t){ return String(Math.round(t*100)/100).replace('.',','); }
  var filas='<tr><td>Bausparvertrag</td><td>'+eur(capitalAportado+fb.inicio)+'</td><td>'+eur(fb.total)+'</td><td>'+eur(fb.total-F)+'</td><td>0 €</td></tr>';
  tipos.forEach(function(t){ var b=inmuebleSimBancoFlujo(F,fb.inicio,fb.pagos,t); filas+='<tr><td>Banco al '+pc(t)+' %</td><td>'+eur(capitalAportado+fb.inicio)+'</td><td>'+eur(b.pagado)+'</td><td>'+eur(b.intereses)+'</td><td>'+eur(b.restante)+'</td></tr>'; });
  return '<div class="inm-flujo"><h5>Mismo dinero al inicio y mismos pagos mensuales</h5>'+
    '<p class="inm-eff-hint">Las dos tarjetas de arriba comparan plazos distintos (el Bausparvertrag termina antes, con cuotas más altas). Aquí el banco pone el mismo dinero al inicio y paga cada mes lo mismo que el Bausparvertrag, durante '+inmuebleAnios(fb.pagos.length)+'.</p>'+
    '<table class="inm-flujo-tabla"><thead><tr><th></th><th>Pone al inicio</th><th>Paga en total</th><th>Intereses y comisiones</th><th>Deuda que queda al final</th></tr></thead><tbody>'+filas+'</tbody></table>'+
    '<p class="inm-eff-hint">Tipo del banco: supuesto del asesor (se cambia en «Tipo de interés del banco»), no es una oferta. La fila del Bausparvertrag suma el puente y los costes de apertura; sus cifras salen del mismo cálculo que la tarjeta.</p></div>';
}
function inmuebleBaseResto(inm){ return inm.baseBauspar==='resto'; }
function inmuebleFinBauspar(inm){ return inmuebleBaseResto(inm)?inmuebleFin(inm):inmuebleFin(Object.assign({},inm,{capitalPropio:0})); }
function inmuebleOptSel(inm){ return (inm.estrategia==='b')?'b':'a'; }
function inmuebleReservaNota(inm){
  var f=inm.flujo; if(!f||!(f.gastosTotales>0)) return '';
  var liq=f.liquido||0, g=f.gastosTotales, c3=Math.max(0,Math.floor((liq-3*g)/100)*100), c6=Math.max(0,Math.floor((liq-6*g)/100)*100);
  if(liq<3*g) return '<p class="inm-ritmo-aviso"><span>Sin fondo de ahorro: el ahorro líquido ('+eur(liq)+') no cubre ni tres meses de gastos ('+eur(3*g)+'). Conviene crear primero esa reserva.</span></p>';
  return '<p class="inm-eff-note"><span>Del análisis: ahorro líquido '+eur(liq)+' menos 6 meses de gastos ('+eur(6*g)+'). Con solo 3 meses de reserva podría poner '+eur(c3)+' en lugar de '+eur(c6)+'.</span></p>';
}
// Dinero total que sale del bolsillo hasta que llega el crédito para un caso: primer día (aportación + comisión) + intereses de la
// financiación inicial + ahorro mensual × meses de espera. Mismos supuestos que la tabla de aportaciones.
function inmuebleTotalEspera(bs,cfg,p){
  var r=calcInmuebleOption(bs,Object.assign({},cfg,p)), m=r.mesesAhorro||0, com=(cfg.comision>=0?cfg.comision:INM_TARIFA_BAUSPAR.comision)/100*bs;
  return p.aportacionInicial+com+inmuebleCostePuente(bs,p.interesPuente||0,m)+(p.pagoAhorro||0)*m;
}
// Ficha de la Modellrechnung de Badenia: la fecha de asignación que da la Bausparkasse manda sobre el supuesto de 3,6 años. Se guarda como
// cfg.asigFecha ('AAAA-MM') y se traduce a los campos que el cálculo ya usa (años de ahorro fijos, sin el mínimo supuesto). No cambia ninguna fórmula.
function inmuebleMesesEntre(inicioStr,fechaStr){
  var a=inmuebleInicioDate(inicioStr), m=/^(\d{4})-(\d{2})$/.exec(fechaStr||''); if(!m) return null;
  return (+m[1]-a.getFullYear())*12+(+m[2]-1-a.getMonth());
}
function inmuebleAplicarAsig(inm,opt){
  var cfg=inm[opt]; if(!cfg) return;
  var meses=inmuebleMesesEntre(inm.inicio,cfg.asigFecha);
  if(meses!=null&&meses>0){ cfg.anios=Math.max(BAUSPAR_MIN_ANIOS,Math.round(meses/12*100)/100); cfg.ahorroPorTiempo=true; cfg.sinMinimoAhorro=true; }
  else { delete cfg.asigFecha; delete cfg.ahorroPorTiempo; delete cfg.sinMinimoAhorro; cfg.anios=defaultInmueble()[opt].anios; }
}
// Aclara que el pago mensual de la espera no es solo "Pone cada mes": además hay intereses del crédito puente (mismos datos que el resultado).
function inmuebleRitmoPuenteNota(inm,bs,cfg){
  var r=calcInmuebleOption(bs,cfg), m=r.mesesAhorro||0;
  if(!(m>0&&((cfg.pagoAhorro||0)>0||(cfg.aportacionInicial||0)>0)&&inmuebleRequierePuente(inm))) return '';
  var tipo=(cfg.interesPuente>0)?cfg.interesPuente:inm.banco.interesPrestamo, mes=inmuebleCostePuente(bs,tipo,m)/m, ah=cfg.pagoAhorro||0;
  if(!(mes>0)) return '';
  return '<p class="inm-eff-note"><span>'+(ah>0?'Además del ahorro de cada mes, paga':'Aunque no ahorre nada cada mes, paga')+' unos <b>'+eur(mes)+'</b> al mes de intereses del crédito puente, que adelanta el banco hasta la asignación. Mientras espera, en total unos <b>'+eur(ah+mes)+'</b> al mes. Esos intereses no son ahorro: son el coste de tener el crédito ya.</span></p>';
}
var INM_RITMO_ROT={todo:'Todo de golpe',mitad:'La mitad de golpe',cuarto:'Una cuarta parte de golpe',nada:'Solo mensualidad'};
function inmuebleRitmoHTML(inm){
  var o=inmuebleOptSel(inm), cfg=inm[o], bs=inmuebleFinBauspar(inm), T=INM_TARIFA_BAUSPAR, resto=inmuebleBaseResto(inm);
  if(!(bs>0)) return '<div class="inm-ritmo"><span class="inm-escenarios-tit">Ritmo del Bausparvertrag</span><p class="inm-eff-note"><span>Con el dinero propio indicado no hay nada que financiar.</span></p></div>';
  var tope=Math.round(bs*(cfg.pct>=0?cfg.pct:T.pct)/100), com=(cfg.comision>=0?cfg.comision:T.comision)/100*bs;
  var botones=INM_CASOS_APORTE.map(function(c){
    var p=inmuebleCasoAporte(c.k,bs), act=(Math.round(cfg.aportacionInicial||0)===p.aportacionInicial&&Math.round(cfg.pagoAhorro||0)===p.pagoAhorro);
    return '<button type="button" class="inm-ritmo-btn'+(act?' on':'')+'" data-inm-caso="'+c.k+'" data-inm-cardopt="'+o+'" data-inm-bsum="'+bs+'" aria-pressed="'+(act?'true':'false')+'"><b>'+INM_RITMO_ROT[c.k]+'</b><span class="inm-ritmo-imp">'+eur(p.aportacionInicial)+'</span><small>En total pone '+eur(inmuebleTotalEspera(bs,cfg,p))+' hasta que llega el crédito</small></button>';
  }).join('');
  return '<div class="inm-ritmo"><span class="inm-escenarios-tit">¿Cuánto pone de golpe?</span>'+
    '<div class="inm-datos2"><div><span>Hay que reunir ('+String(cfg.pct>=0?cfg.pct:T.pct).replace('.',',')+' % del crédito)</span><b>'+eur(tope)+'</b><small>crédito de '+eur(bs)+(resto?' (precio − dinero propio)':'')+'</small></div>'+
      '<div><span>Costes de apertura ('+String(cfg.comision>=0?cfg.comision:T.comision).replace('.',',')+' %)</span><b>'+eur(com)+'</b><small>se pagan hoy</small></div></div>'+
    '<div class="inm-ritmo-btns">'+botones+'</div>'+
    '<div class="inm-toprow inm-ritmo-campos">'+
      '<label class="inm-f"><span>Pone de golpe (máx. '+eur(tope)+')</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" data-inm-opt="'+o+'" data-inm-field="aportacionInicial" value="'+Math.round(cfg.aportacionInicial||0)+'" step="500" min="0"><span class="inm-suf">€</span></span></label>'+
      '<label class="inm-f"><span>Pone cada mes</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" data-inm-opt="'+o+'" data-inm-field="pagoAhorro" value="'+Math.round(cfg.pagoAhorro||0)+'" step="10" min="0"><span class="inm-suf">€/mes</span></span></label></div>'+
    inmuebleRitmoPuenteNota(inm,bs,cfg)+
    '<details class="inm-mr-det"'+((cfg.asigFecha||cfg.pagoPrestamo>0)?' open':'')+'><summary>Tengo la Modellrechnung de Badenia</summary>'+
    '<div class="inm-toprow inm-ritmo-campos inm-mr">'+
      '<label class="inm-f"><span>Firma del contrato</span><span class="inm-inp-wrap"><input type="month" class="inm-inp" id="inm-mr-inicio" value="'+esc(inm.inicio||inmuebleMesInicioHoy())+'"></span></label>'+
      '<label class="inm-f"><span>Asignación según la Modellrechnung (opcional)</span><span class="inm-inp-wrap"><input type="month" class="inm-inp" id="inm-mr-asig" value="'+esc(cfg.asigFecha||'')+'"></span></label>'+
      '<label class="inm-f"><span>Cuota del préstamo según la Modellrechnung (opcional)</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" data-inm-opt="'+o+'" data-inm-field="pagoPrestamo" value="'+(cfg.pagoPrestamo>0?Math.round(cfg.pagoPrestamo):'')+'" step="50" min="0" placeholder="automática"><span class="inm-suf">€/mes</span></span></label></div>'+
    (cfg.asigFecha?'<p class="inm-eff-note"><span>Se usa la fecha de la Modellrechnung ('+fmtAnos(Math.max(1,inmuebleMesesEntre(inm.inicio,cfg.asigFecha)||0))+' desde la firma) en lugar de la estimación. <button type="button" class="inm-link" data-inm-mr-quitar="'+o+'">Quitar la fecha</button></span></p>':'<p class="inm-eff-note"><span>Si tienes la Modellrechnung de Badenia, escribe aquí su fecha de asignación: el cálculo la usará en lugar de la estimación.</span></p>')+
    '</details></div>';
}
function inmuebleMesInicioHoy(){ var d=new Date(); return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2); }
function inmuebleBaseToggleHTML(inm){
  var resto=inmuebleBaseResto(inm);
  return '<div class="inm-f"><span>¿Qué importe cubre el Bausparvertrag?</span><div class="inm-quick">'+
    '<button type="button" data-inm-base="precio" aria-pressed="'+(resto?'false':'true')+'">El precio entero</button>'+
    '<button type="button" data-inm-base="resto" aria-pressed="'+(resto?'true':'false')+'">Solo lo que falta tras el dinero propio</button></div></div>';
}
var _inmTitular='';   // frase resumen de la vista simple: se muestra fija arriba (#inm-resumen)
function inmuebleResultadoSimpleHTML(inm){
  if(!inm.curvaModo) inm.curvaModo='bauspar';   // el gráfico empieza por el ahorro del Bausparvertrag; luego banco y plazos
  var fin=inmuebleFinBauspar(inm), o=inmuebleOptSel(inm), cfg=inm[o], resto=inmuebleBaseResto(inm), P;
  _inmAhorroMes=Math.max(0,cfg.pagoAhorro||0);
  try{ P=inmuebleResultsHTML(fin,inm,true); } finally { _inmAhorroMes=null; }
  var r=P.rEst, bs=fin, T=INM_TARIFA_BAUSPAR;
  P.vivienda=inm.precio||0;
  P.comisionEur=(bs>0)?((cfg.comision>=0?cfg.comision:T.comision)/100*bs):0;
  P.ahorroMes=Math.max(0,cfg.pagoAhorro||0);   // lo que el cliente decide ahorrar al mes (la comisión se paga el primer día)
  var anT=function(m){ return cfg.asigFecha?fmtAnos(m):inmuebleAnios(m); };   // con la fecha de la Modellrechnung se muestra el plazo exacto (5,5 años), no redondeado
  var sinElegir=!((cfg.aportacionInicial||0)>0||(cfg.pagoAhorro||0)>0);   // aún no ha dicho cómo quiere poner el dinero
  var momentos=sinElegir?'':inmuebleMomentosHTML(P);
  var difC=r?Math.max(0,(r.cuotaAhorro||0)-(P.ahorroMes||0)):0;
  var titular='', sobra='';
  _inmTitular='';
  if(!sinElegir&&r&&r.mesesAhorro>0&&!r.noAmortiza){
    var pr0=(r.aportacionInicial||0)+P.comisionEur, mes0=P.ahorroMes+((P.puente>0)?P.puente/r.mesesAhorro:0);
    titular='<p class="inm-titular">Hoy pone <b>'+eur(pr0)+'</b>'+((r.aportacionInicial>0)?' ('+eur(r.aportacionInicial)+' de golpe y '+eur(P.comisionEur)+' de costes de apertura)':' (los costes de apertura)')+'. Paga unos <b>'+eur(mes0)+'</b> al mes mientras espera'+((P.puente>0)?((P.ahorroMes>0)?' ('+eur(P.ahorroMes)+' de ahorro y '+eur(P.puente/r.mesesAhorro)+' de intereses del crédito puente)':', solo intereses del crédito puente (no es ahorro)'):'')+'. En unos <b>'+anT(r.mesesAhorro)+'</b> tendrá libre un crédito de <b>'+eur(r.capitalPrestamo||0)+'</b>, que pagará con <b>'+eur(r.cuotaPrestamo||0)+'</b> al mes.</p>';
    _inmTitular=titular;
    if(!resto&&(inm.capitalPropio||0)>pr0+0.5) sobra='<p class="inm-eff-note"><span>Del dinero propio indicado ('+eur(inm.capitalPropio||0)+') quedan <b>'+eur((inm.capitalPropio||0)-pr0)+'</b> sin usar en este plan.</span></p>';
  }
  var cmp=(difC>=1?'<p class="inm-eff-note"><span>En esta comparación la comisión de apertura se reparte dentro de la cuota de ahorro (+'+eur(difC)+' al mes); en el camino de arriba se paga el primer día. Por eso las cuotas no coinciden.</span></p>':'')+inmuebleFraseResultadoHTML()+P.frase;
  var primer=(r?(r.aportacionInicial||0):0)+P.comisionEur, cap=inm.capitalPropio||0, liq=(inm.flujo&&inm.flujo.liquido)||0, aviso='';
  if(!resto&&primer>cap+0.5) aviso='<p class="inm-ritmo-aviso"><span>El primer día ('+eur(primer)+') es más que el dinero propio indicado ('+eur(cap)+'). Reduce la aportación o sube el dinero propio.</span></p>';
  else if(resto&&liq>0&&primer+cap>liq+0.5) aviso='<p class="inm-ritmo-aviso"><span>El primer día ('+eur(primer)+') más el dinero propio ya usado ('+eur(cap)+') suman '+eur(primer+cap)+', más que el ahorro líquido del análisis ('+eur(liq)+'). Reduce la aportación o el dinero propio.</span></p>';
  function sec(titulo,cuerpo,nota){ return '<details class="inm-sec"><summary>'+titulo+(nota?' <small>'+nota+'</small>':'')+'</summary><div class="inm-sec-body">'+cuerpo+'</div></details>'; }
  return (resto?inmuebleFinLine(inm):'')+aviso+sobra+(momentos?(P.curva+P.roadmap):'<p class="inm-eff-note"><span>'+(sinElegir?'Elija arriba cómo quiere poner el dinero y aquí verá cuándo tendrá libre el crédito.':'Completa el precio y el ritmo para ver el camino del crédito.')+'</span></p>')+
    '<div class="inm-secs">'+
      sec('Comparar con el banco',cmp+P.cards,'tipo de interés y hipoteca directa')+
      sec('Otras formas de aportar',inmuebleCasosAporteHTML(o,cfg,fin,inm.banco.interesPrestamo),'tabla comparativa')+
      sec('Paso a paso, en palabras',momentos)+
      sec('Capacidad de pago',P.capacidad||'<p class="inm-eff-note"><span>Indica el ingreso del hogar en opciones avanzadas.</span></p>')+
    '</div>';
}

function inmuebleResultadoCompraHTML(inm,abierto){
  var fin=inmuebleFin(inm), P=inmuebleResultsHTML(fin,inm,true);
  return inmuebleFinLine(inm)+inmuebleFraseResultadoHTML()+inmuebleMomentosHTML(P)+P.frase+P.roadmap+
    '<details class="inm-ver-detalle"'+(abierto?' open':'')+'><summary>Ver detalle: capacidad de pago, gráfico y comparación con el banco</summary>'+P.capacidad+P.curva+P.cards+'</details>';
}

// Capacidad de pago: regla de la DVAG (la vivienda no debería pasar del 30–35 % del ingreso neto del hogar; préstamo orientativo =
// sueldo neto anual x 8). Solo aparece si el asesor indica el ingreso. Orientativo: no sustituye el análisis de solvencia del banco.
// Margen mensual de la ficha del cliente y la cuota de ahorro que encajaría (orientativo); el botón solo en pantalla.
// En Refinanciar y en Comprar y refinanciar el ahorro corre en paralelo a la cuota del crédito, que ya se paga: se descuenta.
function inmuebleRestarSug(inm){ return (inm.modo==='refi')?calcRefiRemaining(inm.refi).cuotaOriginal:0; }
function inmuebleSugerenciaHTML(inm){
  var sg=inmuebleCuotaSugerida(inm,inmuebleRestarSug(inm)); if(!sg) return '';
  if(!(sg.libre>0)) return '<div class="inm-sug"><span>Con los ingresos y gastos de la ficha no queda margen cada mes: conviene revisarlo antes de fijar una cuota.</span></div>';
  if(!(sg.tope>0)) return '<div class="inm-sug"><div class="inm-res-line"><span>Cada mes sobran, según la ficha</span><b>'+eur(sg.libre)+'</b></div><span>Junto con la cuota que ya se paga al banco, no cabe además una cuota de ahorro dentro del límite recomendado.</span></div>';
  return '<div class="inm-sug"><div class="inm-res-line"><span>Cada mes sobran, según la ficha</span><b>'+eur(sg.libre)+'</b></div>'+
    '<div class="inm-res-line"><span>'+(sg.restar>0?'Cuota de ahorro que encajaría, además de la del banco':'Cuota de ahorro que encajaría')+'</span><b>hasta '+eur(sg.tope)+'/mes</b></div>'+
    '<button type="button" class="inm-sug-btn" data-inm-usar-cuota="1">Usar esta cuota de ahorro</button>'+
    '<p class="inm-curve-note"><span>No cuenta el alquiler o la hipoteca actual, que dejaría de pagarse.</span> <span>Es una referencia, no una recomendación firme.</span></p></div>';
}
// "Cuándo sería sano empezar": tarjeta con el ahorro disponible según la ficha, lo que puede ahorrar al mes y cuánto tarda en
// reunir el 10 % (gastos de compra) y el 20 % (gastos + entrada). Solo en pantalla y presentación (no cabe en el informe A4).
function inmuebleMesAnioHoy(meses){ var d=new Date(); d.setMonth(d.getMonth()+meses); return ('0'+(d.getMonth()+1)).slice(-2)+'/'+d.getFullYear(); }
function inmuebleCuandoHTML(inm){
  if(_inmInforme||(inm.modo==='refi'&&!inm.refi.compraNueva)) return '';
  var c=inmuebleCuandoComprar(inm); if(!c||!(inm.precio>0)) return '';
  function cuando(m){
    if(m.meses===0) return '<b>Ya lo tiene</b>';
    if(m.meses==null) return '<b>No sobra margen cada mes</b>';
    return '<b>'+(m.meses<24?(m.meses===1?'1 mes':m.meses+' meses'):inmuebleAniosUnos(m.meses))+'</b> <small>'+inmuebleMesAnioHoy(m.meses)+'</small>';
  }
  var m10=c.metas[0], m20=c.metas[1], frase;
  if(m20.meses===0) frase='Con el capital indicado ya podría empezar.';
  else if(m20.meses==null) frase='Con los ingresos y gastos de la ficha no queda margen para ahorrar: conviene revisarlo antes de comprar.';
  else frase='Lo más sano sería empezar cuando reúna el '+m20.pct+' %: hacia <b>'+inmuebleMesAnioHoy(m20.meses)+'</b>.';
  return '<div class="inm-curve-card inm-cuando"><div class="inm-curve-head"><h5>Cuándo sería sano empezar</h5></div>'+
    '<div class="inm-res-line"><span>Ahorro disponible para la compra</span><b>'+eur(c.disp6)+'</b></div>'+
    '<p class="inm-curve-note"><span>Descontando seis meses de gastos como reserva; con tres meses serían '+eur(c.disp3)+'.</span></p>'+
    '<div class="inm-res-line"><span>Cada mes puede ahorrar</span><b>'+eur(c.ahorroMes)+'/mes</b></div>'+
    '<div class="inm-res-line"><span>Para reunir el '+m10.pct+' % del precio (gastos de compra)</span>'+cuando(m10)+'</div>'+
    '<div class="inm-res-line"><span>Para reunir el '+m20.pct+' % del precio (gastos y entrada)</span>'+cuando(m20)+'</div>'+
    '<div class="inm-headline-lite">'+frase+'</div>'+
    '<p class="inm-curve-note"><span>Orientativo: supone que ahorra cada mes todo lo que le sobra, sin contar intereses, y que el precio no cambia.</span> <span>Los gastos de compra (notario, impuestos, registro y comisión) rondan el 10 % del precio.</span></p></div>';
}
// Cuota que puede sostener el hogar (ORDEN 2.2/2.3/2.4): tres límites, costes de propietario aparte y, si la cuota del banco no cabe,
// alternativas ya calculadas. Solo en modo avanzado (clase inm-detalle). No es una aprobación crediticia.
function inmuebleSostenibleHTML(inm,fin,cuotaBanco){
  var m=inmuebleCuotaMaxModelo(inm); if(!m) return '';
  function ln(lab,val,cls){ return '<div class="inm-res-line'+(cls?' '+cls:'')+'"><span>'+lab+'</span><b>'+val+'</b></div>'; }
  var h=ln('Ingresos reconocidos',eur(m.ingresosReconocidos)),
    quien={ingresos:'el límite por ingresos',residual:'el presupuesto que sobra',deseado:'el presupuesto que quieres dedicar'};
  h+=ln('Límite por ingresos ('+Math.round(m.limitePct)+' %)',eur(m.limitePorIngresos)+'/mes','inm-detalle');
  h+=(m.presupuestoResidual!=null)?ln('Presupuesto que sobra tras gastos, reserva y costes de propietario',eur(Math.max(0,m.presupuestoResidual))+'/mes','inm-detalle')
    :'<p class="inm-curve-note inm-detalle"><span>Sin los gastos de la ficha no se puede calcular el presupuesto que sobra: solo se usa el límite por ingresos.</span></p>';
  if(m.presupuestoDeseado!=null) h+=ln('Presupuesto que quieres dedicar',eur(m.presupuestoDeseado)+'/mes','inm-detalle');
  h+=ln('Cuota máxima del modelo',eur(m.cuotaMax)+'/mes','total')+'<p class="inm-curve-note"><span>Manda</span> <b>'+(quien[m.limitante]||'')+'</b><span>. No es una aprobación crediticia: el banco aplica sus propios criterios.</span></p>';
  var pr=m.costesPropietario; h+='<div class="inm-cmp-wrap"><span class="inm-cmp-lab">Costes de propietario al mes (aparte de la cuota)</span></div>';
  pr.partidas.forEach(function(x){ if(x.importe>0) h+=ln('<span>'+esc(x.label)+'</span>'+(x.estimado?' <small>· estimación</small>':''),eur(x.importe),'inm-detalle'); });
  h+=ln('Total de costes de propietario',eur(pr.total)+'/mes');
  if(inm.modo!=='refi'&&fin>0){
    var b=inm.banco||{}, cuota=(cuotaBanco>0)?cuotaBanco:fin*((b.interesPrestamo||0)+((b.tilgungInicial==null)?2:b.tilgungInicial))/1200, ok=cuota<=m.cuotaMax+0.005;
    h+=ln('Cuota del banco',eur(cuota)+'/mes')+ln('Coste mensual de vivir en la vivienda (cuota + costes de propietario)',eur(cuota+pr.total)+'/mes','total');
    h+='<p class="inm-curve-note"><span>'+(ok?'La cuota del banco encaja dentro de la cuota máxima del modelo.':'La cuota del banco supera la cuota máxima del modelo.')+'</span></p>';
    var al=inmuebleAlternativas(inm);
    if(al&&!al.cabe){
      var li='';
      al.opciones.forEach(function(o){
        if(o.k==='capital') li+='<li><span>Podemos revisar la aportación inicial: con</span> <b>'+eur(o.capitalExtra)+'</b> <span>más de capital utilizable, la cuota del banco encaja.</span></li>';
        else if(o.k==='precio') li+='<li><span>Podemos calcular qué presupuesto de vivienda encaja: hasta</span> <b>'+eur(o.precioObjetivo)+'</b><span>, es decir,</span> <b>'+eur(o.diferencia)+'</b> <span>menos que el precio actual.</span></li>';
        else if(o.k==='tilgung') li+='<li><span>Podemos comparar otra amortización inicial: con un</span> <b>'+String(o.tilgung).replace('.',',')+' %</b> <span>la cuota sería</span> <b>'+eur(o.cuota)+'/mes</b><span>'+(o.cabe?', que sí encaja,':', que aún no encaja,')+' pero al terminar el tipo fijo quedaría una deuda de</span> <b>'+eur(o.restschuld)+'</b><span>.</span></li>';
        else if(o.k==='fecha') li+=(o.meses==null)
          ?'<li><span>Podemos estudiar una fecha de compra posterior, pero con la ficha actual no sobra margen mensual para ahorrar: conviene revisarla.</span></li>'
          :'<li><span>Podemos estudiar una fecha de compra posterior: ahorrando</span> <b>'+eur(o.ahorroMes)+'/mes</b> <span>se reuniría ese capital en</span> <b>'+(o.meses<24?(o.meses===1?'1 mes':o.meses+' meses'):inmuebleAniosUnos(o.meses))+'</b><span>.</span></li>';
      });
      h+='<div class="inm-cmp-wrap"><span class="inm-cmp-lab">Alternativas para que encaje</span></div><ul class="inm-alt">'+li+'</ul>';
    }
  }
  return '<div class="inm-sost inm-detalle"><div class="inm-curve-head"><h5>Cuota que puede sostener el hogar</h5></div>'+h+'</div>';
}
// Ingreso neto mensual por encima del cual se avisa de un probable error de escritura (p. ej. un dato anual).
var INM_INGRESO_IRREAL=50000;
function inmuebleCapacidadHTML(inm,fin,filas,cuotaBanco){
  var d=inmuebleCapacidadDatos(inm,fin,filas); if(!d) return '';
  var rows=d.filas.map(function(f){ return '<tr><td>'+f.label+'</td><td>'+eur(f.cuota)+'</td><td>'+Math.round(f.pct)+' %</td><td class="cap-'+f.cls+'">'+f.estado+'</td></tr>'; }).join('');
  return '<div class="inm-curve-card inm-cap"><div class="inm-curve-head"><h5>Capacidad de pago</h5></div>'+
    '<div class="inm-res-line cap-extra"><span>Ingreso neto mensual del hogar</span><b>'+eur(d.ingreso)+'</b></div>'+
    (d.ingreso>INM_INGRESO_IRREAL?'<div class="inm-res-warn"><span>Revisa el ingreso mensual: una cifra tan alta suele ser un error o un dato anual. La cuota máxima y el préstamo orientativo no son fiables.</span></div>':'')+
    '<div class="inm-res-line"><span>Cuota máxima recomendada</span><b>'+eur(d.cuotaMax)+'/mes</b></div>'+
    '<div class="inm-res-line"><span>Préstamo orientativo (sueldo neto anual × 8)</span><b>'+eur(d.orientativo)+'</b></div>'+
    (fin>0?'<div class="inm-res-line cap-extra"><span>Importe a financiar</span><b>'+eur(fin)+(d.finSuperaOrientativo?' · por encima':'')+'</b></div>':'')+
    '<table class="inm-tabla inm-cap-tabla"><thead><tr><th>Cuota mensual</th><th>€/mes</th><th>Del ingreso</th><th>Estado</th></tr></thead><tbody>'+rows+'</tbody></table>'+
    inmuebleSugerenciaHTML(inm)+inmuebleSostenibleHTML(inm,fin,cuotaBanco)+
    '<p class="inm-curve-note"><span>Regla orientativa: la vivienda no debería pasar del 30–35 % del ingreso neto del hogar, y además de la cuota hay seguros, Grundsteuer y otros gastos.</span> <span>No sustituye el análisis de solvencia del banco.</span></p></div>'+inmuebleCuandoHTML(inm);
}

// Necesidad total de fondos (ORDEN 1.3), con cada paso a la vista: de dónde sale el importe a financiar.
function inmuebleFondosDetalleHTML(inm){
  var nf=inmuebleNecesidadFondos(inm), c=nf.capital;
  function ln(lab,val,cls){ return '<div class="inm-res-line'+(cls?' '+cls:'')+'">'+(lab.charAt(0)==='<'?lab:'<span>'+lab+'</span>')+'<b>'+val+'</b></div>'; }
  var h=ln('Precio del inmueble',eur(nf.precio));
  if(nf.partidas) nf.partidas.forEach(function(x){ if(x.importe>0) h+=ln('<span>'+esc(x.label)+'</span>'+(x.modo==='pct'?' <small>· '+String(x.v).replace('.',',')+' %</small>':''),eur(x.importe),'inm-detalle'); });
  h+=ln('Gastos de compra',eur(nf.gastos))+ln('Coste total de la compra',eur(nf.costeTotalCompra),'total')+ln('Capital disponible',eur(c.disponible));
  if(c.reserva>0) h+=ln('Menos la reserva que se mantiene','− '+eur(c.reserva));
  if(c.comprometido>0) h+=ln('Menos el capital comprometido para otros fines','− '+eur(c.comprometido));
  if(c.ayudas>0) h+=ln('Más ayudas confirmadas','+ '+eur(c.ayudas));
  h+=ln('Capital utilizable',eur(Math.max(0,c.valor)))+ln('Importe a financiar',eur(nf.financiacionNecesaria),'total');
  if(nf.sinFondosSuficientes) h+='<p class="inm-curve-note"><span>La reserva y el capital comprometido superan el capital disponible: faltan '+eur(-c.valor)+' para mantener esa reserva.</span></p>';
  else if(nf.financiacionNecesaria<=0) h+='<p class="inm-curve-note"><span>Con ese capital utilizable no hay nada que financiar.</span></p>';
  h+='<p class="inm-curve-note"><span>Las ayudas solo cuentan si están confirmadas. Los gastos de compra del desglose son estimaciones: confírmalos con los documentos de la operación.</span></p>';
  return '<div class="inm-fin inm-fin-det">'+h+'</div>';
}
function inmuebleFinLine(inm){
  if(inmuebleGastosPartidas(inm)||(inm.reserva||0)>0||(inm.comprometido||0)>0||(inm.ayudas||0)>0) return inmuebleFondosDetalleHTML(inm);
  if(!((inm.gastosPct||0)>0||(inm.capitalPropio||0)>0)) return '';
  var fin=inmuebleFin(inm);
  return '<div class="inm-fin"><div class="inm-res-line"><span>Importe a financiar</span><b>'+eur(fin)+'</b></div>'+(fin>0?'':'<p class="inm-curve-note"><span>Con ese capital propio no hay nada que financiar.</span></p>')+'</div>';
}

// Campos de arriba compartidos por Comprar y por Comprar y refinanciar: precio, gastos de compra y capital propio (básicos) y, en
// avanzadas, ingreso, límite de cuota, mes de inicio y fecha de refinanciación.
// Filas del informe para gastos de compra y capital: con desglose, cada partida con su importe; con reserva, comprometido o ayudas, el capital utilizable.
function inmuebleInformeCostesRows(inm,row){
  var par=inmuebleGastosPartidas(inm), h='';
  if(par){ par.forEach(function(x){ if(x.importe>0) h+=row(x.label,eur(x.importe)); }); h+=row('Gastos de compra (total)',eur(inmuebleGastosTotal(inm))); }
  else if((inm.gastosPct||0)>0) h+=row('Gastos de compra',inmuebleFmtPct(inm.gastosPct));
  if((inm.capitalPropio||0)>0) h+=row('Capital propio disponible',eur(inm.capitalPropio));
  if((inm.reserva||0)>0) h+=row('Reserva que se mantiene',eur(inm.reserva));
  if((inm.comprometido||0)>0) h+=row('Capital comprometido para otros fines',eur(inm.comprometido));
  if((inm.ayudas||0)>0) h+=row('Ayudas confirmadas',eur(inm.ayudas));
  if((inm.reserva||0)>0||(inm.comprometido||0)>0||(inm.ayudas||0)>0) h+=row('Capital utilizable',eur(Math.max(0,inmuebleCapitalUtilizable(inm).valor)));
  return h;
}
// % que representa el desglose sobre el precio (solo para mostrarlo en el campo de gastos, que entonces es de solo lectura).
function inmuebleGastosPctEfectivo(inm){ var p=Math.max(0,inm.precio||0); return p>0?Math.round(inmuebleGastosTotal(inm)/p*10000)/100:0; }
// Reserva, capital comprometido, ayudas confirmadas, cuándo comprar y desglose de gastos (opciones avanzadas).
function inmuebleFondosHTML(inm){
  var cu=inmuebleCuando(inm), par=inmuebleGastosPartidas(inm);
  function num(id,lab,v){ return '<label class="inm-f inm-inicio"><span>'+lab+'</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" id="'+id+'" value="'+(v||'')+'" step="500" min="0" placeholder="0"><span class="inm-suf">€</span></span></label>'; }
  var cuando='<div class="inm-cmp-wrap"><span class="inm-cmp-lab">¿Cuándo quieres comprar?</span></div><div class="inm-mode inm-cmp" role="tablist" aria-label="Cuándo quieres comprar">'+
    [['ahora','Ahora'],['12m','En el próximo año'],['esperar','Puedo esperar y planificar']].map(function(p){ var on=(p[0]===cu); return '<button type="button" data-inm-cuando="'+p[0]+'"'+(on?' class="active"':'')+' aria-pressed="'+(on?'true':'false')+'">'+p[1]+'</button>'; }).join('')+'</div>'+
    '<p class="inm-curve-note"><span>'+(cu==='esperar'?'Compra futura: se ahorra antes de comprar y no hace falta financiación puente.':'Para comprar pronto con un Bausparvertrag hay que adelantar la financiación hasta la asignación: el comparador suma ese coste.')+'</span></p>';
  function cp(k,lab,v,suf,step){ return '<label class="inm-f inm-inicio"><span>'+lab+'</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" id="inm-cp-'+k+'" value="'+(v||'')+'" step="'+(step||50)+'" min="0" placeholder="0"><span class="inm-suf">'+(suf||'€')+'</span></span></label>'; }
  var capDet='<details class="inm-gastos-det inm-capdet"><summary>Capacidad de pago (opcional)</summary>'+
    '<p class="inm-curve-note"><span>Con estos datos se calcula la cuota máxima que el hogar puede sostener: el menor de tres límites. Lo variable solo cuenta en el porcentaje que indiques.</span></p>'+
    '<div class="inm-toprow">'+cp('ingresoVariable','Parte variable del ingreso neto (al mes)',inm.ingresoVariable)+cp('variableRecPct','Qué % de lo variable se reconoce',inm.variableRecPct,'%',5)+cp('reservaMensual','Reserva mensual para imprevistos',inm.reservaMensual)+cp('presupuestoDeseado','Máximo que quieres dedicar a la vivienda (al mes)',inm.presupuestoDeseado)+'</div>'+
    '<div class="inm-cmp-wrap"><span class="inm-cmp-lab">Costes de propietario (al mes, aparte de la cuota)</span></div>'+
    '<div class="inm-toprow">'+cp('mantenimientoPct','Mantenimiento y reparaciones (% anual del precio · estimación)',inm.mantenimientoPct,'%',0.1)+cp('hausgeld','Gastos de comunidad (Hausgeld)',inm.hausgeld)+cp('segurosProp','Seguros y tributos recurrentes',inm.segurosProp)+cp('energiaProp','Energía y suministros',inm.energiaProp)+cp('otrosProp','Otros costes recurrentes de la vivienda',inm.otrosProp)+'</div></details>';
  var det;
  if(!par){
    det='<p class="inm-curve-note"><span>Ahora se usa un % global para los gastos de compra. Puedes desglosarlos (impuesto, notario, Grundbuch, agencia, reformas…) para calcular con importes más reales.</span></p>'+
      '<div class="inm-quick"><button type="button" data-inm-gastos-act="on">Desglosar gastos de compra</button></div>';
  } else {
    var bl='<label class="inm-f inm-inicio"><span>Bundesland (para proponer el impuesto)</span><select class="inm-inp" id="inm-bl"><option value="">—</option>'+
      INM_BUNDESLAENDER.map(function(b){ return '<option value="'+b[0]+'"'+(inm.bundesland===b[0]?' selected':'')+'>'+esc(b[1])+' · '+String(b[2]).replace('.',',')+' %</option>'; }).join('')+'</select></label>';
    var rows=par.map(function(x){
      return '<tr><td>'+esc(x.label)+'</td><td><select class="inm-inp" id="inm-g-modo-'+x.k+'" aria-label="Tipo de importe"><option value="pct"'+(x.modo==='pct'?' selected':'')+'>% del precio</option><option value="eur"'+(x.modo==='eur'?' selected':'')+'>€ fijos</option></select></td>'+
        '<td><input type="number" class="inm-inp" id="inm-g-v-'+x.k+'" value="'+(x.v||'')+'" step="'+(x.modo==='pct'?'0.1':'100')+'" min="0" placeholder="0" aria-label="Valor"></td><td class="inm-g-imp" id="inm-g-imp-'+x.k+'">'+eur(x.importe)+'</td></tr>';
    }).join('');
    det=bl+'<table class="inm-tabla inm-gastos-tabla"><thead><tr><th>Partida</th><th>Tipo</th><th>Valor</th><th>Importe</th></tr></thead><tbody>'+rows+'</tbody></table>'+
      '<p class="inm-curve-note"><span>Los tipos del Bundesland y del notario son estimaciones típicas, pendientes de validar: confírmalos con los documentos de la operación.</span></p>'+
      '<div class="inm-gastos-btns inm-quick"><button type="button" data-inm-gastos-act="tipico">Usar estimación típica</button><button type="button" data-inm-gastos-act="off">Volver al % global</button></div>';
  }
  return '<div class="inm-fondos inm-adv">'+cuando+
    '<div class="inm-toprow">'+num('inm-reserva','Reserva que quieres mantener',inm.reserva)+num('inm-comprometido','Capital comprometido para otros fines',inm.comprometido)+num('inm-ayudas','Ayudas confirmadas',inm.ayudas)+'</div>'+
    '<details class="inm-gastos-det"'+(par?' open':'')+'><summary>Desglose de los gastos de compra</summary>'+det+'</details>'+capDet+'</div>';
}
function inmuebleTopFieldsHTML(inm){
  return '<div class="inm-toprow inm-precio-row"><label class="inm-f inm-precio"><span>Precio del inmueble'+ayudaIcono('precio')+'</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" id="inm-precio" value="'+inm.precio+'" step="1000" min="0"><span class="inm-suf">€</span></span></label>'+
      '<label class="inm-f inm-inicio"><span>Gastos de compra (% del precio · típico 7–12 %)'+(inmuebleGastosPartidas(inm)?' <em class="inm-eff-hint">· calculado del desglose</em>':'')+'</span><span class="inm-inp-wrap"><input type="number" class="inm-inp'+(inmuebleGastosPartidas(inm)?' calc-ro':'')+'" id="inm-gastos" value="'+(inmuebleGastosPartidas(inm)?inmuebleGastosPctEfectivo(inm):(inm.gastosPct||0))+'"'+(inmuebleGastosPartidas(inm)?' readonly':'')+' step="0.5" min="0" max="30"><span class="inm-suf">%</span></span></label>'+
      '<label class="inm-f inm-inicio"><span>Dinero propio'+ayudaIcono('capital')+'</span><span class="inm-inp-wrap"><input type="number" class="inm-inp'+inmuebleCapitalClase(inm)+'" id="inm-capital"'+inmuebleCapitalTitulo(inm)+' value="'+(inm.capitalPropio||0)+'" step="1000" min="0"><span class="inm-suf">€</span></span></label></div>'+
      '<div class="inm-toprow inm-adv"><label class="inm-f inm-inicio"><span>Ingreso neto mensual del hogar (opcional)</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" id="inm-ingreso" value="'+(inm.ingresoNeto||'')+'" step="100" min="0" placeholder="0"><span class="inm-suf">€</span></span></label>'+
      '<label class="inm-f inm-inicio"><span>Límite de la cuota (% del ingreso)</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" id="inm-ratio" value="'+(inm.ratioMax||35)+'" step="1" min="10" max="60"><span class="inm-suf">%</span></span></label>'+
      '<label class="inm-f inm-inicio"><span>Mes de inicio</span><span class="inm-inp-wrap"><input type="month" class="inm-inp" id="inm-inicio" value="'+(inm.inicio||(function(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2);})())+'"></span></label><label class="inm-f inm-inicio"><span>Fecha de refinanciación</span><span class="inm-inp-wrap"><input type="month" class="inm-inp" id="inm-fecha-refi" value="'+inmuebleFechaRefiYM(inm)+'"></span></label></div>'+inmuebleFondosHTML(inm);
}

function inmuebleCompraSimpleBody(inm){
  var o=inmuebleOptSel(inm), bs=inmuebleFin(inm);
  function sec(titulo,cuerpo,nota){ return '<details class="inm-sec"><summary>'+titulo+(nota?' <small>'+nota+'</small>':'')+'</summary><div class="inm-sec-body">'+cuerpo+'</div></details>'; }
  var resHTML=inmuebleResultadoSimpleHTML(inm);   // calcula también _inmTitular
  return '<div class="inm-resumen" id="inm-resumen">'+_inmTitular+'</div>'+
    '<div class="inm-paso"><b>1</b> La vivienda y el dinero propio</div>'+inmuebleTopFieldsHTML(inm)+inmuebleReservaNota(inm)+
    '<div class="inm-paso"><b>2</b> ¿Cómo quiere poner el dinero?</div>'+
    inmuebleRitmoHTML(inm)+
    '<div class="inm-paso"><b>3</b> Cuándo tendrá libre el crédito</div><div id="inm-results-wrap">'+resHTML+'</div>'+
    '<div class="inm-secs">'+
      sec('Ajustes del contrato',inmuebleStrategyToggle(inm.estrategia,[{key:'a',label:inmuebleEstNombre(inm.a,'A')},{key:'b',label:inmuebleEstNombre(inm.b,'B')}])+inmuebleBaseToggleHTML(inm),'opción A o B, importe que cubre')+
      sec('Tipo de interés del banco',inmuebleOptionCard('banco','Banco directo',inm.banco,'Se usa para comparar y para el interés mientras se espera la asignación.',undefined,inm),'para comparar con el banco')+
      sec('Datos del cliente y de la vivienda',inmuebleSituacionHTML(inm),'estado federal, uso, ingresos')+
    '</div>';
}

function inmuebleBlock(rec){
  var inm=normalizeInmueble(rec);
  var comb=(inm.modo==='refi'&&inm.refi.compraNueva);
  var body=(inm.modo==='refi')
    ? (comb?inmuebleTopFieldsHTML(inm):'<div class="inm-toprow inm-precio-row inm-adv"><label class="inm-f inm-precio"><span>Ingreso neto mensual del hogar (opcional)</span><span class="inm-inp-wrap"><input type="number" class="inm-inp" id="inm-ingreso" value="'+(inm.ingresoNeto||'')+'" step="100" min="0" placeholder="0"><span class="inm-suf">€</span></span></label></div>')+'<div class="inm-cmp-wrap inm-simple-only"><span class="inm-cmp-lab">Opción de Bausparvertrag</span></div>'+inmuebleStrategyToggle(inm.refi.estrategia,[
        {key:'refiA',label:inmuebleEstNombre(inm.refi.a,'A')},
        {key:'refiB',label:inmuebleEstNombre(inm.refi.b,'B')}
      ])+
      '<div class="inm-grid">'+
        (comb?inmuebleOptionCard('banco','Compra con el banco',inm.banco,'La hipoteca con la que se compra hoy. Cuando termina el tipo fijo se refinancia: con banco a tipo de mercado, o con el Bausparvertrag.',undefined,inm):inmuebleRefiCurrentCard(inm.refi))+
        inmuebleOptionCard('refiBanco','Refinanciar con banco',inm.refi.banco,(comb?(inm.refi.mantenerCuota===false?'A tipo de mercado, sobre el saldo pendiente.':'A tipo de mercado, sobre el saldo pendiente. Mantiene la misma cuota que ya se paga; cambia el plazo o el pago si quieres otra cosa.'):'A tipo de mercado, sobre el saldo pendiente.'),undefined,inm)+
        (inm.refi.estrategia==='refiA'
          ?inmuebleOptionCard('refiA','Badenia · '+inmuebleEstNombre(inm.refi.a,'A'),inm.refi.a,'Ahorro en paralelo hasta la fecha de refinanciación.',inm.refi.importeOriginal)
          :inmuebleOptionCard('refiB','Badenia · '+inmuebleEstNombre(inm.refi.b,'B'),inm.refi.b,'Ahorro en paralelo hasta la fecha de refinanciación.',inm.refi.importeOriginal))+
      '</div>'+
      '<div id="inm-results-wrap">'+(comb?inmuebleFinLine(inm):'')+inmuebleRefiResultsHTML(inm.refi,false,inm)+'</div>'
    : (!_inmAdv)?inmuebleCompraSimpleBody(inm)
    : '<div class="inm-paso"><b>①</b> La vivienda</div>'+inmuebleTopFieldsHTML(inm)+'<div class="inm-paso"><b>②</b> Bauspar frente al banco</div>'+inmuebleSituacionHTML(inm)+
      '<div class="inm-cmp-wrap inm-simple-only"><span class="inm-cmp-lab">Opción de Bausparvertrag</span></div>'+inmuebleStrategyToggle(inm.estrategia,[
        {key:'a',label:inmuebleEstNombre(inm.a,'A')},
        {key:'b',label:inmuebleEstNombre(inm.b,'B')}
      ])+
      '<div class="inm-adv">'+inmuebleCompareToggle(inm.comparar,(function(){ var e=(inm.estrategia==='b')?inm.b:inm.a; var pe=(inm.pagoIgual>0)?inm.pagoIgual:calcInmuebleOption(inmuebleFin(inm),e).cuotaAhorro; return inmuebleFin(inm)>0 && pe>calcInmuebleOption(inmuebleFin(inm),inm.banco).cuotaPrestamo+0.5; })(),inm.pagoIgual)+'</div>'+
      inmuebleCasosAporteHTML(inm.estrategia==='b'?'b':'a',inm.estrategia==='b'?inm.b:inm.a,inmuebleFin(inm),inm.banco.interesPrestamo)+
      inmuebleEscenariosHTML(inm.estrategia==='b'?'b':'a',inm.estrategia==='b'?inm.b:inm.a,inmuebleFin(inm),inm.escenarioElegido)+
      '<div class="inm-grid">'+
        (inm.estrategia==='a'
          ?inmuebleOptionCard('a','Bausparvertrag · '+inmuebleEstNombre(inm.a,'A'),inm.a,'Los años de ahorro son un supuesto: la asignación (Zuteilung) de la Bausparkasse no está garantizada. Valores de ejemplo — sustituye por la ilustración oficial.',inmuebleFin(inm))
          :inmuebleOptionCard('b','Bausparvertrag · '+inmuebleEstNombre(inm.b,'B'),inm.b,'Los años de ahorro son un supuesto: la asignación (Zuteilung) de la Bausparkasse no está garantizada. Valores de ejemplo — sustituye por la ilustración oficial.',inmuebleFin(inm)))+
        inmuebleOptionCard('banco','Banco directo',inm.banco,'Sin fase de ahorro: se financia el 100% desde el inicio. En la práctica alemana el tipo solo suele fijarse (Zinsbindung) durante parte del plazo, no todo — ver aviso más abajo.',undefined,inm)+
      '</div>'+
      '<div class="inm-paso"><b>③</b> El resultado</div><div id="inm-results-wrap">'+inmuebleResultadoCompraHTML(inm,_inmAdv)+'</div>';
  return ('<div class="ws-card '+(_inmAdv?'inm-adv-mode':'inm-simple')+'"><h3>Proyecto inmobiliario</h3>'+
    '<div class="inm-toprow">'+inmuebleModeToggle(inmuebleModoClave(inm))+'<div class="inm-actions"><button type="button" class="ws-cta inm-print" id="inm-pres-btn">Presentación</button><button type="button" class="ws-cta ghost inm-print" id="inm-print-btn">Imprimir informe</button><button type="button" class="ws-cta ghost inm-print inm-adv-btn" id="inm-adv-btn" aria-pressed="'+(_inmAdv?'true':'false')+'"><span class="inm-lab-open">Opciones avanzadas</span><span class="inm-lab-close">Ocultar opciones avanzadas</span></button></div></div>'+
    '<p class="ws-lead inm-simple-only"><span>'+(inm.modo==='refi'?(inm.refi.compraNueva?'Escribe el precio y el tipo del banco: el resto se calcula solo.':'Cuéntanos del crédito actual y el tipo del banco: el resto se calcula solo.'):'Indica el precio y a qué ritmo hace el Bausparvertrag: el camino del crédito se calcula solo.')+'</span> <span>Para ajustar fechas, pagos o amortización extra, pulsa «Opciones avanzadas».</span></p>'+
    '<p class="ws-lead inm-adv">'+(inm.modo==='refi'&&inm.refi.compraNueva
      ?'Compra hoy con una hipoteca bancaria y, a la vez, ahorra en un Bausparvertrag: cuando termina el tipo fijo, el préstamo del Bausparvertrag sustituye lo que queda de la hipoteca. Compara seguir con el banco, refinanciar con banco a tipo de mercado, o refinanciar con Badenia a un tipo fijado hoy. Cálculo orientativo con amortización estándar.'
      :inm.modo==='refi'
      ?'Compara seguir con el crédito actual, refinanciar con banco a tipo de mercado, o refinanciar con Badenia a un tipo fijo sobre el saldo pendiente. Cálculo orientativo con amortización estándar.'
      :'Compara financiar la compra con un Bausparvertrag (fase de ahorro a interés casi nulo + préstamo a tipo fijo pactado hoy) frente a una hipoteca bancaria directa a tipo de mercado. Cálculo orientativo con amortización estándar; la Bausparkasse asigna el préstamo real según su propio algoritmo colectivo, que puede variar el plazo de ahorro.')+'</p>'+
    '<p class="inm-eff-note inm-adv">El <b>interés efectivo del préstamo</b> mide la fase de préstamo y ya descuenta la comisión de apertura sobre lo que el cliente recibe (en el Bausparvertrag, la parte de la Abschlussgebühr proporcional al préstamo, como en la Modellrechnung de Badenia). Es el mismo método (interés actuarial/IRR) que usa la PAngV alemana, distinto del nominal que se introduce como dato. No sustituye la oferta vinculante con el Effektiver Jahreszins real que dará el banco o la Bausparkasse.</p>'+
    (inm.modo!=='refi'?'<p class="inm-eff-note inm-adv">Una hipoteca bancaria alemana casi nunca fija el tipo para todo el plazo: lo normal es una <b>Zinsbindung</b> de 10-15 años, tras la cual el saldo pendiente (<b>Restschuld</b>) se refinancia al tipo que haya entonces (<b>Anschlussfinanzierung</b>). La certeza de tipo durante todo el plazo que muestra "Banco directo" aquí es el caso favorable — coméntalo con el cliente si su horizonte real es más largo que la Zinsbindung que le ofrecerán.</p>':'')+
    body+
    (typeof fiscalCardHTML==='function'?fiscalCardHTML(rec):'')+
    '<div class="inm-adv inm-reset-wrap"><button type="button" class="inm-reset" id="inm-reset-btn">Restablecer valores por defecto</button></div>'+
  '</div>').replace('<!--INMLIVE-->',inmuebleLiveBancoHTML()).replace('<!--INMLIVEEST-->',inmuebleLiveEstHTML());
}

// Informe imprimible del Proyecto inmobiliario: reutiliza el overlay #afa-informe (mismo mecanismo
// y mismo @media print que el informe de AfA). Los resultados se generan con LAS MISMAS funciones que
// la pantalla (inmuebleResultsHTML / inmuebleRefiResultsHTML), así cifras, gráficas y textos
// coinciden exactamente; aquí solo se añade la cabecera de marca, los datos de partida y los
// supuestos y límites. El nombre del cliente solo sale si hay cliente (no en modo genérico).
function inmuebleLimitsHTML(inm){
  // Aviso discreto (solo si el valor es raro): un Guthabenzins de un Bausparvertrag ronda el 0,05 %; más de 0,5 % suele ser un dato mal puesto.
  var eAh=inm?((inm.modo==='refi')?((inm.refi.estrategia==='refiB')?inm.refi.b:inm.refi.a):((inm.estrategia==='b')?inm.b:inm.a)):null;
  var ahorroAlto=!!(eAh&&eAh.pct>0&&eAh.interesAhorro>0.5);
  var conCostes=!!(inm&&((inm.gastosPct||0)>0||(inm.capitalPropio||0)>0));
  return '<ul>'+
    '<li>Cálculo orientativo con amortización estándar: no es una oferta ni una cotización de ningún banco ni Bausparkasse.</li>'+
    '<li>Los años de ahorro son un supuesto: la asignación (Zuteilung) de la Bausparkasse no está garantizada y puede variar.</li>'+
    '<li>Los tipos de interés son datos introducidos, no pronósticos.</li>'+
    (ahorroAlto?'<li><span>El interés del ahorro indicado supera el 0,5 %, algo poco habitual en un Bausparvertrag.</span> <span>Confirma el valor con el contrato real.</span></li>':'')+
    (conCostes?'<li>No incluye alquiler, revalorización, impuestos ni lo que rendiría el ahorro en otra parte; los gastos de compra y el capital propio indicados solo cambian el importe a financiar.</li>':'<li>No incluye alquiler, revalorización, impuestos, gastos de compra ni lo que rendiría el ahorro en otra parte.</li>')+
    '<li>Para decidir hace falta la ilustración oficial de la Bausparkasse (Modellrechnung) y la oferta vinculante con el interés efectivo anual.</li>'+
  '</ul>';
}

// Diapositiva "Preguntas habituales": objeciones frecuentes con respuesta corta y neutra (sin cifras ni promesas). Cada frase va en su propio <span> para que se traduzca.
var INM_FAQ=[
  ['¿Puedo devolver el préstamo Bauspar antes de tiempo?',['Sí: el préstamo Bauspar se puede amortizar total o parcialmente en cualquier momento, sin penalización.','El préstamo puente (prefinanciación o crédito intermedio) es distinto: durante su tipo fijo no se puede amortizar antes sin indemnización.']],
  ['¿Qué garantías pide la Bausparkasse?',['Basta una garantía en segundo rango, así que el primero queda libre para el banco.','En importes pequeños puede no hacer falta garantía sobre la vivienda; la Bausparkasse confirma el límite.']],
  ['Un conocido me ha dicho que tiene una oferta mejor.',['Comparar bien es justo lo que buscamos: se ponen las dos ofertas con el mismo importe, el mismo plazo y el mismo periodo de tipo fijo.','Hay que incluir también las comisiones y la deuda que queda al terminar el tipo fijo.','Con los mismos supuestos la comparación es justa.']],
  ['¿Por qué piden tantos documentos?',['El banco debe comprobar ingresos, gastos y el inmueble antes de conceder el préstamo.','Tener todo preparado desde el principio acorta el proceso y evita retrasos.']],
  ['¿Por qué no elegir un tipo fijo más corto, que suele ser más barato?',['Un tipo fijo más corto suele tener un interés menor, pero al terminar hay que refinanciar al tipo que haya entonces y la cuota puede subir.','Uno más largo cuesta algo más hoy y da más seguridad.','Depende de cuánta incertidumbre quiera asumir el cliente.']],
  ['¿Qué pasa si los tipos suben cuando termine el tipo fijo?',['La cuota puede subir.','Por eso conviene saber cuánta deuda quedará pendiente (la gráfica y la tarjeta del banco la muestran) y decidir con tiempo cómo cubrirla: con ahorro, con pagos extra de amortización o con un Bausparvertrag.','Ninguna opción elimina el riesgo por completo.']]
];
function inmuebleFaqHTML(){
  return '<div class="inm-faq">'+INM_FAQ.map(function(f){
    return '<div class="inm-faq-item"><h5>'+f[0]+'</h5><p>'+f[1].map(function(t){ return '<span>'+t+'</span>'; }).join(' ')+'</p></div>';
  }).join('')+'</div>';
}

// Años para pantalla y presentación: redondeados (al año entero desde 5 años, al medio año por debajo) para no aparentar una precisión
// que el cálculo no tiene. El informe (_inmInforme) conserva un decimal.
var _inmInforme=false;
function inmuebleAnios(meses){
  if(_inmInforme) return fmtAnos(meses);
  // A partir de 5 años, años enteros; entre medio año y 5, un decimal (así 43 meses salen como 3,6 años y no como 3,5); por debajo, medios años.
  var m=meses/12, r=(m>=5)?Math.round(m):(m>=0.5?Math.round(m*10)/10:Math.round(m*2)/2);
  if(r<=0) return 'menos de medio año';
  return String(r).replace('.',',')+(r===1?' año':' años');
}
// Igual, con "unos" delante cuando está redondeado ("unos 14 años"); en el informe, el valor con decimal sin más.
function inmuebleAniosUnos(meses){
  var t=inmuebleAnios(meses);
  return (_inmInforme||t==='menos de medio año')?t:('unos '+t);
}
// Duración bajo una cifra de la presentación ("durante 10,1 años"); vacío si el préstamo no se amortiza.
function inmuebleSubDur(meses,noAmortiza){ return (noAmortiza||!(meses>0))?'':'durante '+inmuebleAniosUnos(meses); }
// Miles con punto, como eur() ("1.090"); las cifras editables de la presentación se leen igual que el resto.
function inmuebleMiles(n){ return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,'.'); }
function inmuebleBigs(items){
  return '<div class="inm-bigs">'+items.map(function(i){
    var v=(i[2]&&i[2].t==='date')?'<b><input type="date" class="inm-pres-pago inm-pres-date" data-pres-pago="'+i[2].f+'" value="'+esc(i[2].v)+'"></b>':i[2]?'<b><input type="text" inputmode="decimal" class="inm-pres-pago inm-pres-pago-big" data-pres-pago="'+i[2].f+'" value="'+esc(_presRawPago[i[2].f]!=null?_presRawPago[i[2].f]:(i[2].u==='%'?String(Math.round(i[2].v*100)/100).replace('.',','):inmuebleMiles(i[2].v)))+'"> '+(i[2].u||'€/mes')+'</b>':'<b>'+i[1]+'</b>';
    return '<div class="inm-big">'+v+'<span>'+i[0]+'</span>'+((i[2]&&i[2].sub)?'<div class="inm-big-sub">'+i[2].sub+'</div>':'')+'</div>'; }).join('')+'</div>';
}

function inmuebleFmtPct(x){ return String(Math.round((x||0)*100)/100).replace('.',',')+'%'; }

function inmuebleFmtFecha(iso){ var d=iso?new Date(iso+'T00:00:00'):null; return (d&&!isNaN(d.getTime()))?d.toLocaleDateString('es-DE'):'—'; }

// Datos de partida (informe) para Comprar o Refinanciar.
function inmuebleDatosHTML(inm){
  function row(k,v){ return '<div class="afa-inf-row"><span>'+k+'</span><b>'+v+'</b></div>'; }
  var pct=inmuebleFmtPct;
  // Cifras del Bausparvertrag editables en la vista previa (Sonderzahlung anual; interés del ahorro); se imprimen como texto.
  // La Sonderzahlung sin valor se oculta al imprimir (clase vacio).
  function rowEdit(label,opt,field,v,suf,vacioSiCero){
    var txt=(v>0||!vacioSiCero)?String(Math.round(v*100)/100).replace('.',','):'';
    return '<div class="afa-inf-row inm-inf-opt'+((vacioSiCero&&!(v>0))?' vacio':'')+'"><span>'+label+'</span><b><input type="text" inputmode="decimal" class="inm-inf-in" data-inf-opt="'+opt+'" data-inf-field="'+field+'" value="'+txt+'" placeholder="0"> '+suf+'</b></div>';
  }
  function rowSonder(cfg){ return (cfg.pct>0)?rowEdit('Pago extra anual al ahorro','bs','sonderAhorro',cfg.sonderAhorro||0,'€/año',true):''; }
  function rowInteresAhorro(cfg){ return rowEdit('Interés del ahorro','bs','interesAhorro',cfg.interesAhorro||0,'%',false); }
  // Filas "Plazo del préstamo" y "Pago mensual del cliente" del banco: salen del último cálculo de resultados (_inmLiveBanco).
  function rowsBancoPlazo(){
    var r=_inmLiveBanco; if(!r||!(r.capitalPrestamo>0)||r.noAmortiza) return '';
    return row('Plazo del préstamo',inmuebleAnios(r.mesesPrestamo))+row('Pago mensual del cliente',eur(r.cuotaPrestamo)+'/mes');
  }
  function rowInteresPrestamo(opt,cfg){ return rowEdit('Interés del préstamo',opt,'interesPrestamo',cfg.interesPrestamo||0,'%',false); }
  if(inm.modo==='refi'&&inm.refi.compraNueva){
    var rc=inm.refi, estC=(rc.estrategia==='refiB')?rc.b:rc.a;
    return '<div class="afa-inf-sec"><h4>Datos de la simulación</h4>'+row('Precio del inmueble',eur(inm.precio))+inmuebleInformeCostesRows(inm,row)+row('Importe a financiar',eur(inmuebleFin(inm)))+row('Interés de la compra',pct(inm.banco.interesPrestamo))+row('Mes de inicio',inmuebleMesAnio(0))+row('Fecha de refinanciación',inmuebleFmtFecha(fechaRefiEfectiva(rc)))+
      '</div><div class="afa-inf-sec"><h4>Refinanciar con banco</h4>'+rowInteresPrestamo('banco',rc.banco)+row('Vigencia del tipo (Zinsbindung)',inmuebleAnios((rc.banco.zinsbindung||0)*12))+rowsBancoPlazo()+
      '</div><div class="afa-inf-sec"><h4>Bausparvertrag</h4>'+row('% ahorrado',pct(estC.pct))+rowInteresAhorro(estC)+rowInteresPrestamo('bs',estC)+row('Comisión de apertura',pct(estC.comision))+rowSonder(estC)+'</div>';
  }
  if(inm.modo==='refi'){
    var rf=inm.refi, rem=calcRefiRemaining(rf), estCfg=(rf.estrategia==='refiB')?rf.b:rf.a;
    return '<div class="afa-inf-sec"><h4>Datos de la simulación</h4>'+
      row('Crédito original',eur(rf.importeOriginal))+row('Interés original',pct(rf.interesOriginal))+row('Plazo original',inmuebleAnios((rf.plazoOriginal||0)*12))+
      row('Fecha de inicio',inmuebleFmtFecha(rf.fechaInicio))+row('Saldo pendiente hoy',eur(rem.saldoPendiente))+row('Fecha de refinanciación',inmuebleFmtFecha(fechaRefiEfectiva(rf)))+
      '</div><div class="afa-inf-sec"><h4>Refinanciar con banco</h4>'+rowInteresPrestamo('banco',rf.banco)+row('Vigencia del tipo (Zinsbindung)',inmuebleAnios((rf.banco.zinsbindung||0)*12))+rowsBancoPlazo()+
      '</div><div class="afa-inf-sec"><h4>Bausparvertrag</h4>'+row('% ahorrado',pct(estCfg.pct))+rowInteresAhorro(estCfg)+rowInteresPrestamo('bs',estCfg)+row('Comisión de apertura',pct(estCfg.comision))+rowSonder(estCfg)+'</div>';
  }
  var e=(inm.estrategia==='b')?inm.b:inm.a, rE=calcInmuebleOption(inmuebleFin(inm),e);
  return '<div class="afa-inf-sec"><h4>Datos de la simulación</h4>'+row('Precio del inmueble',eur(inm.precio))+inmuebleInformeCostesRows(inm,row)+(inmuebleFin(inm)!==inm.precio?row('Importe a financiar',eur(inmuebleFin(inm))):'')+row('Mes de inicio',inmuebleMesAnio(0))+row('Cómo comparar',inm.comparar==='igual'?'Mismo pago mensual':'Cada camino como es')+
    '</div><div class="afa-inf-sec"><h4>Bausparvertrag</h4>'+row('% ahorrado',pct(e.pct))+row('Años de ahorro',inmuebleAnios(rE.mesesAhorro))+rowInteresAhorro(e)+rowInteresPrestamo('bs',e)+row('Plazo del préstamo',inmuebleAnios(rE.mesesPrestamo))+row('Comisión de apertura',pct(e.comision))+rowSonder(e)+
    '</div><div class="afa-inf-sec"><h4>Banco directo</h4>'+rowInteresPrestamo('banco',inm.banco)+row('Vigencia del tipo (Zinsbindung)',inmuebleAnios((inm.banco.zinsbindung||0)*12))+rowsBancoPlazo()+'</div>';
}

// Informe A4: cada hoja es un bloque .inm-page con salto de página propio y sin cortes internos
// (ver CSS); los resultados salen de las mismas funciones que la pantalla.
function buildInmuebleInforme(rec){
  _inmInforme=true;
  try{ return buildInmuebleInformeCore(rec); } finally{ _inmInforme=false; }
}
function buildInmuebleInformeCore(rec){
  var inm=normalizeInmueble(rec), generic=(rec.id==='aoraes_generic');
  _inmInicio=inm.inicio||'';
  var fecha=new Date().toLocaleDateString('es-DE');
  var P=(inm.modo==='refi')?inmuebleRefiResultsHTML(inm.refi,true,inm):inmuebleResultsHTML(inmuebleFin(inm),inm,true);
  function foot(){ return '<div class="inm-inf-foot"><span>Modelo de cálculo: proyecto inmobiliario</span> <span>v2 · '+fecha+'</span></div>'; }
  function page(inner){ return '<section class="inm-page">'+inner+foot()+'</section>'; }
  var brand='<div class="afa-inf-brand"><img src="./logo-icon-gold.png" alt=""><div><div style="font-family:\'Fraunces\',serif;font-size:15px;color:var(--navy)">AORAES</div><span>Departamento Español</span></div></div>'+
    '<div class="afa-inf-title">Informe del proyecto inmobiliario</div>'+
    '<div class="afa-inf-sub">'+(generic?'<span>Simulación sin cliente</span>':'<span data-no-i18n>'+esc(rec.name||'Cliente')+'</span>')+' · '+fecha+'</div>';
  var limits='<div class="afa-inf-sec inm-inf-limits"><h4>Supuestos y límites</h4>'+inmuebleLimitsHTML(inm)+'</div>';
  // Primera hoja = resumen para el cliente (titular, gráfica y preguntas habituales); el detalle va detrás como anexo.
  var faq='<div class="afa-inf-sec inm-inf-faq"><h4>Preguntas habituales</h4>'+inmuebleFaqHTML()+'</div>';
  // Fiscalidad aproximada (solo si el perfil fiscal tiene sueldo bruto): misma estimación orientativa que la pantalla, con sus avisos.
  var fisc=(typeof fiscalEstimacionHTML==='function'&&rec.fiscal)?fiscalEstimacionHTML(rec.fiscal):'';
  var pages=[page(brand+P.frase+P.curvaSolo+faq),
             page('<div class="inm-inf-data">'+inmuebleDatosHTML(inm)+'</div>'+(P.hitos||'')+(P.capacidad||'')+fisc+limits),
             page('<div class="afa-inf-sec"><h4>Resultados</h4></div>'+P.cards)];
  _infRec=rec;
  return '<div class="inm-inf">'+pages.join('')+'</div>';
}

// Diapositivas de la presentación: una idea por pantalla, cifras grandes, mismas funciones.
function buildInmuebleSlides(rec){
  var inm=normalizeInmueble(rec); _inmInicio=inm.inicio||'';
  var limits='<div class="inm-pres-limits">'+inmuebleLimitsHTML(inm)+'</div>';
  var sl=[];
  if(inm.modo==='refi'){
    var P=inmuebleRefiResultsHTML(inm.refi,true,inm), rf=inm.refi;
    var combP=!!rf.compraNueva;
    sl.push({t:combP?'Tu compra':'Tu crédito actual',h:combP?inmuebleBigs([['Precio del inmueble',eur(inm.precio)],['Importe a financiar',eur(rf.importeOriginal)],['Fecha de refinanciación',inmuebleFmtFecha(fechaRefiEfectiva(rf))],['Interés del banco',inmuebleFmtPct(rf.interesOriginal)]]):inmuebleBigs([['Saldo pendiente hoy',eur(P.rem.saldoPendiente),{f:'saldoHoy',v:P.rem.saldoPendiente,u:'€'}],['Fecha de refinanciación',inmuebleFmtFecha(fechaRefiEfectiva(rf)),{f:'fechaRefi',v:fechaRefiEfectiva(rf),t:'date'}],['Crédito original',eur(rf.importeOriginal),{f:'importeOriginal',v:rf.importeOriginal,u:'€'}],['Interés original',inmuebleFmtPct(rf.interesOriginal),{f:'interesOriginal',v:rf.interesOriginal,u:'%'}]])});
    var cuotasR=[combP?['Cuota del banco',eur(P.rem.cuotaOriginal)+'/mes']:['Cuota actual',eur(P.rem.cuotaOriginal)+'/mes',{f:'cuotaActual',v:P.rem.cuotaOriginal,sub:inmuebleSubDur(P.rem.mesesRestantes)}]];
    if(P.rEst.cuotaAhorro>0){ cuotasR.push(['Cuota ahorro',eur(P.rEst.cuotaAhorro)+'/mes',{f:'pagoAhorro',v:P.rEst.cuotaAhorro,sub:inmuebleSubDur(P.rEst.mesesAhorro)}]); var eCfgR=(rf.estrategia==='refiB')?rf.b:rf.a; cuotasR.push(['Interés del ahorro',inmuebleFmtPct(eCfgR.interesAhorro),{f:'interesAhorro',v:eCfgR.interesAhorro||0,u:'%'}]); cuotasR.push(['Pago extra anual al ahorro',eur(eCfgR.sonderAhorro||0)+'/año',{f:'sonderAhorro',v:eCfgR.sonderAhorro||0,u:'€/año'}]); }
    cuotasR.push(['Cuota préstamo',eur(P.rEst.cuotaPrestamo)+'/mes',{f:'pagoPrestamo',v:P.rEst.cuotaPrestamo,sub:inmuebleSubDur(P.rEst.mesesPrestamo,P.rEst.noAmortiza)}]);
    cuotasR.push(['Refinanciar con banco',eur(P.rBanco.cuotaPrestamo)+'/mes',{f:'pagoPre',v:P.rBanco.cuotaPrestamo,sub:inmuebleSubDur(P.rBanco.mesesPrestamo,P.rBanco.noAmortiza)}]);
    sl.push({t:'Tu pago cada mes',h:inmuebleBigs(cuotasR)});
    if(P.capacidad) sl.push({t:'Capacidad de pago',h:P.capacidad});
    if(P.roadmap) sl.push({t:'Tu camino, paso a paso',h:P.roadmap});
    sl.push({t:'Cuánto debes con el tiempo',h:P.curva});
    sl.push({t:'Comparación',h:P.frase+P.cards});
    sl.push({t:'Preguntas habituales',h:inmuebleFaqHTML()});
    sl.push({t:'Qué tener en cuenta',h:limits});
  } else {
    var Q=inmuebleResultsHTML(inmuebleFin(inm),inm,true), rE=Q.rEst, rk=Q.rk;
    sl.push({t:'La propiedad',h:inmuebleBigs([['Precio del inmueble',eur(inm.precio)],].concat(inmuebleFin(inm)!==inm.precio?[['Importe a financiar',eur(inmuebleFin(inm))]]:[]).concat([['Mes de inicio',inmuebleMesAnio(0)],['Años de ahorro',inmuebleAnios(rE.mesesAhorro)],['Banco directo',inmuebleFmtPct(inm.banco.interesPrestamo)]]))});
    var cuotas=[]; if(rE.cuotaAhorro>0){ cuotas.push(['Cuota ahorro',eur(rE.cuotaAhorro)+'/mes',{f:'pagoAhorro',v:rE.cuotaAhorro,sub:inmuebleSubDur(rE.mesesAhorro)}]); var eCfg=(inm.estrategia==='b')?inm.b:inm.a; if(eCfg.sonderAhorro>0) cuotas.push(['Pago extra anual al ahorro',eur(eCfg.sonderAhorro)+'/año',{f:'sonderAhorro',v:eCfg.sonderAhorro,u:'€/año'}]); } cuotas.push(['Cuota préstamo',eur(rE.cuotaPrestamo)+'/mes',{f:'pagoPrestamo',v:rE.cuotaPrestamo,sub:inmuebleSubDur(rE.mesesPrestamo,rE.noAmortiza)}]); cuotas.push(['Banco directo',eur(rk.cuotaPrestamo)+'/mes',{f:(inm.comparar==='igual'?'pagoIgual':'pagoPre'),v:rk.cuotaPrestamo,sub:inmuebleSubDur(rk.mesesPrestamo,rk.noAmortiza)}]);
    sl.push({t:'Tu pago cada mes',h:inmuebleBigs(cuotas)});
    if(Q.capacidad) sl.push({t:'Capacidad de pago',h:Q.capacidad});
    if(Q.roadmap) sl.push({t:'Tu camino, paso a paso',h:Q.roadmap});
    sl.push({t:'Cuánto debes con el tiempo',h:Q.curva});
    sl.push({t:'Comparación',h:Q.frase+Q.cards});
    sl.push({t:'Preguntas habituales',h:inmuebleFaqHTML()});
    sl.push({t:'Qué tener en cuenta',h:limits});
  }
  return sl;
}

var _presSlides=[], _presIdx=0, _presRec=null, _infRec=null;

function presFit(){
  var st=document.getElementById('inm-pres-stage'), inn=document.getElementById('inm-pres-inner'); if(!st||!inn) return;
  // Pantallas estrechas (móvil): sin lienzo escalado de 1000 px; la diapositiva ocupa el ancho real y se desplaza en vertical, con letra legible.
  var ovp=document.getElementById('inm-pres'), compacto=(st.clientWidth>0&&st.clientWidth<700);
  if(ovp) ovp.classList.toggle('pres-compact',compacto);
  if(compacto){ inn.style.transform='none'; inn.style.width='auto'; inn.style.left='0'; inn.style.top='0'; return; }
  inn.style.transform='none'; inn.style.width='1000px';
  var h=inn.offsetHeight, sc=Math.min(st.clientWidth/1000*0.97, st.clientHeight/Math.max(h,1)*0.97, 1.5);
  inn.style.transform='scale('+sc+')';
  inn.style.left=Math.max(0,(st.clientWidth-1000*sc)/2)+'px'; inn.style.top=Math.max(0,(st.clientHeight-h*sc)/2)+'px';
}

function presShow(i){
  if(!_presSlides.length) return;
  _presIdx=Math.max(0,Math.min(_presSlides.length-1,i));
  var sl=_presSlides[_presIdx];
  document.getElementById('inm-pres-title').textContent=sl.t;
  document.getElementById('inm-pres-inner').innerHTML=sl.h;
  document.getElementById('inm-pres-dots').innerHTML=_presSlides.map(function(_,k){ return '<i class="'+(k===_presIdx?'on':'')+'" data-pres-go="'+k+'"></i>'; }).join('');
  document.getElementById('inm-pres-prev').disabled=(_presIdx===0);
  document.getElementById('inm-pres-next').disabled=(_presIdx===_presSlides.length-1);
  presFit(); setTimeout(presFit,80);
}

var _presOpener=null, _infOpener=null;
function presOpen(rec){
  _presOpener=document.activeElement;
  _presRec=rec; _presSlides=buildInmuebleSlides(rec); var ov=document.getElementById('inm-pres'); ov.hidden=false; presShow(0);
  var cb=document.getElementById('inm-pres-close'); if(cb) try{ cb.focus(); }catch(e){}
}

function presClose(){
  var ov=document.getElementById('inm-pres'); if(ov.hidden) return; ov.hidden=true;
  _presRawPago={};
  inmuebleRedibujar();
  try{ if(document.fullscreenElement) document.exitFullscreen(); }catch(e){}
  // Devuelve el foco a lo que abrió la presentación (el bloque se vuelve a pintar, así que se busca el botón por su id).
  var op=_presOpener&&_presOpener.id?document.getElementById(_presOpener.id):null; _presOpener=null; if(op) try{ op.focus(); }catch(e){}
}

// Semáforo del capital propio (ver inmuebleCapitalNivel en calc.js): clase CSS y tooltip con el porcentaje.
function inmuebleCapitalClase(inm){ var n=inmuebleCapitalNivel(inm).nivel; return n?(' cap-'+n):''; }
function inmuebleCapitalTitulo(inm){
  var c=inmuebleCapitalNivel(inm); if(!c.nivel) return '';
  return ' title="Capital propio: '+String(Math.round(c.pct*10)/10).replace('.',',')+' % del precio"';
}
function inmuebleMarcarCapital(inm){
  var el=document.getElementById('inm-capital'); if(!el) return;
  var n=inmuebleCapitalNivel(inm).nivel;
  ['rojo','amarillo','verde'].forEach(function(x){ el.classList.toggle('cap-'+x,x===n); });
  var t=inmuebleCapitalTitulo(inm); if(t) el.setAttribute('title',t.slice(8,-1)); else el.removeAttribute('title');
}
// Redibuja el bloque entero conservando lo que la persona tenía abierto (los details: «Ver detalle», gastos, fiscal…) y la posición de la página.
// Antes cada clic (cambiar la línea de la gráfica, elegir un Bausparvertrag…) lo pintaba todo de nuevo y volvía a cerrar el detalle.
function inmuebleRedibujar(){
  var sec=document.getElementById('sec-inmueble'); if(!sec||!APP_HOST.wsRec) return;
  var y=window.pageYOffset, estado={}, vistos={};
  function clave(d){ var b=d.id||d.className; vistos[b]=(vistos[b]||0)+1; return b+'#'+vistos[b]; }
  Array.prototype.forEach.call(sec.querySelectorAll('details'),function(d){ estado[clave(d)]=d.open; });
  sec.innerHTML=inmuebleBlock(APP_HOST.wsRec);
  vistos={};
  Array.prototype.forEach.call(sec.querySelectorAll('details'),function(d){ var k=clave(d); if(k in estado) d.open=estado[k]; });
  window.scrollTo(0,y);
}
function refreshInmuebleResults(forzarRitmo){
  if(!APP_HOST.wsRec||!APP_HOST.wsRec.inmueble) return;
  var inm=normalizeInmueble(APP_HOST.wsRec);
  var el=document.getElementById('inm-results-wrap'); if(!el) return;
  if(inm.modo==='refi'){
    el.innerHTML=(inm.refi.compraNueva?inmuebleFinLine(inm):'')+inmuebleRefiResultsHTML(inm.refi,false,inm);
    var sw=document.getElementById('inm-refi-saldo-wrap'); if(sw) sw.innerHTML=inmuebleRefiSaldoHTML(inm.refi);
  } else {
    var det=el.querySelector('.inm-ver-detalle'), abiertas=Array.prototype.map.call(el.querySelectorAll('details.inm-sec'),function(d){ return d.open; });
    el.innerHTML=_inmAdv?inmuebleResultadoCompraHTML(inm,det?det.open:_inmAdv):inmuebleResultadoSimpleHTML(inm);
    var resm=document.getElementById('inm-resumen'); if(resm&&!_inmAdv) resm.innerHTML=_inmTitular;
    Array.prototype.forEach.call(el.querySelectorAll('details.inm-sec'),function(d,i){ if(abiertas[i]) d.open=true; });
    // Preguntas de ritmo: se redibujan salvo que el cursor esté escribiendo en ellas.
    var rit=document.querySelector('.inm-ritmo');
    if(rit&&(forzarRitmo===true||!rit.contains(document.activeElement))){
      var mrAbierto=!!(rit.querySelector('.inm-mr-det')&&rit.querySelector('.inm-mr-det').open);
      rit.outerHTML=inmuebleRitmoHTML(inm);
      var mrNuevo=document.querySelector('.inm-mr-det'); if(mrNuevo&&mrAbierto) mrNuevo.open=true;
    }
    // Las sugerencias dependen del precio y de la cuota: se actualizan al cambiar cualquier dato (este bloque no tiene campos de texto).
    var situ=document.querySelector('.inm-situ'); if(situ) situ.outerHTML=inmuebleSituacionHTML(inm);
  }
  inmuebleUpdateLiveBanco();
  inmuebleMarcarCapital(inm);
}

function persistInmueble(){
  if(!APP_HOST.wsId||!APP_HOST.wsRec||!APP_HOST.wsRec.inmueble) return;
  var arr=APP_HOST.readLocalClientsRaw();
  for(var i=0;i<arr.length;i++){
    if(arr[i].id===APP_HOST.wsId){ arr[i].inmueble=APP_HOST.wsRec.inmueble; arr[i].savedAt=new Date().toISOString(); break; }
  }
  try{ localStorage.setItem(APP_HOST.CLIENTS_KEY,JSON.stringify(arr)); }catch(e){ console.error('AORAES: fallo al guardar el proyecto inmobiliario',e); }
  APP_HOST.writeClientFile(APP_HOST.wsId);
}

function scheduleInmuebleSave(){
  if(inmSaveTimer) clearTimeout(inmSaveTimer);
  inmSaveTimer=setTimeout(persistInmueble,500);
}

// Si se navega fuera del Proyecto inmobiliario (otro cliente, "Volver a la cartera", o se cierra
// la pestaña) antes de que salte scheduleInmuebleSave, el timer pendiente se queda apuntando a un
// wsId/wsRec que para entonces ya cambiaron — el guardado real nunca llega a ejecutarse y la
// edición se pierde en silencio. flushInmuebleSave() fuerza ese guardado ANTES de que wsId/wsRec
// cambien de valor.
function flushInmuebleSave(){
  if(inmSaveTimer){ clearTimeout(inmSaveTimer); inmSaveTimer=null; persistInmueble(); }
}

window.addEventListener('beforeunload',flushInmuebleSave);
window.addEventListener('pagehide',flushInmuebleSave);
document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='hidden') flushInmuebleSave(); });

// Eventos de clic y de teclado de la pantalla del módulo: index.html los llama antes de sus propias ramas y, si devuelven true, ya está atendido.
function inmuebleOnClick(e){
  if(typeof fiscalOnClick==='function'&&fiscalOnClick(e)) return true;   // perfil fiscal (fiscal-ui.js)
  if(e.target.closest('#inm-reset-btn')){
    // Vuelve el proyecto (del modo actual y del otro) a los valores de partida; pide confirmación porque se pierden los cambios.
    if(!APP_HOST.wsRec||!APP_HOST.wsRec.inmueble) return true;
    if(!confirm('¿Restablecer todos los valores de este proyecto a los de partida? Se pierden los cambios hechos.')) return true;
    var nuevoI=defaultInmueble(); nuevoI.modo=APP_HOST.wsRec.inmueble.modo; nuevoI.refi.compraNueva=!!(APP_HOST.wsRec.inmueble.refi&&APP_HOST.wsRec.inmueble.refi.compraNueva); APP_HOST.wsRec.inmueble=nuevoI; normalizeInmueble(APP_HOST.wsRec);
    var secRs=document.getElementById('sec-inmueble'); if(secRs) secRs.innerHTML=inmuebleBlock(APP_HOST.wsRec);
    scheduleInmuebleSave();
    return true;
  }
  var cModo=e.target.closest('#inm-results-wrap [data-curva-modo]');
  if(cModo){
    if(!APP_HOST.wsRec||!APP_HOST.wsRec.inmueble) return true;
    inmuebleSetCurvaModo(normalizeInmueble(APP_HOST.wsRec),cModo.getAttribute('data-curva-modo'));
    inmuebleRedibujar();
    scheduleInmuebleSave();
    return true;
  }
  var cUsar=e.target.closest('#inm-results-wrap [data-inm-usar-cuota]');
  if(cUsar){
    // Fija como pago mensual de ahorro del Bausparvertrag elegido la cuota que encaja según la ficha.
    if(!APP_HOST.wsRec||!APP_HOST.wsRec.inmueble) return true;
    var inmU=normalizeInmueble(APP_HOST.wsRec), sugU=inmuebleCuotaSugerida(inmU,inmuebleRestarSug(inmU));
    if(sugU&&sugU.tope>0){
      var cfgU=(inmU.modo==='refi')?((inmU.refi.estrategia==='refiB')?inmU.refi.b:inmU.refi.a):((inmU.estrategia==='b')?inmU.b:inmU.a);
      cfgU.pagoAhorro=sugU.tope;
      inmuebleRedibujar();
      scheduleInmuebleSave();
    }
    return true;
  }
  var cTipo=e.target.closest('#inm-results-wrap [data-curva-tipo]');
  if(cTipo){
    // Encender/apagar una línea de banco de la gráfica (se guarda en la ficha: la presentación y el informe lo respetan).
    if(!APP_HOST.wsRec||!APP_HOST.wsRec.inmueble) return true;
    inmuebleToggleCurvaTipo(normalizeInmueble(APP_HOST.wsRec),parseFloat(cTipo.getAttribute('data-curva-tipo')));
    refreshInmuebleResults(); scheduleInmuebleSave();
    return true;
  }
  var resc=e.target.closest('[data-inm-escenario]');
  if(resc){ var cardEsc=document.querySelector('.inm-card[data-inm-card="'+resc.getAttribute('data-inm-cardopt')+'"]'); var patch=inmuebleEscenarioBauspar(resc.getAttribute('data-inm-escenario'),parseFloat(resc.getAttribute('data-inm-bsum'))||0);
    Object.keys(patch).forEach(function(k){ var inpE=cardEsc&&cardEsc.querySelector('[data-inm-field="'+k+'"]'); if(inpE){ inpE.value=patch[k]; inpE.dispatchEvent(new Event('input',{bubbles:true})); } });
    if(APP_HOST.wsRec){ normalizeInmueble(APP_HOST.wsRec).escenarioElegido=resc.getAttribute('data-inm-escenario'); inmuebleRedibujar(); scheduleInmuebleSave(); } return true; }
  var rMrQ=e.target.closest('[data-inm-mr-quitar]');
  if(rMrQ){ if(!APP_HOST.wsRec) return true; var inmQ=normalizeInmueble(APP_HOST.wsRec), oQ=rMrQ.getAttribute('data-inm-mr-quitar'); if(inmQ[oQ]){ delete inmQ[oQ].asigFecha; inmuebleAplicarAsig(inmQ,oQ); refreshInmuebleResults(true); scheduleInmuebleSave(); } return true; }
  var rBase=e.target.closest('[data-inm-base]');
  if(rBase){ if(!APP_HOST.wsRec) return true; var inmBa=normalizeInmueble(APP_HOST.wsRec); inmBa.baseBauspar=(rBase.getAttribute('data-inm-base')==='resto')?'resto':'precio'; inmuebleRedibujar(); scheduleInmuebleSave(); return true; }
  var rUso=e.target.closest('[data-inm-uso]');
  if(rUso){ if(!APP_HOST.wsRec) return true; normalizeInmueble(APP_HOST.wsRec).usoPropio=(rUso.getAttribute('data-inm-uso')==='1'); inmuebleRedibujar(); scheduleInmuebleSave(); return true; }
  var rSug=e.target.closest('[data-inm-sugerir]');
  if(rSug){ if(!APP_HOST.wsRec) return true; var inmS=normalizeInmueble(APP_HOST.wsRec), v=parseFloat(rSug.getAttribute('data-inm-valor'))||0, k=rSug.getAttribute('data-inm-sugerir');
    if(k==='capital') inmS.capitalPropio=v; else if(k==='ingreso') inmS.ingresoNeto=v; else if(k==='gastos') inmS.gastosPct=v; else if(k==='ahorro') ((inmS.estrategia==='b')?inmS.b:inmS.a).pagoAhorro=v;
    inmuebleRedibujar(); scheduleInmuebleSave(); return true; }
  var rcaso=e.target.closest('[data-inm-caso]');
  if(rcaso){ var cardCaso=document.querySelector('.inm-card[data-inm-card="'+rcaso.getAttribute('data-inm-cardopt')+'"]'); var patchC=inmuebleCasoAporte(rcaso.getAttribute('data-inm-caso'),parseFloat(rcaso.getAttribute('data-inm-bsum'))||0);
    if(!cardCaso){ // vista simple: no hay tarjeta del contrato, el caso se escribe directamente en el modelo
      if(APP_HOST.wsRec){ var inmCS=normalizeInmueble(APP_HOST.wsRec), oCS=rcaso.getAttribute('data-inm-cardopt'); if(inmCS[oCS]){ Object.keys(patchC).forEach(function(k){ inmCS[oCS][k]=patchC[k]; }); refreshInmuebleResults(true); scheduleInmuebleSave(); } }
      return true; }
    Object.keys(patchC).forEach(function(k){ var inpC=cardCaso&&cardCaso.querySelector('[data-inm-field="'+k+'"]'); if(inpC){ inpC.value=patchC[k]; inpC.dispatchEvent(new Event('input',{bubbles:true})); } }); return true; }
  var rt=e.target.closest('[data-inm-quickfield]');
      if(rt){ var card=rt.closest('.inm-card'); var inp=card&&card.querySelector('[data-inm-field="'+rt.getAttribute('data-inm-quickfield')+'"]'); if(inp){ inp.value=rt.getAttribute('data-inm-quickval'); inp.dispatchEvent(new Event('input',{bubbles:true})); } return true; }
      var md=e.target.closest('[data-inm-mode]');
      if(md){
        if(!APP_HOST.wsRec) return true;
        var inmM=normalizeInmueble(APP_HOST.wsRec), claveM=md.getAttribute('data-inm-mode');
        inmM.modo=(claveM==='compra')?'compra':'refi'; if(claveM!=='compra') inmM.refi.compraNueva=(claveM==='comb'); if(claveM==='comb') delete inmM.refi.mantenerCuota;
        normalizeInmueble(APP_HOST.wsRec);
        var sec=document.getElementById('sec-inmueble'); if(sec) sec.innerHTML=inmuebleBlock(APP_HOST.wsRec);
        scheduleInmuebleSave();
        return true;
      }
      var cuB=e.target.closest('[data-inm-cuando]');
      if(cuB){
        if(!APP_HOST.wsRec) return true;
        normalizeInmueble(APP_HOST.wsRec).cuando=cuB.getAttribute('data-inm-cuando');
        normalizeInmueble(APP_HOST.wsRec);
        inmuebleRedibujar();
        scheduleInmuebleSave();
        return true;
      }
      var gB=e.target.closest('[data-inm-gastos-act]');
      if(gB){
        if(!APP_HOST.wsRec) return true;
        var inmGB=normalizeInmueble(APP_HOST.wsRec), actG=gB.getAttribute('data-inm-gastos-act');
        if(actG==='on'){ inmGB.gastos=inmuebleGastosTipicos(inmGB.bundesland||''); }
        else if(actG==='tipico'){ inmGB.gastos=inmuebleGastosTipicos(inmGB.bundesland||''); }
        else if(actG==='off'){ delete inmGB.gastos; }
        inmuebleRedibujar();
        scheduleInmuebleSave();
        return true;
      }
      var cm=e.target.closest('[data-inm-cmp]');
      if(cm){
        if(!APP_HOST.wsRec) return true;
        normalizeInmueble(APP_HOST.wsRec).comparar=(cm.getAttribute('data-inm-cmp')==='igual')?'igual':'real';
        inmuebleRedibujar();
        scheduleInmuebleSave();
        return true;
      }
      var st=e.target.closest('[data-inm-strategy]');
      if(st){
        if(!APP_HOST.wsRec) return true;
        var inmSt=normalizeInmueble(APP_HOST.wsRec), key=st.getAttribute('data-inm-strategy');
        if(key==='refiA'||key==='refiB') inmSt.refi.estrategia=key; else inmSt.estrategia=key;
        inmuebleRedibujar();
        scheduleInmuebleSave();
        return true;
      }
      var inmAdvBtn=e.target.closest('#inm-adv-btn');
      if(inmAdvBtn){
        var cardAdv=inmAdvBtn.closest('.ws-card'); if(!cardAdv) return true;
        _inmAdv=!cardAdv.classList.contains('inm-adv-mode');
        try{ localStorage.setItem('aoraes_inm_adv',_inmAdv?'1':'0'); }catch(err){}
        // El cuerpo de Comprar es distinto en simple y en avanzado: se redibuja entero.
        if(APP_HOST.wsRec&&document.getElementById('sec-inmueble')){ inmuebleRedibujar(); return true; }
        cardAdv.classList.toggle('inm-adv-mode',_inmAdv); cardAdv.classList.toggle('inm-simple',!_inmAdv);
        inmAdvBtn.setAttribute('aria-pressed',_inmAdv?'true':'false');
        var detAdv=cardAdv.querySelector('.inm-ver-detalle'); if(detAdv) detAdv.open=_inmAdv;
        return true;
      }
      var inmPres=e.target.closest('#inm-pres-btn');
      if(inmPres){
        if(!APP_HOST.wsRec||!APP_HOST.wsRec.inmueble) return true;
        presOpen(APP_HOST.wsRec);
        return true;
      }
      var inmPrint=e.target.closest('#inm-print-btn');
      if(inmPrint){
        // Antes, sin proyecto guardado o ante cualquier error, el botón no hacía nada. Ahora se crea el proyecto por defecto si falta
        // y, si el informe falla, se avisa con el motivo en vez de quedarse en silencio.
        if(!APP_HOST.wsRec){ alert('Abre una ficha de cliente o el modo genérico para generar el informe.'); return true; }
        try{
          normalizeInmueble(APP_HOST.wsRec);
          document.getElementById('afa-inf-body').innerHTML=buildInmuebleInforme(APP_HOST.wsRec);
        }catch(errInf){
          if(window.console) console.error('Informe inmobiliario:',errInf);
          alert('No se pudo generar el informe: '+(errInf&&errInf.message||errInf)+'. Recarga la página e inténtalo de nuevo; si sigue fallando, avisa al equipo con una captura.');
          return true;
        }
        // Vista previa editable primero (p. ej. la Sonderzahlung); se imprime con el botón "Imprimir / PDF" de la barra superior.
        _infOpener=document.activeElement;
        document.getElementById('afa-informe').classList.add('inm','on');
        var ipb=document.getElementById('afa-inf-print'); if(ipb) try{ ipb.focus(); }catch(e){}
        return true;
      }

  return false;
}
// Campo con un valor fuera de límites: se usa el límite en el cálculo, la caja conserva lo tecleado (para no pelear con el cursor)
// y se corrige al salir del campo. El aviso es discreto y sin cifras.
function inmuebleMarcarRango(el,recortado,valor){
  var lab=el.closest&&el.closest('label'); if(!lab) return;
  var h=lab.querySelector('.inm-clamp-hint');
  if(recortado){
    el.setAttribute('data-clampv',String(valor));
    if(!h){ h=document.createElement('span'); h.className='inm-clamp-hint'; h.setAttribute('role','status'); h.textContent='Valor fuera de rango: se ha usado el límite.'; lab.appendChild(h); }
  } else {
    el.removeAttribute('data-clampv'); if(h) h.remove();
  }
}
function inmuebleOnInput(e){
  var t=e.target;
  if(typeof fiscalOnInput==='function'&&fiscalOnInput(e)) return true;
  if(t.id==='inm-estado'){ if(!APP_HOST.wsRec) return true; normalizeInmueble(APP_HOST.wsRec).estadoFederal=t.value; inmuebleRedibujar(); scheduleInmuebleSave(); return true; }   // perfil fiscal (fiscal-ui.js)
  if(t.id==='inm-curva-tipos'){
    // Cuotas de las líneas de la gráfica para el modo elegido: "800; 1000; 1200" (hasta 4; vacío = automáticas). Lo no interpretable se ignora hasta que haya algo válido.
    if(!APP_HOST.wsRec) return true;
    var lista=inmuebleParseCurvaCuotas(t.value);
    if(lista!==undefined){
      var inmCT=normalizeInmueble(APP_HOST.wsRec);
      if(!inmCT.curvaCuotas||typeof inmCT.curvaCuotas!=='object') inmCT.curvaCuotas={};
      inmCT.curvaCuotas[inmuebleCurvaModo(inmCT)]=lista;
      inmCT.curvaOff=[];
      refreshInmuebleResults(); scheduleInmuebleSave();
    }
    return true;
  }
  if(t.id==='inm-precio'){
        if(!APP_HOST.wsRec) return true;
        if(!APP_HOST.wsRec.inmueble) APP_HOST.wsRec.inmueble=defaultInmueble();
        var limPr=inmuebleLimitar('precio',t.value); APP_HOST.wsRec.inmueble.precio=limPr.v; inmuebleMarcarRango(t,limPr.recortado,limPr.v);
        refreshInmuebleResults(); scheduleInmuebleSave();
        return true;
      }
      if(t.id==='inm-ingreso'||t.id==='inm-ratio'){
        if(!APP_HOST.wsRec) return true;
        var inmC=normalizeInmueble(APP_HOST.wsRec), vC=parseFloat(t.value);
        if(t.id==='inm-ingreso'){ var limIn=inmuebleLimitar('ingresoNeto',t.value); inmC.ingresoNeto=limIn.v; inmuebleMarcarRango(t,limIn.recortado,limIn.v); } else if(vC>=10&&vC<=60) inmC.ratioMax=vC;
        refreshInmuebleResults(); scheduleInmuebleSave();
        return true;
      }
      if(t.id==='inm-reserva'||t.id==='inm-comprometido'||t.id==='inm-ayudas'){
        if(!APP_HOST.wsRec) return true;
        var inmF=normalizeInmueble(APP_HOST.wsRec), kF=t.id.slice(4), limF=inmuebleLimitar(kF,t.value);
        inmF[kF]=limF.v; inmuebleMarcarRango(t,limF.recortado,limF.v);
        refreshInmuebleResults(); scheduleInmuebleSave();
        return true;
      }
      var cpm=/^inm-cp-([A-Za-z]+)$/.exec(t.id||'');
      if(cpm){
        if(!APP_HOST.wsRec) return true;
        var inmCP=normalizeInmueble(APP_HOST.wsRec), limCP=inmuebleLimitar(cpm[1],t.value);
        if(INM_LIMITES[cpm[1]]){ inmCP[cpm[1]]=limCP.v; inmuebleMarcarRango(t,limCP.recortado,limCP.v); refreshInmuebleResults(); scheduleInmuebleSave(); }
        return true;
      }
      if(t.id==='inm-bl'){
        if(!APP_HOST.wsRec) return true;
        normalizeInmueble(APP_HOST.wsRec).bundesland=t.value;
        scheduleInmuebleSave();
        return true;
      }
      var gm=/^inm-g-(modo|v)-([a-z]+)$/.exec(t.id||'');
      if(gm){
        if(!APP_HOST.wsRec) return true;
        var inmP=normalizeInmueble(APP_HOST.wsRec); if(!inmP.gastos) return true;
        var itP=inmP.gastos[gm[2]]||(inmP.gastos[gm[2]]={modo:'pct',v:0});
        if(gm[1]==='modo') itP.modo=(t.value==='eur')?'eur':'pct'; else itP.v=Math.max(0,Math.min(1e8,parseFloat(t.value)||0));
        INM_PARTIDAS.forEach(function(pp){ var x=inmuebleGastosPartidas(inmP).filter(function(q){ return q.k===pp[0]; })[0], c=document.getElementById('inm-g-imp-'+pp[0]); if(c&&x) c.textContent=eur(x.importe); });
        var gp=document.getElementById('inm-gastos'); if(gp) gp.value=inmuebleGastosPctEfectivo(inmP);
        refreshInmuebleResults(); scheduleInmuebleSave();
        return true;
      }
      if(t.id==='inm-gastos'||t.id==='inm-capital'){
        if(!APP_HOST.wsRec) return true;
        var inmG=normalizeInmueble(APP_HOST.wsRec), limG=inmuebleLimitar(t.id==='inm-gastos'?'gastosPct':'capitalPropio',t.value);
        if(t.id==='inm-gastos') inmG.gastosPct=limG.v; else inmG.capitalPropio=limG.v;
        inmuebleMarcarRango(t,limG.recortado,limG.v);
        refreshInmuebleResults(); scheduleInmuebleSave();
        return true;
      }
      if(t.id==='inm-fecha-refi'){
        if(!APP_HOST.wsRec) return true;
        var inmY=normalizeInmueble(APP_HOST.wsRec), mY=/^(\d{4})-(\d{2})$/.exec(t.value), d0=inmuebleInicioDate(inmY.inicio);
        if(mY){
          var meses=(+mY[1]-d0.getFullYear())*12+(+mY[2]-1-d0.getMonth());
          if(meses>=1 && meses<=480){
            inmY.banco.zinsbindung=Math.round(meses/12*100)/100;
            var zi=document.querySelector('[data-inm-opt="banco"][data-inm-field="zinsbindung"]'); if(zi) zi.value=inmY.banco.zinsbindung;
            refreshInmuebleResults(); scheduleInmuebleSave();
          }
        }
        return true;
      }
      if(t.id==='inm-pago-igual'){
        if(!APP_HOST.wsRec) return true;
        var limPI=inmuebleLimitar('pagoIgual',t.value); normalizeInmueble(APP_HOST.wsRec).pagoIgual=limPI.v; inmuebleMarcarRango(t,limPI.recortado,limPI.v);
        refreshInmuebleResults(); scheduleInmuebleSave();
        return true;
      }
      if(t.id==='inm-mr-inicio'||t.id==='inm-mr-asig'){
        if(!APP_HOST.wsRec) return true;
        var inmMR=normalizeInmueble(APP_HOST.wsRec), oMR=inmuebleOptSel(inmMR);
        if(t.id==='inm-mr-inicio'){ if(/^\d{4}-\d{2}$/.test(t.value)) inmMR.inicio=t.value; else delete inmMR.inicio; inmuebleSyncFechaRefi(inmMR); }
        else { if(/^\d{4}-\d{2}$/.test(t.value)) inmMR[oMR].asigFecha=t.value; else delete inmMR[oMR].asigFecha; }
        ['a','b'].forEach(function(k){ if(inmMR[k].asigFecha) inmuebleAplicarAsig(inmMR,k); else if(k===oMR&&t.id==='inm-mr-asig') inmuebleAplicarAsig(inmMR,k); });
        refreshInmuebleResults(); scheduleInmuebleSave(); return true;
      }
      if(t.id==='inm-inicio'){
        if(!APP_HOST.wsRec) return true;
        var inmI=normalizeInmueble(APP_HOST.wsRec);
        if(/^\d{4}-\d{2}$/.test(t.value)) inmI.inicio=t.value; else delete inmI.inicio;
        inmuebleSyncFechaRefi(inmI);
        refreshInmuebleResults(); scheduleInmuebleSave();
        return true;
      }
      if(t.id==='inm-refi-fecha-inicio'){
        if(!APP_HOST.wsRec) return true;
        normalizeInmueble(APP_HOST.wsRec).refi.fechaInicio=t.value;
        refreshInmuebleResults(); scheduleInmuebleSave();
        return true;
      }
      if(t.id==='inm-refi-fecha-objetivo'){
        if(!APP_HOST.wsRec) return true;
        normalizeInmueble(APP_HOST.wsRec).refi.fechaRefi=t.value;
        refreshInmuebleResults(); scheduleInmuebleSave();
        return true;
      }
      var optPlazo=t.getAttribute('data-inm-opt');
      if(optPlazo&&t.hasAttribute('data-inm-plazo')&&APP_HOST.wsRec){
        var inmP=normalizeInmueble(APP_HOST.wsRec);
        var cfgP=(optPlazo==='refiA')?inmP.refi.a:(optPlazo==='refiB')?inmP.refi.b:inmP[optPlazo];
        var bausparsummeP=(optPlazo==='refiA'||optPlazo==='refiB')?inmP.refi.importeOriginal:inmuebleFin(inmP);
        var plazoAnios=parseFloat(t.value); plazoAnios=isNaN(plazoAnios)||plazoAnios<=0?1:plazoAnios;
        inmuebleMarcarRango(t,plazoAnios>40,40); plazoAnios=Math.min(40,plazoAnios);
        var capitalPrestamoP=(bausparsummeP||0)*(1-(cfgP.pct||0)/100);
        if(capitalPrestamoP>0 && bausparsummeP>0){
          cfgP.tilgungsbeitragPerMille=tilgungsbeitragParaPlazo(bausparsummeP,capitalPrestamoP,cfgP.interesPrestamo,plazoAnios);
        }
        refreshInmuebleResults(); scheduleInmuebleSave();
        return true;
      }
      if(t.hasAttribute('data-inm-bankplazo')&&APP_HOST.wsRec){
        // Plazo del banco en años: fija la Tilgung inicial equivalente y anula el pago mensual fijo (si no, el plazo escrito no mandaría).
        var optBP=t.getAttribute('data-inm-opt'), inmBP=normalizeInmueble(APP_HOST.wsRec), cfgBP=(optBP==='refiBanco')?inmBP.refi.banco:inmBP.banco;
        if(optBP==='refiBanco') inmBP.refi.mantenerCuota=false;
        if(String(t.value).trim()===''){ delete cfgBP.plazoObjetivo; cfgBP.tilgungInicial=2; refreshInmuebleResults(); scheduleInmuebleSave(); return true; }
        var anBP=parseFloat(t.value); inmuebleMarcarRango(t,!(anBP>=5&&anBP<=40),anBP>40?40:5); if(!(anBP>=5&&anBP<=40)) return true;
        cfgBP.plazoObjetivo=anBP; cfgBP.tilgungInicial=tilgungParaPlazo(cfgBP.interesPrestamo,anBP); cfgBP.pagoPre=0;
        refreshInmuebleResults(); scheduleInmuebleSave();
        return true;
      }
      if(t.hasAttribute('data-inm-puente-modo')){ var cP=t.closest('.inm-card'), iP=cP&&cP.querySelector('[data-inm-field="interesPuente"]'); if(iP){ var fP=iP.closest('.inm-f'); if(t.value==='banco'){ iP.value=0; if(fP) fP.hidden=true; iP.dispatchEvent(new Event('input',{bubbles:true})); } else { if(fP) fP.hidden=false; iP.focus(); } } return true; }
      var opt=t.getAttribute('data-inm-opt'), field=t.getAttribute('data-inm-field');
      if(opt&&field&&APP_HOST.wsRec){
        var inm=normalizeInmueble(APP_HOST.wsRec);
        var limV=inmuebleLimitar(field,t.value), val=limV.v; inmuebleMarcarRango(t,limV.recortado,limV.v);
        if(opt==='refiActual') inm.refi[field]=val;
        else if(opt==='refiBanco'){ inm.refi.banco[field]=val; if(field==='pagoPre'||field==='tilgungInicial') inm.refi.mantenerCuota=false; }
        else if(opt==='refiA') inm.refi.a[field]=val;
        else if(opt==='refiB') inm.refi.b[field]=val;
        else inm[opt][field]=val;
        if(field==='interesPrestamo'&&(opt==='banco'||opt==='refiBanco')){
          // Con un plazo fijado ("a 30 años") la Tilgung se recalcula al cambiar el interés; sin él, el plazo mostrado se actualiza.
          var cfgIP=(opt==='refiBanco')?inm.refi.banco:inm.banco;
          if(cfgIP.plazoObjetivo>0) cfgIP.tilgungInicial=tilgungParaPlazo(val,cfgIP.plazoObjetivo);
          var plzIn=t.closest('.inm-card')&&t.closest('.inm-card').querySelector('[data-inm-bankplazo]'); if(plzIn&&document.activeElement!==plzIn) plzIn.value=bancoPlazoActual(cfgIP);
        }
        if(field==='interesPuente'&&val>0){ var cPu=t.closest('.inm-card'), sPu=cPu&&cPu.querySelector('[data-inm-puente-modo="'+opt+'"]'); if(sPu) sPu.value='badenia'; var fPu=t.closest('.inm-f'); if(fPu) fPu.hidden=false; }
        if(field==='interesAhorro'){ var wnA=t.closest('.inm-card'); wnA=wnA&&wnA.querySelector('.inm-warn-ahorro'); if(wnA) wnA.hidden=!(val>0.5); }
        if(opt==='banco'&&field==='zinsbindung') inmuebleSyncFechaRefi(inm);
        refreshInmuebleResults(); scheduleInmuebleSave();
        return true;
      }
  return false;
}
// Eventos de la presentación a pantalla completa (se instalan una vez, cuando index.html ya tiene el DOM).
function inmuebleInstallListeners(){
  // Al salir de un campo que se había recortado, la caja muestra el valor realmente usado.
  document.addEventListener('focusout', function(e){
    var el=e.target; if(!el||!el.getAttribute||!el.hasAttribute('data-clampv')) return;
    el.value=el.getAttribute('data-clampv'); inmuebleMarcarRango(el,false);
  });
  document.getElementById('inm-pres-close').addEventListener('click', presClose);
    document.getElementById('inm-pres-inner').addEventListener('input', function(e){
      var tt=e.target;
      if(tt.hasAttribute&&tt.hasAttribute('data-pres-pago')&&_presRec){
        // Pago mensual editado en la presentación: se guarda en el mismo campo que Opciones avanzadas
        // (pagoAhorro/pagoPrestamo del Bausparvertrag, pagoPre/pagoIgual del banco); vacío = 0
        // = calculado. Se recalcula en vivo conservando lo tecleado, el foco y el cursor.
        var fP=tt.getAttribute('data-pres-pago');
        if(fP==='fechaRefi'){
          if(/^\d{4}-\d{2}-\d{2}$/.test(tt.value)){
            normalizeInmueble(_presRec).refi.fechaRefi=tt.value;
            var idxF=_presIdx; _presSlides=buildInmuebleSlides(_presRec); presShow(idxF); scheduleInmuebleSave();
          }
          return;
        }
        var rawP=String(tt.value).trim(), esPctP=(fP==='interesOriginal'||fP==='interesAhorro'), vP=(rawP==='')?0:parseFloat(esPctP?rawP.replace(',','.'):rawP.replace(/\./g,'').replace(',','.'));
        _presRawPago[fP]=tt.value;
        if(!isNaN(vP)&&vP>=0&&vP<=((fP==='interesOriginal'||fP==='interesAhorro')?(fP==='interesAhorro'?20:30):1000000)){
          var inmP=normalizeInmueble(_presRec), refiP=(inmP.modo==='refi'), objP;
          if(fP==='pagoAhorro'||fP==='pagoPrestamo'||fP==='interesAhorro'||fP==='sonderAhorro') objP=refiP?((inmP.refi.estrategia==='refiB')?inmP.refi.b:inmP.refi.a):((inmP.estrategia==='b')?inmP.b:inmP.a);
          else if(fP==='pagoIgual') objP=inmP;
          else if(fP==='cuotaActual'||fP==='interesOriginal'||fP==='importeOriginal'||fP==='saldoHoy') objP=inmP.refi;
          else objP=refiP?inmP.refi.banco:inmP.banco;
          objP[fP]=vP;
          var idxP=_presIdx; _presSlides=buildInmuebleSlides(_presRec); presShow(idxP); scheduleInmuebleSave();
          var nP=document.querySelector('#inm-pres-inner [data-pres-pago="'+fP+'"]'); if(nP){ nP.focus(); try{ nP.setSelectionRange(nP.value.length,nP.value.length); }catch(_){} }
        }
        return;
      }
    });
    document.getElementById('inm-pres-inner').addEventListener('focusout', function(e){ if(e.target.hasAttribute&&e.target.hasAttribute('data-pres-pago')) delete _presRawPago[e.target.getAttribute('data-pres-pago')]; });
    document.getElementById('inm-pres-inner').addEventListener('click', function(e){
      var cm=e.target.closest('[data-curva-modo]');
      if(cm&&_presRec){
        inmuebleSetCurvaModo(normalizeInmueble(_presRec),cm.getAttribute('data-curva-modo'));
        var idxM=_presIdx; _presSlides=buildInmuebleSlides(_presRec); presShow(idxM); scheduleInmuebleSave();
        return;
      }
      var ct=e.target.closest('[data-curva-tipo]');
      if(ct&&_presRec){
        inmuebleToggleCurvaTipo(normalizeInmueble(_presRec),parseFloat(ct.getAttribute('data-curva-tipo')));
        var idxC=_presIdx; _presSlides=buildInmuebleSlides(_presRec); presShow(idxC); scheduleInmuebleSave();
      }
    });
    document.getElementById('afa-inf-body').addEventListener('click', function(e){
      // Encender/apagar una línea de banco en la gráfica de la vista previa del informe.
      var cmI=e.target.closest('[data-curva-modo]');
      if(cmI&&_infRec){
        inmuebleSetCurvaModo(normalizeInmueble(_infRec),cmI.getAttribute('data-curva-modo'));
        document.getElementById('afa-inf-body').innerHTML=buildInmuebleInforme(_infRec); scheduleInmuebleSave();
        return;
      }
      var ctI=e.target.closest('[data-curva-tipo]'); if(!ctI||!_infRec) return;
      inmuebleToggleCurvaTipo(normalizeInmueble(_infRec),parseFloat(ctI.getAttribute('data-curva-tipo')));
      document.getElementById('afa-inf-body').innerHTML=buildInmuebleInforme(_infRec); scheduleInmuebleSave();
    });
    document.getElementById('afa-inf-body').addEventListener('input', function(e){
      // Cifra editada en la vista previa del informe (Sonderzahlung, interés del ahorro, interés del préstamo): mismo campo que Más opciones; se rehace el informe conservando el foco.
      var ti=e.target; if(!ti.hasAttribute||!ti.hasAttribute('data-inf-field')||!_infRec) return;
      var fld=ti.getAttribute('data-inf-field'), tipoI=ti.getAttribute('data-inf-opt')||'bs', maxI=(fld==='sonderAhorro')?1000000:20;
      var raw=String(ti.value).trim(), vi=(raw==='')?0:parseFloat(raw.replace(',','.'));
      if(isNaN(vi)||vi<0||vi>maxI) return;
      var inmI=normalizeInmueble(_infRec), refiI=(inmI.modo==='refi'), optI, cfgI;
      if(tipoI==='banco'){ optI=refiI?'refiBanco':'banco'; cfgI=refiI?inmI.refi.banco:inmI.banco; }
      else { optI=refiI?((inmI.refi.estrategia==='refiB')?'refiB':'refiA'):((inmI.estrategia==='b')?'b':'a'); cfgI=refiI?((inmI.refi.estrategia==='refiB')?inmI.refi.b:inmI.refi.a):((inmI.estrategia==='b')?inmI.b:inmI.a); }
      cfgI[fld]=vi;
      // Banco con un plazo fijado ("a 30 años"): la Tilgung se recalcula al cambiar el interés, igual que en pantalla.
      if(tipoI==='banco'&&fld==='interesPrestamo'&&cfgI.plazoObjetivo>0) cfgI.tilgungInicial=tilgungParaPlazo(vi,cfgI.plazoObjetivo);
      var bodyI=document.getElementById('afa-inf-body'), posI=ti.selectionStart;
      bodyI.innerHTML=buildInmuebleInforme(_infRec);
      var nI=bodyI.querySelector('[data-inf-field="'+fld+'"][data-inf-opt="'+tipoI+'"]'); if(nI){ nI.value=raw; nI.focus(); try{ nI.setSelectionRange(posI,posI); }catch(_){} }
      var fI=document.querySelector('[data-inm-opt="'+optI+'"][data-inm-field="'+fld+'"]'); if(fI) fI.value=vi||0;
      if(fld==='interesAhorro'){ var wnI=fI&&fI.closest('.inm-card'); wnI=wnI&&wnI.querySelector('.inm-warn-ahorro'); if(wnI) wnI.hidden=!(vi>0.5); }
      if(tipoI==='banco'){ var plI=document.querySelector('[data-inm-opt="'+optI+'"][data-inm-bankplazo]'); if(plI) plI.value=bancoPlazoActual(cfgI); }
      refreshInmuebleResults(); scheduleInmuebleSave();
    });
    document.getElementById('afa-inf-print').addEventListener('click', function(){ window.print(); });
    document.getElementById('afa-inf-close').addEventListener('click', function(){
      var op=_infOpener&&_infOpener.id?document.getElementById(_infOpener.id):null; _infOpener=null; if(op) try{ op.focus(); }catch(e){}
    });
    document.addEventListener('keydown', function(e){
      var inf=document.getElementById('afa-informe');
      if(e.key==='Escape'&&inf&&inf.classList.contains('on')&&inf.classList.contains('inm')){ document.getElementById('afa-inf-close').click(); }
    });
    document.getElementById('inm-pres-prev').addEventListener('click', function(){ presShow(_presIdx-1); });
    document.getElementById('inm-pres-next').addEventListener('click', function(){ presShow(_presIdx+1); });
    document.getElementById('inm-pres-dots').addEventListener('click', function(e){ var d=e.target.closest('[data-pres-go]'); if(d) presShow(+d.getAttribute('data-pres-go')); });
    document.getElementById('inm-pres-fs').addEventListener('click', function(){
      var ov=document.getElementById('inm-pres');
      try{ if(document.fullscreenElement) document.exitFullscreen(); else if(ov.requestFullscreen) ov.requestFullscreen(); }catch(e){}
    });
    document.addEventListener('keydown', function(e){
      var ov=document.getElementById('inm-pres'); if(!ov||ov.hidden) return;
      if(e.key==='ArrowRight'||e.key==='PageDown'||e.key===' '){ e.preventDefault(); presShow(_presIdx+1); }
      else if(e.key==='ArrowLeft'||e.key==='PageUp'){ e.preventDefault(); presShow(_presIdx-1); }
      else if(e.key==='Escape'){ presClose(); }
    });
    window.addEventListener('resize', function(){ var ov=document.getElementById('inm-pres'); if(ov&&!ov.hidden) presFit(); });
    document.addEventListener('fullscreenchange', function(){ var ov=document.getElementById('inm-pres'); if(ov&&!ov.hidden) setTimeout(presFit,120); });
}
