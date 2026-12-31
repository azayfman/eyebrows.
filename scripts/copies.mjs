// What another job last wrote: the repository always holds a copy.
import fs from 'node:fs/promises';
import path from 'node:path';

export const copyOf = async (id, out) => JSON.parse(await fs.readFile(path.join(out, id + '.json'), 'utf8')).data;
export const borders = out => copyOf('countries', out);
