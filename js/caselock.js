// The lock on cases and evidence, as the reader sees it: the question for the passphrase in place of Investigate or in a window, and
// the part of Settings where the lock is put on and taken off. js/core/sealed.js does the work.
import { h, set, btn, copy, download, modal, panel, plural, toast } from './core/dom.js';
import { caseLock, vault, Locked, IDLE } from './core/store.js';
import * as S from './core/sealed.js';

const LEAST = 8;
/** A button that cannot be pressed twice while it works, and says what went wrong. */
const busy = async (b, f) => {
  const t = b.textContent;
  b.disabled = true;
  b.textContent = 'One moment…';
  try {
    return await f();
  } catch (e) {
    toast(e.message, 'bad');
  } finally {
    b.disabled = false;
    b.textContent = t;
  }
};
const field = (label, auto) => {
  const i = h('input', { type: 'password', autocomplete: auto });
  return [i, h('label', { class: 'f', style: { margin: '8px 0' } }, label, i)];
};
/** The box for the passphrase. done() runs once the cases are open in this tab. */
function entry(done) {
  const [i, row] = field('Passphrase, or your spare code', 'current-password'),
    said = h('p', { class: 'err', role: 'status' }),
    go = btn('Open my cases', null, 'hot', { type: 'submit' }),
    lost = h(
      'details',
      h('summary', 'I have neither of them any more'),
      h(
        'p',
        { class: 'note', style: { margin: '8px 0' } },
        'Then nobody can open these cases again, not even Highbrow. You can delete them, start with none, and load the last file you saved.',
      ),
      btn('Delete the locked cases', () => giveUp(done), 'sm bad'),
    ),
    el = h(
      'form',
      {
        class: 'col unlock',
        async onsubmit(e) {
          e.preventDefault();
          set(said);
          if (!i.value) return i.focus();
          if (!caseLock.shut()) return done(); // opened meanwhile, or the lock was taken off in another tab
          const typed = i.value,
            how = await busy(go, () => S.enter(typed));
          if (how === undefined) return;
          if (!how) {
            set(said, 'That does not fit. Look at capital letters and at the language of the keyboard.');
            return i.select();
          }
          i.value = '';
          // many people use the same words for both
          if (how === 'pass' && vault.locked() && (await vault.open(typed).catch(console.error)))
            dispatchEvent(new Event('hb:keys'));
          if (how === 'code') toast('Opened with the spare code. Choose a new passphrase in Settings.');
          done();
        },
      },
      row,
      said,
      h('div', { class: 'row' }, go),
      lost,
    );
  return { el, focus: () => i.focus({ preventScroll: true }) };
}
async function giveUp(done) {
  const n = await S.count(),
    what = `${plural(n.cases, 'case')}${n.files ? ` and ${plural(n.files, 'evidence file')}` : ''}`,
    word = h('input', { autocomplete: 'off', autocapitalize: 'off' }),
    d = modal(
      'Delete the locked cases?',
      h('p', `${what} will be gone for good. There is no bin for this. Files that you saved elsewhere are not touched.`),
      h('label', { class: 'f', style: { margin: '8px 0' } }, 'Type the word delete', word),
      h(
        'div',
        { class: 'row' },
        btn(
          'Delete them',
          async e => {
            if (word.value.trim().toLowerCase() !== 'delete') return word.focus();
            await busy(e.currentTarget, S.giveUp);
            d.close();
            if (caseLock.on()) return;
            toast('The locked cases are gone. You can start anew.');
            done();
          },
          'bad',
        ),
        btn('Keep them', () => d.close()),
      ),
    );
}
/** Stands in place of Investigate while the cases are locked. */
export function screen() {
  const e = entry(() => {});
  return {
    el: h(
      'div',
      { class: 'shutcases' },
      panel('Your cases are locked', [h('p', { class: 'note' }, 'Everything else in Highbrow works without them.'), e.el], {
        hide: false,
      }),
    ),
    focus: e.focus,
  };
}
let asking;
/** Asks in a window. Resolves when the cases are open, and ends with an error when the reader closes the window. */
export const ask = () =>
  (asking ||= new Promise((ok, no) => {
    let open = false;
    const e = entry(() => {
        open = true;
        d.close();
        ok();
      }),
      d = modal('Your cases are locked', e.el);
    d.addEventListener('close', () => open || no(new Locked('Your cases stayed locked.')));
    e.focus();
  }).finally(() => (asking = null)));

/** Shows a spare code, which is nowhere to be found afterwards. */
function showCode(code, more) {
  const d = modal(
    'Your spare code',
    more,
    h('p', 'Write this down and keep it away from this device. It opens your cases if you forget the passphrase.'),
    h('p', { class: 'mono sparecode' }, code),
    h(
      'div',
      { class: 'row' },
      btn('I have it', () => d.close(), 'hot'),
      btn('Copy it', () => copy(code)),
      btn('Save it as a file', () =>
        download(
          'highbrow-spare-code.txt',
          `Spare code for the cases in Highbrow on ${location.host}\n\n${code}\n\nIt opens the cases if the passphrase is forgotten. Keep it away from the device.\n`,
          'text/plain',
        ),
      ),
    ),
    h(
      'p',
      { class: 'fine', style: { marginTop: '10px' } },
      'It is not shown again. While your cases are open you can make a new one in Settings.',
    ),
  );
}
/** Two boxes for a new passphrase and a button. f(passphrase) does it. */
function choose(label, go, f) {
  const [a, aRow] = field(`${label}, at least ${LEAST} characters`, 'new-password'),
    [b, bRow] = field('The same once more', 'new-password');
  return h(
    'form',
    {
      async onsubmit(e) {
        e.preventDefault();
        if (a.value.length < LEAST) {
          a.focus();
          return toast(`Choose a passphrase of at least ${LEAST} characters.`, 'bad');
        }
        if (a.value !== b.value) {
          b.select();
          return toast('The two are not the same.', 'bad');
        }
        await busy(e.submitter || e.target.querySelector('button'), () => f(a.value));
      },
    },
    aRow,
    bRow,
    btn(go, null, 'sm', { type: 'submit' }),
  );
}
/** The part of Settings. changed(): the lock was put on or taken off, so what Settings says about it is no longer right. */
export function box(changed) {
  const el = h('div', { class: 'col' }),
    now = () => `${caseLock.on()} ${caseLock.shut()}`;
  let drawn;
  const draw = () => {
    drawn = now();
    changed();
    if (!caseLock.on())
      return set(
        el,
        h(
          'p',
          { class: 'note' },
          'Choose a passphrase, and your cases and their evidence are stored so that nobody can read them without it: nobody who picks up this device, and no other page on this address. You are asked for it when you open Highbrow and go to your cases.',
        ),
        h(
          'p',
          { class: 'note' },
          'You also get a spare code to write down. If you lose both, nobody can open the cases again. So save everything to a file first, with the button below.',
        ),
        choose('Passphrase', 'Lock my cases', async pass => {
          const { code, left } = await S.start(pass);
          draw();
          showCode(
            code,
            h(
              'p',
              left
                ? `Your cases are locked, but there was no room to lock ${plural(left, 'file')}. Delete something you do not need; they are locked the next time you open your cases.`
                : 'Your cases and evidence are locked now.',
            ),
          );
        }),
      );
    if (caseLock.shut())
      return set(
        el,
        h('p', { class: 'note' }, 'Your cases and evidence are locked.'),
        entry(() => caseLock.on() && toast('Your cases are open in this tab.')).el,
      );
    const form = h('div', { hidden: true }, [
      choose('New passphrase', 'Use this one', async pass => {
        await S.newPass(pass);
        toast('From now on the new passphrase opens your cases.');
        draw();
      }),
    ]);
    set(
      el,
      h(
        'p',
        { class: 'note' },
        `Your cases and evidence are locked with a passphrase. In this tab they are open until you close it, until ${IDLE} hours have passed without a touch, or until you lock them.`,
      ),
      h(
        'div',
        { class: 'row' },
        btn('Lock my cases now', e => busy(e.currentTarget, lockNow), 'hot'),
        btn('Change the passphrase', () => {
          form.hidden = !form.hidden;
          if (!form.hidden) form.querySelector('input').focus();
        }),
        btn('New spare code', e =>
          busy(e.currentTarget, async () => showCode(await S.newSpare(), h('p', 'The code you had does not work any more.'))),
        ),
        btn('Take the lock off', async e => {
          if (!confirm('Take the lock off? Then whoever uses this browser can read your cases again.')) return;
          await busy(e.currentTarget, S.stop);
          if (caseLock.on()) return;
          toast('Your cases and evidence are no longer locked.');
        }),
      ),
      form,
    );
  };
  draw();
  // opened here or in the small window, or no longer locked. What is being typed is left alone when nothing of that has changed.
  const follow = () => {
    if (!el.isConnected) return removeEventListener('hb:cases', follow);
    if (drawn !== now()) draw();
  };
  addEventListener('hb:cases', follow);
  return el;
}
/** Locks the cases in every tab. */
export async function lockNow() {
  await S.shut();
  document.querySelector('dialog[open][aria-label="Settings"]')?.close();
  toast('Your cases are locked, in every other open tab too.');
}
