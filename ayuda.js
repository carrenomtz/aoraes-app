// Textos de ayuda (ⓘ) del Proyecto inmobiliario. Una entrada por término; máximo 60 palabras por entrada.
// Campos: t = nombre en pantalla · de = nombre en alemán (opcional) · que = qué es · ej = ejemplo · pon = qué escribir · ojo = aviso (opcional).
var AYUDA = {
  precio: { t:'Precio de la vivienda', que:'Lo que pide el vendedor, sin gastos de compra.', ej:'Piso anunciado en 200.000 €.', pon:'El precio del anuncio o el que se ha acordado.' },
  gastos: { t:'Gastos de compra', que:'Lo que se paga aparte del precio: impuesto de compra, notario, registro y, si hay, agencia. El banco casi nunca lo financia.', ej:'10 % de 200.000 € = 20.000 € que el cliente debe tener ahorrados.', pon:'Déjalo en 10 % si no sabes más. Si eliges el estado, se propone el impuesto.' },
  bundesland: { t:'Estado federado', de:'Bundesland', que:'El impuesto de compra cambia según el estado donde está la vivienda.', ej:'Berlín, Baviera…', pon:'El estado de la vivienda, no el del cliente.' },
  capital: { t:'Dinero propio', que:'Ahorro que el cliente pone de su bolsillo el día de la compra, sin pedirlo al banco.', ej:'Tiene 40.000 € en la cuenta.', pon:'Solo lo que puede usar sin quedarse sin colchón. El color avisa si es poco.', ojo:'No cuentes el dinero que necesita para emergencias.' },
  ingreso: { t:'Ingreso neto del hogar', que:'Lo que entra cada mes en la cuenta después de impuestos, sumando a la pareja.', ej:'3.200 € + 2.100 € = 5.300 €.', pon:'Opcional. Sirve para ver si la cuota es asumible.' },
  ratio: { t:'Cuota máxima', que:'Qué parte del ingreso puede ir a la cuota sin ahogarse.', ej:'35 % de 5.300 € = 1.855 € al mes como máximo.', pon:'Déjalo en 35 %.' },
  inicio: { t:'Mes de inicio', que:'Cuándo empieza el plan: la firma del Bauspar o del préstamo.', ej:'Enero de 2027.', pon:'El mes previsto de firma.' },
  bauspar: { t:'Bausparvertrag', de:'Bausparvertrag', que:'Un contrato en dos partes: primero el cliente ahorra una parte; después la Bausparkasse le presta el resto a un interés fijo conocido desde el día uno.', ej:'Contrato de 100.000 €: ahorra 40.000 € y le prestan 60.000 €.', pon:'Nada; es el título.' },
  bsum: { t:'Importe del contrato', de:'Bausparsumme', que:'El total del contrato: lo que ahorra más lo que le prestan.', ej:'100.000 € = 40.000 € de ahorro + 60.000 € de préstamo.', pon:'Cero = la herramienta lo calcula. Pon una cifra solo si ya tiene una oferta.' },
  pct: { t:'Ahorro mínimo', de:'Mindestsparguthaben', que:'Cuánto del contrato hay que ahorrar antes de recibir el préstamo.', ej:'Con el 40 % de 100.000 €, ahorra 40.000 €.', pon:'40 % salvo que Badenia indique otra tarifa.', ojo:'La tarifa aún está pendiente de confirmar con Badenia.' },
  ahorroMes: { t:'Ahorro al mes', que:'Lo que el cliente mete cada mes al Bauspar mientras ahorra.', ej:'400 € al mes.', pon:'Cero = se calcula solo.' },
  anios: { t:'Años de ahorro', que:'Cuánto tarda en llegar al ahorro mínimo.', ej:'8 años.', pon:'Lo calcula la herramienta; cámbialo solo si el cliente quiere ir más rápido o más lento.' },
  aportacion: { t:'Pago inicial', que:'Dinero que mete de golpe al firmar, para tardar menos.', ej:'Mete 10.000 € de una herencia.', pon:'Opcional. Cero = ninguno.' },
  sonder: { t:'Pago extra al año', de:'Sonderzahlung', que:'Un ingreso extra cada año, además del mensual, para llegar antes.', ej:'La paga de Navidad: 1.000 € cada diciembre.', pon:'Opcional. Cero = ninguno.' },
  comision: { t:'Comisión de apertura', de:'Abschlussgebühr', que:'Lo que cobra la Bausparkasse por abrir el contrato, una sola vez.', ej:'1,6 % de 100.000 € = 1.600 €.', pon:'Déjalo como está.', ojo:'Pendiente de confirmar con Badenia.' },
  interesAhorro: { t:'Interés del ahorro', de:'Guthabenzins', que:'Lo que la Bausparkasse paga por el dinero ahorrado. Es casi cero: el Bauspar sirve para asegurar un préstamo barato, no para ganar intereses.', ej:'0,05 %.', pon:'Déjalo como está.' },
  cuotaBs: { t:'Cuota del préstamo Bauspar', de:'Tilgungsbeitrag', que:'Lo que paga cada mes al devolver el préstamo Bauspar. Se mide en ‰ del contrato.', ej:'6,5 ‰ de 100.000 € = 650 € al mes.', pon:'Déjalo como está.', ojo:'Pendiente de confirmar con Badenia.' },
  interesPrestamoBs: { t:'Interés del préstamo Bauspar', que:'Lo que cuesta el préstamo de la Bausparkasse. Se fija desde la firma y no sube.', ej:'1,75 % para contratos grandes.', pon:'Se pone solo según el tamaño del contrato.', ojo:'Pendiente de confirmar con Badenia.' },
  zuteilung: { t:'Adjudicación', de:'Zuteilung', que:'El momento en que la Bausparkasse dice «ya puedes recibir el préstamo». Llega al cumplir el ahorro mínimo y el tiempo mínimo.', ej:'Tras unos 7 u 8 años de ahorro.', pon:'Nada; es informativo.', ojo:'La fecha exacta no está garantizada.' },
  puente: { t:'Préstamo puente', de:'Zwischenkredit o Vorausdarlehen', que:'Si quiere comprar antes de la adjudicación, la Bausparkasse le adelanta el dinero y paga solo intereses hasta llegar el Bauspar.', ej:'Compra hoy; paga solo intereses hasta llegar el Bauspar.', pon:'Pide el tipo a Badenia. Cero = se usa el del banco.', ojo:'Prefinanciación si aún no tiene el ahorro mínimo; crédito intermedio si ya lo tiene.' },
  aporte: { t:'Aportación de golpe', que:'Parte del 40 % de ahorro que mete al firmar; el resto lo ahorra al mes.', ej:'Con 40.000 € de golpe, espera unos 8 años; con 80.000 €, unos 3,6.', pon:'Elige una fila: los campos se rellenan solos.', ojo:'La espera es una estimación, no está garantizada.' },
  escenarios: { t:'¿Cuál es el caso de tu cliente?', que:'Cuatro formas de llegar a la compra. Elige la que se parece a la situación del cliente; los campos se rellenan solos.', ej:'Ya tiene 40.000 € ahorrados y quiere comprar ya: «Crédito intermedio».', pon:'Toca un botón. Puedes ajustar después cualquier campo.' },
  'esc-ahorrar': { t:'Ahorrar y esperar', que:'No tiene prisa. Ahorra cada mes hasta el 40 % y compra cuando le den el préstamo. Es la opción más barata.', ej:'Ahorra 400 € al mes durante 8 años.', pon:'Elige esta si el cliente puede esperar.' },
  'esc-intermedio': { t:'Crédito intermedio', que:'Ya tiene el 40 % ahorrado y quiere comprar ya. Recibe un préstamo puente y paga solo intereses hasta la adjudicación.', ej:'40.000 € de ahorro en un contrato de 100.000 €.', pon:'Elige esta si el ahorro mínimo ya está hecho.' },
  'esc-financiado': { t:'Con el ahorro financiado', que:'No tiene el ahorro, pero quiere comprar ya. También se le presta el 40 % que debería ahorrar. El contrato es mayor de lo que necesita.', ej:'Contrato de 100.000 € sin ahorro previo.', pon:'Elige esta si el cliente quiere comprar y no puede ahorrar antes.', ojo:'El coste de esta opción todavía es aproximado.' },
  'esc-comprar': { t:'Comprar pronto', que:'Compra en la fecha que elige con un préstamo puente y sigue ahorrando cada mes hasta la adjudicación. Paga intereses y ahorro a la vez.', ej:'Compra en 2028 y sigue ahorrando 400 € al mes.', pon:'Elige esta si la fecha de compra manda.' },
  banco: { t:'Hipoteca del banco', que:'El préstamo normal de un banco, para comparar con el Bauspar.', ej:'Un préstamo de 160.000 € a 30 años.', pon:'Nada; es el título.' },
  interesBanco: { t:'Interés del banco', que:'Lo que cobra el banco hoy por el préstamo.', ej:'4 %.', pon:'Usa los botones; si tiene una oferta real, escribe su tipo.' },
  plazo: { t:'Años para devolverlo', que:'Cuántos años tarda en pagar todo el préstamo.', ej:'30 años.', pon:'Lo normal: de 25 a 30.' },
  zinsbindung: { t:'Años con tipo fijo', de:'Zinsbindung', que:'Durante cuántos años el interés del banco no cambia. Después se negocia otro tipo, que puede ser más alto.', ej:'Tipo fijo de 10 años; en el año 11 el banco pone un tipo nuevo.', pon:'10 años es lo más común.' },
  tipoRenov: { t:'Interés después del tipo fijo', de:'Anschlussfinanzierung', que:'El tipo que suponemos para cuando acabe el tipo fijo. Nadie lo sabe hoy: es un «¿y si…?».', ej:'Si sube del 4 % al 5,5 %, la cuota sube.', pon:'Cero = el mismo. Prueba un tipo más alto para enseñar el riesgo.' },
  tilgung: { t:'Amortización inicial', de:'Tilgung', que:'Qué parte de la deuda se devuelve el primer año, además de los intereses. Cuanto más alta, antes termina.', ej:'2 % de 160.000 € = 3.200 € el primer año.', pon:'2 % salvo oferta real.' },
  sondertilgung: { t:'Pago extra al año para terminar antes', de:'Sondertilgung', que:'Dinero extra para devolver antes. Muchos bancos ponen un límite.', ej:'5.000 € cada año.', pon:'Opcional. Cero = ninguno.' },
  tope: { t:'Límite de pagos extra', que:'Lo máximo que el banco permite pagar de más al año.', ej:'Máximo el 5 % del préstamo al año.', pon:'Solo si la oferta lo indica. Cero = sin tope.' },
  recargo: { t:'Recargo por pagos extra', que:'Si el banco cobra más interés por permitir pagos extra, aquí se indica cuánto más.', ej:'Más 0,05 puntos de interés.', pon:'Solo si la oferta lo indica. Cero = ninguno.' },
  cuotaMes: { t:'Cuota al mes', que:'Lo que se paga cada mes. Si se deja a cero, la herramienta la calcula según el plazo.', ej:'1.200 € al mes.', pon:'Déjalo a cero salvo que quieras fijar el plazo.' },
  cuotaFija: { t:'Cuota durante el tipo fijo', que:'Lo que se paga cada mes mientras dura el tipo fijo. Cero = lo calcula la herramienta.', ej:'1.100 € al mes durante 10 años.', pon:'Déjalo a cero salvo que el banco ofrezca una cuota concreta.' },
  lineaDorada: { t:'Línea dorada', que:'Una marca de referencia en la gráfica, por ejemplo la jubilación, para ver cuánto queda por pagar en ese año.', ej:'Línea en el año 10.', pon:'Opcional. Cero = ninguna.' },
  diferencia: { t:'Lo que ahorra el cliente', que:'Coste total del banco menos coste total del Bauspar. Si la compra se retrasa, bajan los dos costes y la diferencia se encoge, aunque el Bauspar siga siendo más barato.', ej:'Ejemplo: 300.000 € con banco y 260.000 € con Bauspar = 40.000 € de ahorro.', pon:'Solo se lee: no hay nada que rellenar.' },
  capacidad: { t:'¿Puede pagarlo?', que:'Compara la cuota más alta del plan con el máximo que admite su ingreso.', ej:'Ingreso 5.300 € y límite del 35 % = 1.855 € al mes.', pon:'Verde: sin problema. Rojo: la cuota es demasiado alta.' },
  cuandoSano: { t:'¿Cuándo comprar?', que:'En qué fecha puede empezar sin pasar del límite de cuota.', ej:'Dentro de 2 años.', pon:'Solo se lee.' },
  grafica: { t:'Gráfica de deuda', que:'Cuánto queda por pagar cada año. La línea que baja más rápido termina antes.', ej:'La línea del Bauspar baja antes que la del banco.', pon:'Solo se lee.' },
  modoRefi: { t:'Refinanciar', que:'El cliente ya tiene una hipoteca y su tipo fijo acaba pronto. Se compara renovar con el banco frente a preparar un Bauspar desde ya.', ej:'Hipoteca de 150.000 € cuyo tipo fijo acaba en 2 años.', pon:'Elige este modo solo si ya tiene hipoteca.' },
  saldoHoy: { t:'Deuda pendiente hoy', que:'Lo que aún debe del préstamo actual. Viene en su extracto anual del banco.', ej:'142.000 €.', pon:'Pon la cifra del último extracto.' },
  fechaRefi: { t:'Fin del tipo fijo', que:'Desde esa fecha se puede negociar otro tipo o cambiar de banco. El contrato actual indica las condiciones exactas.', ej:'Marzo de 2028.', pon:'La fecha que aparece en el contrato del banco.' }
};

// Qué ayuda corresponde a cada campo de la calculadora (clave = nombre interno del campo). Así no hace falta tocar cada llamada.
var AYUDA_CAMPO = {
  pct:'pct', pagoAhorro:'ahorroMes', aportacionInicial:'aportacion', pagoPrestamo:'cuotaMes', interesPuente:'puente',
  bausparsumme:'bsum', sonderAhorro:'sonder', zinsbindung:'zinsbindung', tipoRenovacion:'tipoRenov',
  sondertilgung:'sondertilgung', recargoST:'recargo', topeST:'tope', marcaAnios:'lineaDorada', pagoPre:'cuotaFija'
};

// Icono ⓘ para una etiqueta. Si la clave no existe, no dibuja nada.
function ayudaIcono(clave){
  var a=AYUDA[clave]; if(!a) return '';
  return '<button type="button" class="ayuda-i" data-ayuda="'+clave+'" title="'+String(a.que).replace(/"/g,'&quot;')+'" aria-label="Qué es: '+a.t+'">ⓘ</button>';
}

var _ayudaAbierta=null, _ayudaOrigen=null;
function ayudaCerrar(devolverFoco){
  if(_ayudaAbierta){ _ayudaAbierta.parentNode && _ayudaAbierta.parentNode.removeChild(_ayudaAbierta); _ayudaAbierta=null; }
  if(devolverFoco && _ayudaOrigen && _ayudaOrigen.focus) _ayudaOrigen.focus();
  _ayudaOrigen=null;
}
function ayudaAbrir(boton){
  ayudaCerrar(false);
  var a=AYUDA[boton.getAttribute('data-ayuda')]; if(!a || typeof document==='undefined') return;
  var pop=document.createElement('div');
  pop.className='ayuda-pop'; pop.setAttribute('role','dialog'); pop.setAttribute('aria-label',a.t);
  pop.innerHTML='<div class="ayuda-tit">'+a.t+(a.de?' <em>('+a.de+')</em>':'')+'</div>'
    +'<p><b>Qué es:</b> '+a.que+'</p><p><b>Ejemplo:</b> '+a.ej+'</p><p><b>Qué pongo:</b> '+a.pon+'</p>'
    +(a.ojo?'<p><b>Ojo:</b> '+a.ojo+'</p>':'')
    +'<button type="button" class="ayuda-x" aria-label="Cerrar">✕</button>';
  document.body.appendChild(pop);
  if(window.innerWidth<600){ pop.classList.add('ayuda-mov'); }
  else {
    var r=boton.getBoundingClientRect(), w=pop.offsetWidth, left=r.left+window.pageXOffset;
    if(left+w>window.innerWidth-12) left=Math.max(12, window.innerWidth-w-12);
    pop.style.left=left+'px'; pop.style.top=(r.bottom+window.pageYOffset+6)+'px';
  }
  _ayudaAbierta=pop; _ayudaOrigen=boton;
  var x=pop.querySelector('.ayuda-x'); if(x) x.focus();
}

if(typeof document!=='undefined'){
  // Captura: el clic en ⓘ no llega a los demás manejadores ni activa el campo de la etiqueta.
  document.addEventListener('click',function(e){
    var t=e.target; if(!t||!t.closest) return;
    var b=t.closest('[data-ayuda]');
    if(b){ e.preventDefault(); e.stopPropagation(); if(_ayudaOrigen===b) ayudaCerrar(false); else ayudaAbrir(b); return; }
    if(t.closest('.ayuda-x')){ e.preventDefault(); ayudaCerrar(true); return; }
    if(!t.closest('.ayuda-pop')) ayudaCerrar(false);
  },true);
  document.addEventListener('keydown',function(e){ if(e.key==='Escape') ayudaCerrar(true); });
}

if(typeof module!=='undefined') module.exports={AYUDA:AYUDA, AYUDA_CAMPO:AYUDA_CAMPO, ayudaIcono:ayudaIcono};
