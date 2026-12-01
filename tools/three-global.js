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
// js/three.js is three's WebGL build. js/three-gpu.js is its WebGPU build (the renderer that uses WebGPU where a
// device has it and WebGL 2 where not, with the node materials and the shading language TSL as THREE.TSL), loaded
// instead when the game is opened with ?gpu=1 (index.html).
for (const [entry, name] of [['three.module.js', 'three.js'], ['three.webgpu.js', 'three-gpu.js']]) {
  esbuild.buildSync({
    entryPoints: [path.join(dir, 'build', entry)], bundle: true, format: 'iife', globalName: 'THREE', minify: true, legalComments: 'none',
    banner: { js: `/* three.js ${version} (${entry}), built as a plain script by tools/three-global.js. Do not edit.\n *\n${licence}\n */` },
    outfile: path.join(root, 'js', name),
  });
  console.log('wrote js/' + name + ' (three ' + version + ', ' + Math.round(fs.statSync(path.join(root, 'js', name)).size / 1024) + ' KB)');
}
