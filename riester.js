/* Riester-Rente (§§ 79–99 EStG) — parámetros del régimen vigente y fecha de la reforma. UNA sola copia para todas las herramientas
   (Jubilación, Análisis): antes cada HTML llevaba sus propias cifras.
   RÉGIMEN «antiguo» = el vigente en 2026 (Grundzulage 175 €, Kinderzulage 300 €/185 €, Mindesteigenbeitrag 4 % con tope 2.100 € y suelo 60 €).
   REFORMA: la ley de reforma de la previsión privada fomentada (Altersvorsorge-Reformgesetz) fue aprobada por el Bundestag el 27.03.2026 y por el
   Bundesrat el 08.05.2026, y el sistema nuevo se aplica desde el 01.01.2027: desde esa fecha ya no se abren contratos Riester con el régimen antiguo
   y los contratos existentes siguen con sus reglas. Fuentes: DRV (Altersvorsorge-Reformgesetz) y Bundesfinanzministerium (FAQ de la reforma).
   Las cifras de la ayuda del régimen NUEVO (porcentajes sobre la aportación, mínimo anual) NO están aquí: las fuentes consultadas todavía difieren entre
   el proyecto del Gobierno y la versión final del comité, así que no se calcula con ellas hasta confirmarlas con el texto publicado (⟦PENDIENTE⟧).
   Cuando haya un régimen nuevo confirmado, se añade como otra entrada de REGIMENES y no se toca la antigua. */
var AORAES_RIESTER=(function(){
  var REFORMA_DESDE='2027-01-01';
  var REGIMENES={
    antiguo:{
      grundzulage:175,
      kinderzulageNueva:300,        // hijos nacidos desde el 01.01.2008
      kinderzulageAntigua:185,      // hijos nacidos hasta el 31.12.2007
      corteNacimiento:2008,
      sockelbetrag:60,              // aportación mínima anual
      mindesteigenbeitragPct:0.04,  // 4 % de los ingresos del año anterior, con tope en hoechstbetrag y menos las ayudas
      hoechstbetrag:2100,           // máximo fomentado (aportación propia + ayudas) y deducible
      bonusEntrada:200, edadBonusEntrada:25,   // una sola vez, menores de 25 años
      ultimoDiaContratoNuevo:'2026-12-31'
    }
  };
  function iso(f){
    if(typeof f==='string') return f.slice(0,10);
    var d=f instanceof Date?f:new Date(); var m=('0'+(d.getMonth()+1)).slice(-2), dd=('0'+d.getDate()).slice(-2);
    return d.getFullYear()+'-'+m+'-'+dd;
  }
  // Situación a una fecha (por defecto hoy): «antes» = todavía se puede abrir un contrato con el régimen antiguo; «despues» = ya no.
  function estado(fecha){
    var f=iso(fecha), despues=f>=REFORMA_DESDE;
    return {fecha:f, reformaVigente:despues, nuevosContratosRegimenAntiguo:!despues, reformaDesde:REFORMA_DESDE, ultimoDiaContratoNuevo:REGIMENES.antiguo.ultimoDiaContratoNuevo};
  }
  return {REFORMA_DESDE:REFORMA_DESDE, REGIMENES:REGIMENES, antiguo:REGIMENES.antiguo, estado:estado};
})();
if(typeof module!=='undefined'&&module.exports){ module.exports=AORAES_RIESTER; }
