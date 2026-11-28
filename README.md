# Ledge Rush

An original top-down 3D couch party racer for the browser, built with Three.js.

The track is a cardboard road on popsicle-stick stilts above a cutting mat, and most of it has no fences. The camera follows whoever is leading. Fall off the road, or stay off the screen for 2 seconds, and you're out. The last car still on screen scores a point, and the first to 5 points wins.

## Play

Open `index.html` in a modern browser (Chrome, Edge or Firefox). It loads Three.js r128 from cdnjs, so you need an internet connection. To serve it locally instead:

```sh
npx serve .
```

In the lobby, each player presses any of their keys to join (or A on a gamepad). On your own card, left and right pick a car, down switches steering style, and your drift key leaves. `C` adds a CPU car. `Enter` or `Space` starts; if you're alone, it puts you on WASD against a CPU car. `Esc` goes back to the lobby.

## Controls

| Layout | Drive | Drift | Use item |
|---|---|---|---|
| W A S D | W A S D | Left Shift | E |
| Arrow keys | Arrows | Right Shift | / |
| I J K L | I J K L | U | O |
| T F G H | T F G H | R | Y |
| Numpad | 8 4 5 6 | 0 | + |
| Gamepad | Left stick or D-pad, RT/A gas, LT brake | B or RB | X, Y or LB |

Every key can be changed in the lobby under **Controls**. Each player also picks a steering style on their card:

- **Classic**: up is gas, down is brake and reverse, left and right turn the car from its own point of view.
- **Point the way**: hold the direction on screen you want to go.

## Modes

- **Race**: 2 to 4 cars, eliminations, first to 5 points.
- **Practice**: no eliminations. Fall off or stay off screen and you are put back on the road. Works solo.

## Cars

| Car | Character |
|---|---|
| Rally | Balanced all-rounder |
| Dart | Light and quick to turn, easy to shove |
| Hauler | Slow off the line, heavy, shoves everyone |
| Slider | Slides easily and gets a big boost out of drifts |

Hold a slide for about half a second and straighten up to get a drift boost. The smoke turns yellow, then orange, as the boost charges.

## Power-ups

Drive through a purple gem to pick one up. You hold one at a time. Its icon floats over your car and sits next to your name at the top. When you pick one up, a label says what it does and which key uses it. A red **Incoming!** tag shows over a car that a paper plane is chasing.

| Item | What it does |
|---|---|
| Boost | A burst of speed |
| Shockwave | Pushes nearby cars and crates away |
| Ink blot | Dropped behind you; cars that hit it lose grip and spin |
| Paper plane | Flies down the road after the leader and knocks them sideways |
| Shield | For 5 seconds you shrug off items and shove harder |

## Camera

The camera follows the leader. When cars spread out it pans back toward the pack and rises, so being a bit too fast or too slow widens the view before it costs anyone the round. A car that leaves the screen gets a countdown badge at the screen edge and is out after 2 seconds off screen. Getting back in view cancels the countdown. Late in a round the widest view closes in, so somebody has to drop out.

## Tracks

**Track: classic** is the hand-made loop. **Track: random** generates a new loop for every match from a seed shown in the lobby; **New track** re-rolls it.

## Tuning

All tuning numbers live in three tables in the script in `index.html`:

- `SPECS`: one row per car (top speed, acceleration, grip, drift grip, mass, boost length, collider size).
- `FEEL`: shared settings (steering response, drift-boost timing, collision bounce, how long a hit loosens grip).
- `CAM`: camera height when the pack is tight and when it is spread out, how much of the screen the pack may fill, and the off-screen grace time in seconds.

## Look

The **Look** button switches between the PS1 filter (low resolution, dithering, reduced colours), the same with vertex wobble, and a clean full-resolution picture.

## Status

Prototype. One hand-made track plus generated ones, placeholder papercraft visuals, no sound yet.
