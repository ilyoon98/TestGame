'use strict';
// Accepts JSON lines from an authorized asset-transfer tool. PNG bytes are copied unchanged.
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const directory = path.resolve(__dirname, '../assets/pokemon');
if (process.stdin.isTTY) process.stdin.setRawMode(true);
const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity, terminal: false });
console.log('ASSET_IMPORT_READY');
input.on('line', line => {
  try {
    const files = JSON.parse(line);
    for (const file of files) {
      if (!Number.isInteger(file.id) || file.id < 1 || file.id > 1025) throw new Error('Invalid species ID.');
      const bytes = Buffer.from(file.content, 'base64');
      if (!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) throw new Error('Invalid PNG.');
      fs.writeFileSync(path.join(directory, `${file.id}.png`), bytes);
    }
    console.log(`IMPORTED ${files.length}`);
  } catch (error) { console.error(`IMPORT_FAILED ${error.message}`); }
});
