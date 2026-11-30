// Textos de ayuda (ⓘ) del Proyecto inmobiliario. Una entrada por término; máximo 60 palabras por entrada.
// Campos: t = nombre en pantalla · de = nombre en alemán (opcional) · que = qué es · ej = ejemplo con números · pon = qué escribir · ojo = aviso (opcional).
var AYUDA = {
  precio: { t:'Precio de la vivienda', de:'', que:'Lo que pide el vendedor, sin gastos de compra.', ej:'Piso anunciado en 200.000 €.', pon:'El precio del anuncio o el que se ha acordado.', ojo:'' },
  capital: { t:'Dinero propio', de:'', que:'Ahorro que el cliente pone de su bolsillo el día de la compra, sin pedirlo al banco.', ej:'Tiene 40.000 € en la cuenta.', pon:'Solo lo que puede usar sin quedarse sin colchón. El color avisa si es poco.', ojo:'No cuentes el dinero que necesita para emergencias.' },
  zinsbindung: { t:'Años con tipo fijo', de:'Zinsbindung', que:'Durante cuántos años el interés del banco no cambia. Después se negocia otro tipo, que puede ser más alto.', ej:'Tipo fijo de 10 años; en el año 11 el banco pone un tipo nuevo.', pon:'10 años es lo más común.', ojo:'' }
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

if(typeof module!=='undefined') module.exports={AYUDA:AYUDA, ayudaIcono:ayudaIcono};
