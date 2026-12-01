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
// js/three.js is three's WebGPU build: the renderer that uses WebGPU where a device has it and WebGL 2 where not,
// with the node materials and the shading language TSL as THREE.TSL. ADDONS are the few pieces of three's examples
// the game uses as well, added to THREE under their own names: bloom, the glow around what is brighter than white.
const ADDONS = { bloom: 'tsl/display/BloomNode.js' };
for (const [entry, name] of [['three.webgpu.js', 'three.js']]) {
  const contents = `export * from 'three/webgpu';\n` + Object.entries(ADDONS).map(([k, f]) => `export { ${k} } from 'three/addons/${f}';`).join('\n');
  esbuild.buildSync({
    stdin: { contents, resolveDir: root, sourcefile: entry }, bundle: true, format: 'iife', globalName: 'THREE', minify: true, legalComments: 'none',
    banner: { js: `/* three.js ${version} (${entry}), built as a plain script by tools/three-global.js. Do not edit.\n *\n${licence}\n */` },
    outfile: path.join(root, 'js', name),
  });
  console.log('wrote js/' + name + ' (three ' + version + ', ' + Math.round(fs.statSync(path.join(root, 'js', name)).size / 1024) + ' KB)');
}
