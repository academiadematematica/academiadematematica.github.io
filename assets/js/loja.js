/* =========================================================
   Loja: marca no menu lateral a categoria que está no ecrã.
   Sem JavaScript, o menu funciona na mesma (links para as secções).
   ========================================================= */
(function () {
  'use strict';

  var links = document.querySelectorAll('.loja-menu a[href^="#"]');
  if (!links.length || !('IntersectionObserver' in window)) return;

  var porId = {};
  for (var i = 0; i < links.length; i++) porId[links[i].getAttribute('href').slice(1)] = links[i];

  function marcar(id) {
    for (var j = 0; j < links.length; j++) links[j].removeAttribute('aria-current');
    if (porId[id]) porId[id].setAttribute('aria-current', 'true');
  }

  var visiveis = {};
  var obs = new IntersectionObserver(function (entradas) {
    entradas.forEach(function (e) { visiveis[e.target.id] = e.isIntersecting; });
    // a primeira categoria (por ordem na página) que está visível
    for (var id in porId) {
      if (visiveis[id]) { marcar(id); return; }
    }
  }, { rootMargin: '-20% 0px -55% 0px' });

  Object.keys(porId).forEach(function (id) {
    var s = document.getElementById(id);
    if (s) obs.observe(s);
  });
})();
