// Writes js/three.js: three.js from npm as one plain script that sets the global THREE, which is how the game's
// own scripts use it (no modules, no build step to run the game). three.js ships only as modules since r160, so
// this file is built once per version and committed. Run it after changing the three version in package.json:
//
//   npm run three
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'node_modules', 'three');
const version = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version;
const licence = fs.readFileSync(path.join(dir, 'LICENSE'), 'utf8').trim().split('\n').map(l => ' * ' + l).join('\n');
esbuild.buildSync({
  entryPoints: [path.join(dir, 'build', 'three.module.js')], bundle: true, format: 'iife', globalName: 'THREE', minify: true, legalComments: 'none',
  banner: { js: `/* three.js ${version}, built as a plain script by tools/three-global.js. Do not edit.\n *\n${licence}\n */` },
  outfile: path.join(root, 'js', 'three.js'),
});
console.log('wrote js/three.js (three ' + version + ', ' + Math.round(fs.statSync(path.join(root, 'js', 'three.js')).size / 1024) + ' KB)');
