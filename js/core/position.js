// Where the reader is. The browser asks them first. When it says no, a window tells how to allow it on this very device, and leads to
// the box where a place can be typed instead.
import { btn, h, modal, toast } from './dom.js';

/** What to press to allow it, in the order of the steps. nav: the browser's own words about itself. host: the name of this site. */
export function stepsFor(nav = navigator, host = location.hostname) {
  const ua = nav.userAgent || '',
    pad = /iPad/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1), // an iPad calls itself a Mac
    again = 'Press “Try again” here. If nothing changes, load this page again.';
  if (pad || /iPhone|iPod/.test(ua)) {
    const other = { CriOS: 'Chrome', FxiOS: 'Firefox', EdgiOS: 'Edge', DuckDuckGo: 'DuckDuckGo' },
      name = other[/CriOS|FxiOS|EdgiOS|DuckDuckGo/.exec(ua)?.[0]];
    return {
      on: pad ? 'this iPad' : 'this iPhone',
      steps: [
        'Open the app “Settings”, then “Privacy & Security” and “Location Services”. That has to be on.',
        `In the list below it, press “${name || 'Safari Websites'}” and choose “While Using the App”.`,
        nav.standalone
          ? 'Close Highbrow completely and open it again. When it asks for your position, press “Allow”.'
          : !name && 'In Safari, open the menu at the address of this page, then “Website Settings”. Set “Location” to “Allow”.',
        !nav.standalone && again,
      ].filter(Boolean),
    };
  }
  if (/Android/.test(ua))
    return {
      on: 'this phone',
      steps: [
        'Press the sign at the left of the address, then “Permissions”, and switch “Location” on.',
        'It also has to be on for the whole phone. Pull down from the top of the screen to see it.',
        again,
      ],
    };
  const mac = /Macintosh/.test(ua),
    safari = mac && /Safari\//.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua);
  return {
    on: 'this computer',
    steps: [
      safari
        ? `In the menu at the top of the screen, open “Safari”, then “Settings”, “Websites” and “Location”. Choose “Allow” for ${host}.`
        : /Firefox/.test(ua)
          ? 'Press the crossed-out sign at the left of the address, and remove the block on your location.'
          : 'Press the sign at the left of the address of this page, and switch “Location” on.',
      mac && 'The Mac has to allow it too: “System Settings”, “Privacy & Security”, “Location Services”.',
      /Windows/.test(ua) && 'Windows has to allow it too: “Settings”, “Privacy & security”, “Location”.',
      again,
    ].filter(Boolean),
  };
}

/* The window after a no. Gives the position when the next try brings one, else null. */
const refused = (how, again) =>
  new Promise(ok => {
    const { type } = how,
      { on, steps } = stepsFor(),
      none = () => ok(null),
      go = f => () => {
        d.removeEventListener('close', none);
        d.close();
        f();
      },
      d = modal(
        'Your position is not known',
        h(
          'p',
          again
            ? 'The browser still does not let this page read your position.'
            : 'Your browser did not let this page read your position.',
          type && ' You can type a place instead.',
        ),
        h('h3', `To allow it on ${on}`),
        h(
          'ol',
          { class: 'inorder' },
          steps.map(t => h('li', t)),
        ),
        h(
          'div',
          { class: 'row', style: { marginTop: '12px' } },
          type && btn('Type a place instead', go(() => (none(), type())), 'hot'), // prettier-ignore
          btn('Try again', go(() => ok(ask(how, true)))), // prettier-ignore
        ),
      );
    d.addEventListener('close', none);
  });
/* button: cannot be pressed a second time while the browser looks. */
function ask(how, again) {
  const { type, button: b } = how,
    held = b && document.activeElement === b,
    ready = () => {
      if (!b) return;
      b.disabled = false;
      if (held && document.activeElement === document.body) b.focus({ preventScroll: true });
    };
  if (b) b.disabled = true;
  return new Promise(ok =>
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude: lat, longitude: lon, accuracy } }) => {
        ready();
        ok({ lat, lon, accuracy });
      },
      e => {
        ready();
        if (e.code === 1) return ok(refused(how, again));
        toast('Your position could not be found. Location may be switched off on this device.', 'bad', typing(type));
        ok(null);
      },
      { maximumAge: 6e5, timeout: 15e3 },
    ),
  );
}
const typing = type => type && { t: 'Type a place instead', run: type };
/**
 * Asks the browser where the reader is: { lat, lon, accuracy: in metres }, or null when it does not say. Then the reader has been told
 * why and what to do. how: { type: goes to the box where a place can be typed, button: the one that was pressed }.
 */
export async function myPosition(how = {}) {
  if (navigator.geolocation) return ask(how);
  toast('This browser cannot tell your position.', 'bad', typing(how.type));
  return null;
}
