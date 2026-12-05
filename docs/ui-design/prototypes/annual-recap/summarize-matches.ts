import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { annualTotals } from '../../../../src/server/annual-recap/totals.js';
const release = process.argv[2] && (await readFile(process.argv[2], 'utf8')).trim();
const totals = await annualTotals(release ? JSON.parse(release) : null);
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity }))
  totals.add(JSON.parse(line));
console.log(JSON.stringify(totals.summary(), null, 2));
