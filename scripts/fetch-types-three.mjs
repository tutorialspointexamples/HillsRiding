import https from 'https';
import fs from 'fs';
import { execSync } from 'child_process';
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';
import { join } from 'path';

const url = 'https://registry.npmjs.org/@types/three/-/three-0.170.0.tgz';
const tgz = join(process.env.TEMP || '/tmp', 'types-three2.tgz');
const ex = join(process.env.TEMP || '/tmp', 'types-three2-ex');
await new Promise((res, rej) =>
  https.get(url, (r) => pipeline(r, createWriteStream(tgz)).then(res).catch(rej)),
);
fs.rmSync(ex, { recursive: true, force: true });
fs.mkdirSync(ex, { recursive: true });
execSync(`tar -xzf "${tgz}" -C "${ex}"`, { stdio: 'inherit' });
console.log('extracted', fs.readdirSync(ex));
const pkg = join(ex, 'package');
const dest = join(process.cwd(), 'node_modules', '@types', 'three');
fs.mkdirSync(join(process.cwd(), 'node_modules', '@types'), { recursive: true });
fs.rmSync(dest, { recursive: true, force: true });
fs.renameSync(pkg, dest);
console.log('installed @types/three');
