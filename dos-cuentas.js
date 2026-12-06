/* Mi plan de dos cuentas (Zwei-Konten-Modell) — motor puro, sin DOM y SIN TARIFAS NI PORCENTAJES.
   Reparte el ingreso mensual de referencia entre una cuenta A (organización y patrimonio) y una cuenta B (consumo) y dice cuánto transferir a B.
   Las fórmulas son REGLAS DE PLANIFICACIÓN propuestas por AORAES (diseño del documento «Modelo de las dos cuentas», 6-12-2026): no son una tarifa bancaria,
   no son una regla vinculante de ninguna entidad y no garantizan ahorro. Los importes los escribe el asesor con el cliente.

   Todo se calcula en CÉNTIMOS ENTEROS, para que «asignaciones + saldo sin asignar = ingreso» cuadre hasta el céntimo.
   Un campo vacío («no se sabe») NO es cero: un campo obligatorio sin dato deja el plan como INCOMPLETO y lo dice (faltan[]); un 0 escrito es un dato.
   Los campos opcionales cuentan como 0 si no se escriben.

   Variables (€/mes): I ingreso neto de referencia · F gastos fijos (sin deuda, comisiones, consumo ni provisiones) · D cuotas de deuda · K comisiones ·
   R provisiones de gastos futuros · Vn consumo necesario · Vd consumo discrecional · E emergencia · S ahorro/objetivos (S = Sexistente + Snuevo) ·
   X amortización extra de deuda · P aumento del colchón operativo.
     C = Vn + Vd                                     (presupuesto de la cuenta B)
     margen después de vida cotidiana = I − F − D − K − R − C
     saldo sin asignar = I − (F + D + K + R + C + E + S + X + P)        (negativo = sobreasignación: se muestra, no se corrige)
     capacidad para asignaciones nuevas = I − F − D − K − R − C − Sexistente
   Alcance de esta versión: el reparto mensual NO comprueba todavía la liquidez por fechas (timingVerified = false) ni importa datos del análisis.
   Aparte: dcExtraordinario() reparte un ingreso de una sola vez (T09) sin tocar nada de lo anterior. */

// Importe escrito a mano -> euros >= 0, o null si está vacío o no es un número válido. Mismos formatos que necesidades.js: «1.500,50» / «1500,5» / «1500.5» /
// «1,234.56»; con un solo punto, «1.500» (grupo de tres cifras que no empieza por 0) es 1500 y «2.5» o «0.500» son decimales. «12abc», «1,2,3», «1..5» y los
// negativos son inválidos.
function dcNum(x){
  if(x===null||x===undefined) return null;
  if(typeof x==='number') return (isFinite(x)&&x>=0)?x:null;
  var s=String(x).replace(/\s/g,''); if(s==='') return null;
  var c=s.lastIndexOf(','), p=s.lastIndexOf('.');
  if(c>=0&&p>=0){ var dec=(c>p)?',':'.', mil=(c>p)?'.':','; s=s.split(mil).join('').replace(dec,'.'); }
  else if(c>=0){ if(s.indexOf(',')!==c) return null; s=s.replace(',','.'); }
  else if(p>=0 && /^[1-9]\d{0,2}(\.\d{3})+$/.test(s)){ s=s.split('.').join(''); }
  if(!/^\d+(\.\d+)?$/.test(s)) return null;
  var n=parseFloat(s); return (isFinite(n)&&n>=0)?n:null;
}
function dcCent(x){ var n=dcNum(x); return n==null?null:Math.round(n*100); }
function dcVacio(x){ return x===null||x===undefined||String(x).trim()===''; }

// Campos del reparto mensual (req = obligatorio: sin dato el plan es incompleto).
var DC_CAMPOS={
  ingreso:{req:true}, fijos:{req:true}, deuda:{req:true}, consumoNecesario:{req:true},
  consumoDiscrecional:{}, comisiones:{}, otrasProvisiones:{}, emergencia:{}, ahorroExistente:{}, ahorroNuevo:{}, amortizacion:{}, colchon:{}
};

// Reparte `total` céntimos en n fechas: n partes enteras que suman exactamente el total; el resto va, de forma determinista, a las primeras fechas.
function dcRepartirEnFechas(total,n){
  if(!(n>=1)||Math.floor(n)!==n||!(total>=0)||Math.floor(total)!==total) return null;
  var base=Math.floor(total/n), resto=total-base*n, out=[];
  for(var i=0;i<n;i++) out.push(base+(i<resto?1:0));
  return out;
}

// Provisión de una factura futura: aportación = max(0, importe − reservado) / aportaciones restantes (céntimos, redondeada hacia arriba). Sin aportaciones
// restantes y con dinero por reunir devuelve NECESIDAD INMEDIATA (no divide entre cero ni aplaza la factura).
function dcProvision(importe,reservado,restantes){
  var falta=Math.max(0,importe-reservado);
  if(falta===0) return {falta:0,aportacion:0,aportaciones:[],inmediata:false};
  if(!(restantes>=1)) return {falta:falta,aportacion:0,aportaciones:[],inmediata:true};
  var plan=dcRepartirEnFechas(falta,restantes);
  return {falta:falta,aportacion:plan[0],aportaciones:plan,inmediata:false};
}

// entrada = textos tal como los escribe el asesor:
//   {ingreso,fijos,deuda,comisiones,otrasProvisiones,consumoNecesario,consumoDiscrecional,emergencia,ahorroExistente,ahorroNuevo,amortizacion,colchon,
//    transferencias (n de fechas), autonomo (bool), netoConfirmado (bool), facturas:[{nombre,importe,reservado,restantes}]}
function dcCalcular(entrada){
  entrada=entrada||{};
  var v={}, faltan=[], invalidos=[];
  Object.keys(DC_CAMPOS).forEach(function(k){
    var raw=entrada[k];
    if(dcVacio(raw)){ v[k]=0; if(DC_CAMPOS[k].req) faltan.push(k); return; }
    var c=dcCent(raw); if(c==null){ v[k]=0; invalidos.push(k); } else v[k]=c;
  });

  // Facturas futuras: una fila totalmente vacía se ignora; una a medias deja el plan incompleto.
  var facturas=[], facturasIncompletas=false, facturasInvalidas=false;
  (entrada.facturas||[]).forEach(function(f,i){
    f=f||{};
    if(dcVacio(f.importe)&&dcVacio(f.reservado)&&dcVacio(f.restantes)) return;
    var imp=dcVacio(f.importe)?null:dcCent(f.importe), res=dcVacio(f.reservado)?0:dcCent(f.reservado);
    var rn=dcVacio(f.restantes)?null:dcNum(f.restantes), rest=(rn!=null&&Math.floor(rn)===rn)?rn:null;
    if(dcVacio(f.importe)||dcVacio(f.restantes)){ facturasIncompletas=true; }
    if((!dcVacio(f.importe)&&imp==null)||(!dcVacio(f.reservado)&&res==null)||(!dcVacio(f.restantes)&&rest==null)){ facturasInvalidas=true; return; }
    if(imp==null||rest==null) return;
    var p=dcProvision(imp,res,rest);
    facturas.push({indice:i,nombre:String(f.nombre==null?'':f.nombre),importe:imp,reservado:res,restantes:rest,falta:p.falta,aportacion:p.aportacion,inmediata:p.inmediata});
  });
  if(facturasIncompletas) faltan.push('facturas');
  if(facturasInvalidas) invalidos.push('facturas');
  var autonomoSinNeto=!!entrada.autonomo&&!entrada.netoConfirmado;

  var R=v.otrasProvisiones, inmediataTotal=0;
  facturas.forEach(function(f){ R+=f.aportacion; if(f.inmediata) inmediataTotal+=f.falta; });
  var I=v.ingreso, F=v.fijos, D=v.deuda, K=v.comisiones, Vn=v.consumoNecesario, Vd=v.consumoDiscrecional, E=v.emergencia, Sx=v.ahorroExistente, Sn=v.ahorroNuevo, X=v.amortizacion, P=v.colchon;
  var C=Vn+Vd, S=Sx+Sn;
  var margenVida=I-F-D-K-R-C;
  var asignado=F+D+K+R+C+E+S+X+P;
  var sinAsignar=I-asignado;
  var capacidadNueva=margenVida-Sx;
  var completo=faltan.length===0&&invalidos.length===0&&!autonomoSinNeto;

  var n=parseInt(entrada.transferencias,10); if(!(n>=1)) n=1; if(n>5) n=5;
  var calendario=dcRepartirEnFechas(C,n);

  // Todas las incidencias se conservan: el estado principal no oculta un déficit adicional.
  var issues=[];
  if(faltan.length) issues.push({code:'MISSING_REQUIRED',campos:faltan.slice(),bloquea:true});
  if(invalidos.length) issues.push({code:'INVALID_AMOUNT',campos:invalidos.slice(),bloquea:true});
  if(autonomoSinNeto) issues.push({code:'SELF_EMPLOYED_NET_UNCONFIRMED',bloquea:true});
  if(completo&&sinAsignar<0) issues.push({code:'BUDGET_DEFICIT',importe:-sinAsignar,bloquea:true});
  if(inmediataTotal>0) issues.push({code:'IMMEDIATE_NEED',importe:inmediataTotal,facturas:facturas.filter(function(f){return f.inmediata;}).map(function(f){return f.indice;}),bloquea:false});
  issues.push({code:'MISSING_CASHFLOW_DATES_AND_BALANCES',bloquea:true});   // esta versión no comprueba fechas ni saldos

  var estado=!completo?'incomplete':(sinAsignar<0?'budget_deficit':'incomplete');
  return {
    completo:completo, provisional:!completo, faltan:faltan, invalidos:invalidos, autonomoSinNeto:autonomoSinNeto,
    valores:v, facturas:facturas, necesidadInmediata:inmediataTotal,
    R:R, C:C, S:S, margenVida:margenVida, asignado:asignado, sinAsignar:sinAsignar, deficit:Math.max(0,-sinAsignar), capacidadNueva:capacidadNueva,
    nuevaDisponible:Math.max(0,capacidadNueva), calendario:calendario, transferencias:n,
    presupuestoCuadra:completo&&sinAsignar>=0, timingVerified:false, estado:estado, issues:issues
  };
}

// Ingreso EXTRAORDINARIO de una sola vez (bonus, devolución de impuestos…), caso T09. Es una función aparte de dcCalcular(): NO se suma al ingreso de referencia I,
// NO cambia C ni la transferencia mensual a la cuenta B. Se escribe el importe NETO disponible y el asesor lo reparte a mano entre destinos; no hay porcentajes
// impuestos por el modelo. El reparto tiene que sumar EXACTAMENTE el importe: lo que falta o lo que sobra se muestra con su signo y no se corrige en silencio.
//   sin asignar = importe − (provisiones + emergencia + deuda + objetivos + consumo)
// Cuenta de cada destino: «consumo» va una vez a la cuenta B; el resto se queda en la cuenta A (reservado, pagado o asignado a un objetivo).
var DC_EXTRA_DESTINOS=['provisiones','emergencia','deuda','objetivos','consumo'];
var DC_EXTRA_CUENTA={provisiones:'A',emergencia:'A',deuda:'A',objetivos:'A',consumo:'B'};
// estado: 'empty' (no se ha escrito nada) | 'incomplete' (falta el importe o hay un importe no válido) | 'balanced' | 'unallocated' (falta por asignar) | 'over_allocated'
function dcExtraordinario(entrada){
  entrada=entrada||{};
  var faltan=[], invalidos=[], d={}, importe=0;
  var todoVacio=dcVacio(entrada.importe)&&DC_EXTRA_DESTINOS.every(function(k){ return dcVacio(entrada[k]); });
  if(dcVacio(entrada.importe)){ if(!todoVacio) faltan.push('importe'); }
  else { var c=dcCent(entrada.importe); if(c==null) invalidos.push('importe'); else importe=c; }
  DC_EXTRA_DESTINOS.forEach(function(k){
    if(dcVacio(entrada[k])){ d[k]=0; return; }                       // un destino sin escribir cuenta como 0: no es un dato obligatorio
    var c=dcCent(entrada[k]); if(c==null){ d[k]=0; invalidos.push(k); } else d[k]=c;
  });
  var asignado=0; DC_EXTRA_DESTINOS.forEach(function(k){ asignado+=d[k]; });
  var sinAsignar=importe-asignado;
  var completo=faltan.length===0&&invalidos.length===0;
  var estado=todoVacio?'empty':!completo?'incomplete':sinAsignar===0?'balanced':sinAsignar>0?'unallocated':'over_allocated';
  return {
    estado:estado, completo:completo, faltan:faltan, invalidos:invalidos, importe:importe, destinos:d, cuentas:DC_EXTRA_CUENTA, asignado:asignado, sinAsignar:sinAsignar,
    aCuentaB:d.consumo, aCuentaA:asignado-d.consumo, cuadra:estado==='balanced',
    sumaAlIngresoRecurrente:false, cambiaTransferenciaMensual:false          // regla fija del modelo: es dinero de una sola vez
  };
}

if(typeof module!=='undefined'&&module.exports){ module.exports={dcNum:dcNum,dcCent:dcCent,dcRepartirEnFechas:dcRepartirEnFechas,dcProvision:dcProvision,dcCalcular:dcCalcular,dcExtraordinario:dcExtraordinario,DC_EXTRA_DESTINOS:DC_EXTRA_DESTINOS,DC_CAMPOS:DC_CAMPOS}; }
