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
  const local = (html.match(/<script src="js\//g) || []).length + 1; // and the style sheet
  if (count !== local) throw new Error(`inlined ${count} files but index.html links ${local}`);
  return out;
}

if (require.main === module) {
  const target = path.resolve(process.argv[2] || path.join(root, 'dist', 'ledge-rush.html'));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bundle());
  console.log('wrote ' + path.relative(process.cwd(), target) + ' (' + Math.round(fs.statSync(target).size / 1024) + ' KB)');
}
module.exports = { bundle };
