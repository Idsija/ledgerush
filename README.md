# Ledge Rush

An original top-down 3D couch party racer for the browser, built with Three.js.

The road runs on stilts above a valley and mostly has no fences. The camera follows whoever is leading. Fall off the road or off the screen and you're out. The last car still on screen scores a point, and the first to 5 points wins.

## Play

Open `index.html` in a modern browser (Chrome, Edge or Firefox). It loads Three.js r128 from cdnjs, so you need an internet connection. To serve it locally instead:

```sh
npx serve .
```

## Controls

| Player | Drive | Drift |
|---|---|---|
| 1 (Red) | W A S D | Left Shift |
| 2 (Blue) | Arrow keys | Right Shift or / |
| 3 (Yellow) | I J K L | U or Space |
| 4 (Green) | Numpad 8 4 5 6 | Numpad 0 |
| Gamepad | Left stick or D-pad, RT/A gas, LT brake | B or RB |

In the lobby, each player presses any of their keys to join. `C` adds a CPU car. `Enter` or `Space` starts the race; if you're alone, it puts you on WASD against a CPU car. `Esc` goes back to the lobby. The lobby also has a button that switches between classic steering and point-the-way steering.

## Status

This is a first playable prototype: one track, placeholder low-poly visuals and no sound.
