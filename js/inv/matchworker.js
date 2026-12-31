// Compares pictures away from the page, so that it stays usable. Used by alikeAll() in picture.js only.
import { lay } from './match.js';

onmessage = ({ data: { a, list } }) => {
  for (const b of list) {
    const o = lay(a, b);
    postMessage(o);
  }
};
