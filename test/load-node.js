// Loads game files that touch no page or WebGL state (js/core.js, js/track.js) into a Node sandbox,
// with three.js r128 from npm standing in for the copy the page loads from cdnjs.
// Returns a function that evaluates an expression inside the sandbox, so tests see the game's own top-level names.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadGame(files = ['core.js', 'track.js']) {
  const ctx = vm.createContext({ THREE: require('three'), console, Math });
  for (const f of files) {
    const file = path.join(__dirname, '..', 'js', f);
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  }
  return expr => vm.runInContext(expr, ctx);
}
module.exports = { loadGame };
