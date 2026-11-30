// Ayudas ⓘ: cada ayudaIcono('…') del Proyecto inmobiliario tiene su texto, y los textos cumplen el formato.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { AYUDA, AYUDA_CAMPO, ayudaIcono } = require('../ayuda.js');

const RAIZ = path.join(__dirname, '..');
const INM = fs.readFileSync(path.join(RAIZ, 'inmueble.js'), 'utf8');

test('cada ayudaIcono(…) de inmueble.js tiene entrada en AYUDA', () => {
  const claves = [...INM.matchAll(/ayudaIcono\('([a-zA-Z0-9_-]+)'\)/g)].map((m) => m[1]);
  assert.ok(claves.length >= 2, 'debe haber al menos dos ayudas en el Proyecto inmobiliario');
  claves.forEach((c) => assert.ok(AYUDA[c], 'falta la ayuda: ' + c));
});

test('cada entrada tiene nombre, qué es, ejemplo y qué pongo no vacíos', () => {
  Object.keys(AYUDA).forEach((k) => {
    ['t', 'que', 'ej', 'pon'].forEach((campo) => {
      assert.ok(typeof AYUDA[k][campo] === 'string' && AYUDA[k][campo].trim().length > 0, k + '.' + campo);
    });
  });
});

test('ninguna ayuda supera 60 palabras', () => {
  Object.keys(AYUDA).forEach((k) => {
    const a = AYUDA[k];
    const n = [a.t, a.que, a.ej, a.pon, a.ojo || ''].join(' ').split(/\s+/).filter(Boolean).length;
    assert.ok(n <= 60, k + ' tiene ' + n + ' palabras');
  });
});

test('ayudaIcono dibuja el botón con su clave y devuelve vacío si no existe', () => {
  assert.match(ayudaIcono('precio'), /data-ayuda="precio"/);
  assert.equal(ayudaIcono('no-existe'), '');
});

test('cada campo de la calculadora con ayuda apunta a una entrada que existe', () => {
  Object.keys(AYUDA_CAMPO).forEach((campo) => assert.ok(AYUDA[AYUDA_CAMPO[campo]], campo + ' → ' + AYUDA_CAMPO[campo]));
});
