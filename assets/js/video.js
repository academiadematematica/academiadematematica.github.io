/* =========================================================
   Vídeos do YouTube, carregados só quando a pessoa clica
   (a partir do domínio de privacidade reforçada youtube-nocookie.com).

   - Fichas: o link "Ver explicação em vídeo" abre o vídeo por baixo
     do exercício; um segundo clique fecha-o.
   - Página de vídeos: a miniatura é substituída pelo leitor.

   Sem JavaScript, os links abrem o vídeo no YouTube.
   ========================================================= */
(function () {
  'use strict';

  if (window.__videoJs) return; // o script pode estar incluído mais de uma vez
  window.__videoJs = true;

  var VALIDO = /^[A-Za-z0-9_-]{11}$/;

  function criarIframe(id, titulo) {
    var iframe = document.createElement('iframe');
    iframe.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0';
    iframe.title = titulo || 'Vídeo';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.className = 'video__iframe';
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    return iframe;
  }

  /* Fichas: abre/fecha o vídeo por baixo do exercício */
  function alternarNoExercicio(link) {
    var id = link.getAttribute('data-video-inline');
    if (!VALIDO.test(id)) return;
    var p = link.closest('.exercicio__video');
    var aberto = p.nextElementSibling;
    if (aberto && !aberto.classList.contains('video-inline')) aberto = null;

    // fecha o que estiver aberto neste exercício
    if (aberto) aberto.remove();
    var links = p.querySelectorAll('a[data-video-inline]');
    for (var i = 0; i < links.length; i++) links[i].setAttribute('aria-expanded', 'false');

    // se era o mesmo vídeo, fica fechado
    if (aberto && aberto.getAttribute('data-video') === id) return;

    var caixa = document.createElement('div');
    caixa.className = 'video-inline';
    caixa.setAttribute('data-video', id);
    caixa.appendChild(criarIframe(id, link.getAttribute('data-video-title')));
    p.insertAdjacentElement('afterend', caixa);
    link.setAttribute('aria-expanded', 'true');
  }

  document.addEventListener('click', function (e) {
    var inline = e.target.closest('a[data-video-inline]');
    if (inline) {
      e.preventDefault();
      alternarNoExercicio(inline);
      return;
    }

    var link = e.target.closest('a[data-video-id]');
    if (!link) return;
    var id = link.getAttribute('data-video-id');
    if (!VALIDO.test(id)) return;
    e.preventDefault();
    var iframe = criarIframe(id, link.getAttribute('data-video-title'));
    link.replaceWith(iframe);
    iframe.focus();
  });
})();
