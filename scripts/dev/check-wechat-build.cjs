const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(process.argv[2] || 'build/wechatgame');
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const game = read('game.json');
const settings = read('src/settings.json');
const bundleName = 'levels-extra';
const rootDir = 'subpackages/' + bundleName;

assert.equal(game.deviceOrientation, 'portrait');
assert.deepEqual(game.subpackages, [{ name: bundleName, root: rootDir + '/' }]);
assert.deepEqual(settings.assets.subpackages, [bundleName]);
assert.equal(settings.assets.preloadBundles.some(bundle => bundle.bundle === bundleName), false);
assert.equal(settings.launch.launchScene, 'db://assets/scenes/window-order.scene');
assert.ok(!fs.existsSync(path.join(root, 'assets', bundleName)), 'Duplicate level bundle in the main package');

function measure(directory) {
  let bytes = 0;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const child = path.join(directory, entry.name);
    if (entry.isDirectory()) bytes += measure(child);
    else if (entry.isFile()) bytes += fs.statSync(child).size;
  }
  return bytes;
}

const total = measure(root);
const subpackage = measure(path.join(root, rootDir));
const main = total - subpackage;
const mainLimit = 4_000_000;
const mainWarning = 3_000_000;
const totalWarning = 15_000_000;
assert.ok(main <= mainLimit, 'Main package exceeds the 4 MB limit: ' + main + ' bytes');
if (main > mainWarning) console.warn('Main package is above the 3 MB warning threshold: ' + main + ' bytes');
if (total > totalWarning) console.warn('Total package is above the 15 MB warning threshold: ' + total + ' bytes');
console.log(JSON.stringify({ platform: settings.engine.platform, main_bytes: main,
  level_subpackage_bytes: subpackage, total_bytes: total }));
