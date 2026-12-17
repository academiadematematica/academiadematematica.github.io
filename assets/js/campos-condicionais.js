/* =========================================================
   Campos "Outro" condicionais

   Uso no HTML:
     <select data-outro="id-do-campo-extra"> ... <option value="Outro">Outro</option></select>
     <div class="field" id="id-do-campo-extra"> <label>…</label> <input …> </div>

   - O campo extra só aparece quando se escolhe "Outro" e, nesse caso, passa a obrigatório.
   - Quando volta a ficar escondido, o valor é apagado (não segue no email).
   - Se uma linha .form-row ficar sem campos visíveis, é escondida também.
   - Sem JavaScript, os campos extra ficam sempre visíveis e opcionais.
   ========================================================= */
(function () {
  'use strict';

  document.querySelectorAll('select[data-outro]').forEach(function (select) {
    var extra = document.getElementById(select.getAttribute('data-outro'));
    if (!extra) return;
    var input = extra.querySelector('input, textarea');
    var row = extra.parentElement && extra.parentElement.classList.contains('form-row')
      ? extra.parentElement : null;

    function update() {
      var show = select.value === 'Outro';
      extra.hidden = !show;
      if (input) {
        input.required = show;
        if (!show) input.value = '';
      }
      if (row) {
        var visible = Array.prototype.some.call(row.children, function (el) { return !el.hidden; });
        row.hidden = !visible;
      }
    }

    select.addEventListener('change', update);
    update();
  });
})();
