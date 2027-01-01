// What is shown on the map, as buttons along its top: one for each layer, one for everything, and the film of the radar.
import { toast } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { LAYERS, MEASURES, MODULES } from './layers.js';
import { signOf } from './marks.js';
import { player } from './play.js';
import { strip } from './strip.js';
import { rampOf } from './colours.js';

/** S: the map view. P: its parts, see map.js. */
export function shownButtons(S, P) {
  const { map, el } = S,
    { shown } = P;
  const shownHere = new Set(), // everything that was on since this section was opened, so that it can be brought back
    line = strip({
      turn: (id, on) => (id === 'choro' ? P.colours.choose(on ? S.lastMeasure : '') : P.load.turn(id, on)),
      all: () => pressAll(),
    }),
    /* The button for everything: hides it, brings it back, or begins again with the usual layers where nothing is left. */
    nothing = () => !away && !S.on.size && !S.measure && MODULES[S.module]?.on.length > 0,
    pressAll = () => (away ? bringBack() : nothing() ? usual() : hideAll()),
    allWords = () => (away ? 'Show again' : nothing() ? 'Usual layers' : 'Hide all');
  el.append(line.el);
  const film = player(
      map,
      () => update(),
      l =>
        toast(
          l.length > 3
            ? `${l.length} pictures of the last two hours are not there. They are left out.`
            : `There is no picture of ${l.map(clockAt).join(' and ')}, so it is left out.`,
        ),
    ),
    clockAt = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  let away = null; // what "Hide all" took away
  // how many, or the words that say more than a number; "on" is what the button itself says
  const nameOf = id => shown(id)?.name || LAYERS[id].name, // some are called after what is in them
    pillText = (d, id) => (d.text === 'on' ? '' : d.text || P.load.howMany(d, id));
  function update() {
    const M = MEASURES.find(m => m.id === (S.measure || S.lastMeasure)),
      l = Object.keys(LAYERS)
        .filter(id => shownHere.has(id))
        .map(id => {
          const s = S.state[id] || {},
            d = shown(id);
          return {
            id,
            name: nameOf(id),
            ...signOf(LAYERS[id], d),
            on: S.on.has(id),
            // of areas and lines only what says more than the number of pieces they are drawn with
            text: s.err || s.viewErr ? 'failed' : P.load.unread(id) ? '…' : d?.type === 'points' ? pillText(d, id) : (/areas|lines/.test(d?.type) && d.text) || '', // prettier-ignore
          };
        });
    for (let i = l.length; i--;) {
      const { id, on } = l[i],
        d = on && shown(id);
      if (!d?.frames?.length) continue;
      const run = film.at(id);
      l.splice(i + 1, 0, {
        id: id + '>play',
        name: !run ? 'Play the last 2 hours' : run.going ? clockAt(run.t) + (run.of ? `, loading ${run.have} of ${run.of}` : '') : `Loading ${run.have} of ${run.of}…`, // prettier-ignore
        says: run ? `Stop: ${LAYERS[id].name}` : `Play the last 2 hours: ${LAYERS[id].name}`,
        icon: run ? '■' : '▶',
        on: true,
        act: () => film.press(id, shown(id)),
      });
    }
    if (M) l.push({ id: 'choro', name: M.name, color: rampOf(M)[3], on: !!S.measure });
    line.update(l, away && [...away.on, away.measure ? 'choro' : ''], allWords());
    P.list.update();
  }
  function hideAll() {
    away = { on: [...S.on], measure: S.measure || '' };
    [...S.on].forEach(i => P.load.turn(i, false));
    P.colours.choose('');
    keepAway(away);
    update();
  }
  /* Has just these layers on, and this colour for the countries. */
  function setLayers(on, by) {
    const was = [...S.on];
    for (const i of was) if (!on.includes(i)) P.load.turn(i, false);
    for (const i of on) if (!was.includes(i)) P.load.turn(i, true);
    if ((S.measure || '') !== by) P.colours.choose(by, true);
  }
  const keepAway = a => put('hidden.' + S.module, (away = a));
  /* What this section shows at first: its usual layers, and the panels beside the map. Somebody may have spent some time on choosing
     others, so there is a way back. back(): to what the map showed. */
  function usual(back) {
    const { on, measure = '' } = MODULES[S.module],
      was = { on: [...S.on], by: S.measure || '', away },
      layers = on.length !== was.on.length || on.some(i => !was.on.includes(i)) || was.by !== measure,
      panels = el.classList.contains('sidehid');
    if (layers) {
      keepAway(null);
      setLayers(on, measure);
    }
    if (panels) S.toggleSides();
    const what = [layers && 'the usual layers', panels && 'the panels'].filter(Boolean).join(' and ');
    if (!what) return;
    toast(`${what[0].toUpperCase()}${what.slice(1)} are back.`, null, {
      t: 'Undo',
      run: () => {
        if (panels) S.toggleSides();
        if (layers) {
          setLayers(was.on, was.by);
          keepAway(was.away);
          update();
        }
        back?.();
      },
    });
  }
  function bringBack() {
    const { on, measure } = away;
    keepAway(null);
    on.filter(i => LAYERS[i]).forEach(i => P.load.turn(i, true));
    P.colours.choose(measure);
  }

  return {
    line,
    film,
    update,
    nameOf,
    setLayers,
    usual,
    keepAway,
    press: pressAll,
    words: allWords,
    /** This layer was switched on. */
    came: id => shownHere.add(id),
    /** A section opens, with these layers. */
    begin(want) {
      shownHere.clear();
      away = pref('hidden.' + S.module, null);
      for (const i of [...want, ...(away?.on || [])]) if (LAYERS[i]) shownHere.add(i);
      S.lastMeasure = away?.measure || '';
    },
  };
}
