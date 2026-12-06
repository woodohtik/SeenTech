// «احجز عرضاً» (the landing page) and «سجل اهتمامك» (the waiting pages):
// seen-seo-home-landing-pages-task.md phase 4, seen-trust-compliance-task.md
// phase 5. Every form[data-lead-kind] is checked here, sent to POST /api/leads,
// and shows its success only once the server answers ok. On a failure the
// fields stay as typed and [data-lead-error] shows.
(function () {
  function mobile(raw) {
    var d = String(raw || '').replace(/[\s-]/g, '').replace(/^\+/, '');
    var local = d.indexOf('966') === 0 ? '0' + d.slice(3) : d.charAt(0) === '5' ? '0' + d : d;
    return /^05\d{8}$/.test(local) ? local : null;
  }
  function bind(form) {
    if (form.__leadBound) return;
    form.__leadBound = true;
    var kind = form.getAttribute('data-lead-kind');
    var fields = form.querySelector('[data-lead-fields]');
    var success = form.querySelector('[data-lead-success]');
    var error = form.querySelector('[data-lead-error]');
    var button = form.querySelector('button[type=submit]');
    var label = form.querySelector('[data-lead-label]');
    var busy = form.querySelector('[data-lead-busy]');
    function el(n) { return form.elements.namedItem(n); }
    function val(n) { var e = el(n); return e ? String(e.value || '').trim() : ''; }
    function sending(on) {
      if (button) button.disabled = on;
      if (label) label.hidden = on;
      if (busy) busy.hidden = !on;
    }
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var ok = true;
      function mark(n, bad) {
        var e = el(n); if (!e) return;
        var f = e.closest('.field'); if (f) f.classList.toggle('invalid', bad);
        if (bad) ok = false;
      }
      var phone = mobile(val('phone'));
      mark('name', val('name').length < 2);
      mark('phone', !phone);
      var body = { kind: kind, name: val('name'), phone: phone, website: val('website') };
      if (kind === 'landing_demo') { mark('activity', !val('activity')); body.activity = val('activity'); }
      else { mark('city', val('city').length < 2); mark('interest', !val('interest')); body.city = val('city'); body.interest = val('interest'); }
      if (!ok) return;
      if (error) error.hidden = true;
      sending(true);
      fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return r.ok && j && j.ok; }); })
        .catch(function () { return false; })
        .then(function (saved) {
          if (saved) {
            if (fields) fields.style.display = 'none';
            if (success) success.classList.add('show');
            return;
          }
          sending(false);
          if (error) error.hidden = false;
        });
    });
    Array.prototype.forEach.call(form.querySelectorAll('input,select'), function (i) {
      i.addEventListener('input', function () { var f = i.closest('.field'); if (f) f.classList.remove('invalid'); });
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('form[data-lead-kind]'), bind);
})();
