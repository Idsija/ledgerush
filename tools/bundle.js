// Writes a single-file copy of the game: index.html with style.css and every js/*.js file it loads
// pasted inline, in the same order. Use it for a host that takes one file, such as a claude.ai Artifact.
// The game itself does not need this step: index.html runs as it is from any static host or server.js.
//
//   npm run bundle                 writes dist/ledge-rush.html
//   node tools/bundle.js out.html  writes out.html
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
function bundle() {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const read = f => fs.readFileSync(path.join(root, f), 'utf8');
  let count = 0;
  const out = html
    .replace(/<link rel="stylesheet" href="(style\.css)">/, (_, f) => { count++; return '<style>\n' + read(f).replace(/<\/style/gi, '<\\/style') + '</style>'; })
    .replace(/<script src="(js\/[a-z0-9-]+\.js)"><\/script>/g, (_, f) => { count++; return '<script>\n' + read(f).replace(/<\/script/gi, '<\\/script') + '</script>'; });
  // three.js: both builds are held as text, and the one the address asks for is run (index.html picks between two files)
  const pick = /<script>window\.LR_GPU=([^;]+);document\.write\([^\n]+<\/script>/;
  if (!pick.test(out)) throw new Error('index.html no longer picks its three.js build the way tools/bundle.js expects');
  const hold = (id, f) => { count++; return '<script type="text/plain" id="' + id + '">\n' + read(f).replace(/<\/script/gi, '<\\/script') + '</script>\n'; };
  const out2 = out.replace(pick, (_, test) => hold('three-webgl', 'js/three.js') + hold('three-gpu', 'js/three-gpu.js') +
    '<script>window.LR_GPU=' + test + ';{const s=document.createElement("script");s.textContent=document.getElementById(LR_GPU?"three-gpu":"three-webgl").textContent;document.head.appendChild(s)}</script>');
  const local = (html.match(/<script src="js\//g) || []).length + 2; // the style sheet and the second three.js build (the loader line itself counts as one script)
  if (count !== local) throw new Error(`inlined ${count} files but index.html links ${local}`);
  return out2;
}

if (require.main === module) {
  const target = path.resolve(process.argv[2] || path.join(root, 'dist', 'ledge-rush.html'));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bundle());
  console.log('wrote ' + path.relative(process.cwd(), target) + ' (' + Math.round(fs.statSync(target).size / 1024) + ' KB)');
}
module.exports = { bundle };
