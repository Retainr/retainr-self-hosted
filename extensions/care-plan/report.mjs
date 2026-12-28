import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

function minutes(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw Error('Expected non-negative integer minutes');
  return value;
}

export function report(input) {
  if (input.format !== 'retainr-care-plan/1' || !Array.isArray(input.deliveries)) throw Error('Unknown input format');
  const included = minutes(input.includedMinutes);
  let used = 0;
  const work = input.deliveries.map(({title, recordedMinutes}) => {
    if (typeof title !== 'string' || !title.trim() || /[\r\n]/.test(title)) throw Error('Supply a single-line delivery title');
    used = minutes(used + minutes(recordedMinutes));
    return `- ${title.trim()} (${recordedMinutes} min)`;
  });
  return ['Delivered work', ...work, '', `Recorded: ${used} min`, `Included: ${included} min`,
    `Remaining: ${Math.max(0,included-used)} min`, `Above allowance: ${Math.max(0,used-included)} min`].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const {positionals} = parseArgs({allowPositionals:true});
  if (positionals.length !== 1) throw Error('Usage: node report.mjs INPUT.json');
  console.log(report(JSON.parse(readFileSync(positionals[0], 'utf8'))));
}
