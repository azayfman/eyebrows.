/* Runs before the app, in old syntax on purpose: explains itself when the browser is too old or a file did not arrive, and keeps the
   app from starting inside somebody else's page. */
(function () {
  // GitHub Pages cannot send the rule against that, and a page cannot state it about itself. What is shown instead does nothing.
  if (window.top !== window.self) {
    var body = document.createElement('body'),
      box = document.createElement('div'),
      why = document.createElement('p'),
      out = document.createElement('a');
    document.documentElement.replaceChild(body, document.body); // what is still to come, the app, belongs to the old one and never runs
    window.stop();
    box.className = 'boot';
    why.textContent = 'Highbrow does not open inside another page.';
    why.style.marginBottom = '12px';
    out.textContent = 'Open Highbrow';
    out.href = location.href.split('#')[0];
    out.target = '_blank';
    out.rel = 'noopener noreferrer';
    out.className = 'btn hot';
    box.appendChild(why);
    box.appendChild(out);
    body.appendChild(box);
    return;
  }
  var cover = document.getElementById('loading');
  function say(title, text) {
    var v = document.getElementById('view');
    if (!v || window.highbrowStarted) return;
    if (cover && cover.parentNode) cover.parentNode.removeChild(cover); // it must never hide what is said here
    v.textContent = '';
    var d = document.createElement('div'),
      h = document.createElement('p'),
      p = document.createElement('p'),
      b = document.createElement('button');
    d.className = 'boot';
    h.textContent = title;
    p.textContent = text;
    p.className = 'note';
    b.textContent = 'Try again';
    b.className = 'btn';
    b.onclick = function () {
      location.reload();
    };
    d.appendChild(h);
    d.appendChild(p);
    d.appendChild(b);
    v.appendChild(d);
  }
  var old =
    !('noModule' in document.createElement('script')) ||
    typeof Object.hasOwn !== 'function' ||
    typeof Array.prototype.at !== 'function' ||
    typeof structuredClone !== 'function' ||
    typeof HTMLDialogElement !== 'function';
  function check() {
    if (old)
      say(
        'This browser is too old for Highbrow.',
        'It needs Safari 16.4 or newer (iOS 16.4 on iPhone), or a Chrome, Edge or Firefox from 2023 or later. Update the browser or the phone, then come back.',
      );
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check);
  else check();
  window.addEventListener(
    'error',
    function (e) {
      var t = e.target;
      if (t && t.tagName === 'SCRIPT')
        say('Highbrow could not load.', 'A part of the site did not arrive. Check the connection and try again.');
    },
    true,
  );
  // Screen readers hear it once, and only when there is something to wait for; the steps on the screen change too fast for them
  setTimeout(function () {
    if (cover) cover.querySelector('[role=status]').textContent = 'Highbrow is loading.';
  }, 600);
  setTimeout(function () {
    say(
      'Highbrow is taking long to start.',
      'The connection may be slow, or something blocks part of the site. You can wait or try again.',
    );
  }, 20000);
})();
