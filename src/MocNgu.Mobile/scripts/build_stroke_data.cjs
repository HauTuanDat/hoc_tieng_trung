// Run with Node and the tar module on NODE_PATH. Input is the unmodified
// archive from "npm pack hanzi-writer-data@2.0.1 --ignore-scripts".
const fs = require('node:fs');
const path = require('node:path');
const tar = require('tar');
const out = path.join(__dirname, '../src/data');
const traces = {};
let license;
const coord = n => Math.round(8 + n * 224 / 1024).toString(16).padStart(2, '0');
async function build() {
  await tar.t({
    file: process.argv[2],
    onentry(entry) {
      const match = entry.path.match(/^package\/(.)\.json$/u);
      if (!match && entry.path !== 'package/ARPHICPL.TXT') return;
      const parts = [];
      entry.on('data', part => parts.push(part));
      entry.on('end', () => {
        const raw = Buffer.concat(parts);
        if (!match) { license = raw; return; }
        const { medians } = JSON.parse(raw.toString('utf8'));
        traces[match[1]] = medians.map(stroke =>
          stroke.map(([x,y]) => coord(x) + coord(900 - y)).join('')
        ).join('.');
      });
    },
  });
  const chars = Object.keys(traces).sort();
  if (!license || chars.length !== 9574) throw Error('Incomplete Hanzi Writer data archive');
  const notice = 'Mộc Ngữ, 2026-12-22. Hanzi Writer Data 2.0.1 / Make Me a Hanzi. ' +
    'Medians only, transformed to a 240-unit canvas and encoded as hexadecimal XY pairs. ' +
    'Copyright (C) 1999 Arphic Technology Co., Ltd. Redistributable under ARPHICPL.TXT without warranty.';
  const rows = chars.map(c => JSON.stringify(c) + ':' + JSON.stringify(traces[c]));
  fs.writeFileSync(path.join(out, 'writingTraces.json'), '{\n"_notice":' + JSON.stringify(notice) + ',\n' + rows.join(',\n') + '\n}\n');
  fs.writeFileSync(path.join(out, 'ARPHICPL.TXT'), license);
  fs.writeFileSync(path.join(out, 'writingLicense.json'), JSON.stringify({
    notice, license: license.toString('utf8'),
  }) + '\n');
  console.log(chars.length, 'characters');
}
build();
