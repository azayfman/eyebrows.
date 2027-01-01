import { h, btn, modal } from '../core/dom.js';
// What the buttons of the graph do, in short words, for people who meet it for the first time and for phones, which show no tooltips.
const PARTS = [
  [
    'In three steps',
    [
      ['1. Add something', 'Type a company, a website, a name or a place under “Add to the graph”.'],
      [
        '2. Look it up',
        'Press the item, then a line under “Lookups”. Only then is a source asked. What it finds is added with a line to it.',
      ],
      ['3. Check it', 'Press a line, or “Change” next to a link, and say how sure you are. The Case desk makes a report of it.'],
    ],
  ],
  [
    'The lines',
    [
      ['Full', 'Certain: a source says so, or you do.'],
      ['Dashed', 'Likely.'],
      ['Dotted', 'Only the name fits. It may be somebody else, so check it first.'],
    ],
  ],
  [
    'Over the graph',
    [
      ['Organic', 'Linked items move close to each other. The best choice at the start.'],
      ['Tree', 'From the main item downwards, step by step.'],
      ['Branches', 'One item with a list for each kind of link. Easy to read on a phone.'],
      ['Circle', 'All items on one ring, the most linked ones first.'],
      ['By kind', 'People, companies, places and so on in columns of their own.'],
      ['Groups', 'Items that hang together in heaps of their own.'],
      ['List', 'The same items as a table.'],
      ['Fit', 'Shows everything at once.'],
      [
        'Open a file',
        'Opens a saved case, or adds a list from a spreadsheet (CSV) or a graph file (GraphML, GEXF) to the open one.',
      ],
      ['On the map', 'Shows all items that have a place on the world map, with the links between them as lines.'],
      ['Undo, Redo', 'Takes the last change back, and does it again.'],
      ['Select several', 'Each press adds an item to the choice. Then you can link, merge, hide or delete them together.'],
      ['Link words', 'Finds items that share an unusual word, and links those you choose.'],
      ['Claude analysis', 'Claude reads the graph and says what stands out. It needs your own key and says the price first.'],
    ],
  ],
  [
    'An item',
    [
      ['Watch', 'Looks it up again now and then, and tells you what changed.'],
      ['Merge', 'Makes one item of two that are the same thing. Undo takes it back.'],
      ['Pin', 'Keeps it where you put it.'],
      ['Hide item', 'Takes it out of sight. “Show hidden” under the graph brings it back.'],
      [
        'Copy to another case',
        'The item goes there as well, with its notes, sources and evidence. What is there already is not added twice.',
      ],
      ['Delete', 'Puts it into the bin for 30 days.'],
      ['Attach evidence', 'Photos and documents that belong to it. They stay on this device.'],
    ],
  ],
];
export function howto(sample) {
  const d = modal(
    'How the graph works',
    PARTS.map(([t, l]) => [
      h('h3', t),
      h(
        'dl',
        { class: 'howto' },
        l.map(([k, v]) => [h('dt', k), h('dd', v)]),
      ),
    ]),
    h(
      'div',
      { class: 'row', style: { marginTop: '12px' } },
      btn(
        'Open an example case',
        () => {
          d.close();
          sample();
        },
        'hot',
      ),
      btn('Close', () => d.close()),
    ),
  );
  return d;
}
