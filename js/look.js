/* Dark, light, or as the device has it: chosen in Settings. Stands before the stylesheets have drawn anything and in old syntax, so that
   no page flashes up in the wrong look. Everything else about the light look is in css/light.css. */
(function () {
  var page = document.documentElement,
    device = window.matchMedia('(prefers-color-scheme: light)');
  function look() {
    var chosen = null;
    try {
      chosen = JSON.parse(localStorage.getItem('hb.look'));
    } catch (e) {
      // no storage here, or something odd in it: the usual look
    }
    var light = chosen === 'light' || (chosen === 'device' && device.matches);
    page.classList.toggle('light', light);
    document.querySelector('meta[name=theme-color]').content = light ? '#ffffff' : '#0b0910';
  }
  look();
  device.addEventListener('change', look);
  window.addEventListener('hb:look', look);
  window.addEventListener('storage', look); // chosen in another tab
})();
