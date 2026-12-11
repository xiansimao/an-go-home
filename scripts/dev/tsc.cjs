const { existsSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');

const local = join(__dirname, '../../node_modules/typescript/lib/tsc.js');
const installed = process.env.ProgramData && join(process.env.ProgramData,
  'cocos/editors/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript/lib/tsc.js');
const compiler = process.env.COCOS_TSC || [local, installed].find(file => file && existsSync(file));
if (!compiler || !existsSync(compiler)) {
  console.error('Run npm install or set COCOS_TSC to the path of the Creator tsc.js.');
  process.exit(1);
}
const result = spawnSync(process.execPath, [compiler, ...process.argv.slice(2)], { stdio: 'inherit' });
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
