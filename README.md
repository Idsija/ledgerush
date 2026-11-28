  # Ledge Rush

An original top-down 3D couch party racer for the browser, built with Three.js.

The track is a hand-painted storybook cardboard road on popsicle-stick stilts above Paper Mario-inspired scalloped-grass hills, cozy folded-paper cottages, and a flowing sky-aqua stream, and most of it has no fences. In the classic mode the camera follows whoever is leading. Fall off the road, or stay off the screen for 2 seconds, and you're out. The last car still on screen scores a point, and the first to 5 points wins. In battle mode everyone gets their own view and you knock each other off the road instead.

It plays on one shared screen, and other devices on the same network can join the same game.

## Play

Open `index.html` in a modern browser (Chrome, Edge or Firefox). It loads Three.js r128 from cdnjs, so you need an internet connection. That is enough for play on one screen. For network play, run the game's own server (see [Network play](#network-play)):

```sh
npm install
npm start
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

Every key can be changed in the lobby under **Help & keys**. Each player also picks a steering style on their card:

- **Classic**: up is gas, down is brake and reverse, left and right turn the car from its own point of view.
- **Point the way**: hold the direction on screen you want to go.

## Modes

The **Mode** button in the lobby switches between three modes.

- **Classic**: 2 to 4 cars on one shared screen. Fall off the road or stay off screen for 2 seconds and you are out of the round. The last car left scores a point, and the first to 5 points wins.
- **Battle**: everyone gets their own view, so nobody is out for falling behind. On one device the screen splits per player; with three players the fourth quarter shows an overview. The **Win** button picks how a battle ends:
  - **3 crashes**: every fall costs a life, the third one puts you out, and the last car left wins.
  - **2, 3 or 5 minutes**: when the clock runs out the best score wins. You get 1 point for knocking a rival off the road and lose 1 each time you fall. A fall counts as a knock-off for the last car that hit you in the 3.5 seconds before it. Ties go to the car with fewer crashes.
- **Practice**: no eliminations. Fall off or stay off screen and you are put back on the road. Works solo.

A car that falls off the road lands on the cardboard terrace below as a flattened, flaming wreck — or splashes into the turquoise river with a floating ripple. In classic it stays there for the rest of the round. In battle and practice the car is put back on the road a moment later.

## Network play

The lobby has two buttons: **Host network game** and **Join network game**. One device hosts and runs the race; up to three other devices join it. Each device can seat more than one player, up to 4 cars in total, and the host can fill empty seats with CPU cars. Both classic and battle work over the network. In classic every device shows the same shared camera. In battle every device shows a view for each of its own players.

There are two ways the devices find each other. The game picks the first one that works, so the same `index.html` runs on both kinds of hosting.

1. **The game's own server** (`server.js`, Node 18 or newer). It serves the page, lists the games that are open on your network and passes messages between the devices. Deploy the repository to any host that runs Node and allows WebSockets, and start it with `npm start`. It listens on the port in `PORT`, 3000 by default. Devices that reach the site from the same network (the same public address) see each other's games after pressing **Join network game**, without typing anything. When exactly one game is open it is joined at once. The room code also works from anywhere.
2. **Static hosting** (a plain file host without the server). Hosting a game shows a 4-letter room code, and the other devices type it after pressing **Join network game**. The devices pair up through the free public PeerJS pairing server and then talk to each other directly. There is no list of games in this case, because a static site cannot know who is on your network.

Either way the devices try to open a direct connection to each other (WebRTC), which keeps the delay low on a local network. With the game's own server, the race falls back to passing through the server when a direct connection is not possible. On static hosting there is no fallback, so two devices behind strict firewalls may fail to connect.

Things to know:

- The host device runs the race. If the host leaves, the game ends for everyone. If another device leaves mid-race, a CPU driver takes over its cars.
- A device that joins while a race is running watches until the next match.
- In classic the host's screen decides who is off screen. A device with a very different screen shape can see a car slightly inside or outside its own edge when that happens.
- Network play does not work when the page is opened as a local file with no server, or inside a sandboxed preview that blocks WebSockets and WebRTC.

The settings are in `NETCFG` in the script in `index.html`:

- `server`: the WebSocket address of the game's own server. Empty means the same host the page came from, at `/ws`.
- `broker`: the pairing server used on static hosting. It speaks the PeerJS server protocol, so you can point it at your own PeerJS server.
- `ice`: the STUN servers used to open direct connections. The default is a public Google STUN server.
- `direct`: set to `false` to always send the race through the game's own server.

On your own machine, `npm start` and `http://localhost:3000` on the host device plus `http://<that machine's address>:3000` on the others is enough for a test on your home network.

## Cars

| Car | Character |
|---|---|
| Rally | Balanced all-rounder |
| Dart | Light and quick to turn, easy to shove |
| Hauler | Slow off the line, heavy, shoves everyone |
| Slider | Slides easily and gets a big boost out of drifts |

Hold a slide for about half a second and straighten up to get a drift boost. The smoke turns yellow, then orange, as the boost charges.

## Power-ups

Drive through a purple gem to pick one up. You hold one at a time. Its icon floats over your car and sits next to your name at the top. When you pick one up, a label says what it does and which key uses it. A red **Incoming!** tag shows over a car that a paper plane is chasing, and a purple **Swap!** tag warns both cars before a **Cut & paste** swap fires.

| Item | What it does |
|---|---|
| Boost | A burst of speed |
| Shockwave | Pushes nearby cars and crates away |
| Ink blot | Dropped behind you; cars that hit it lose grip and spin |
| Paper plane | Flies down the road after the leader and knocks them sideways |
| Shield | For 5 seconds you shrug off items and shove harder |
| Cardboard ramp | Dropped behind you; launches cars into the air and stays on the road |
| Crate spill | Dumps three pushable cardboard crates behind you |
| Pink eraser | Fires straight ahead, ricochets off walls and crates, and shoves rivals |
| Cut & paste | Warns a rival with a short countdown, then swaps positions with them |
| Folded spring | Hops over hazards and corners, or saves you right after sliding off a ledge |
| Tracing paper | Turns you translucent for 3.5 seconds so you pass straight through cars, crates and items |
| Mine | Dropped behind you; arms after 0.6 seconds and blasts nearby cars and crates |

## Records and achievements

The **Records** button in the lobby opens three tabs: achievements, track records and totals. A paper slip in the corner announces each achievement you unlock and each record you beat while you play.

Track records are kept in four books: **Classic track**, **Ridge track**, **Random tracks** and **All tracks**.

| Record | Notes |
|---|---|
| Fastest lap, slowest lap | Per track only. The slowest lap does not count practice. |
| Top speed | |
| Longest jump | Time in the air off a hump, ramp, spring or blast |
| Longest drift | One unbroken slide |
| Longest on the road | Time from the start (or a respawn) to a crash or the end of the round; not practice |
| Quickest wipeout | Time from the start (or a respawn) to falling off or being left off screen |
| Most crashes in a match, most knock-offs in a match | Finished classic and battle matches only |

Random tracks change every match, so they share one book. Lap records there are ranked by pace (time per metre of track), so a lap on a short track and one on a long track compare fairly, and the track number is shown with the lap.

There are 26 achievements, from finishing a lap and landing in the river to winning a classic match 5 to 0, winning a battle without crashing and using every power-up. The totals tab counts matches, wins, laps, crashes (on the terrace, in the river, off screen), knock-offs, power-ups, distance and time.

Only human players count; CPU cars set no records. Everything is saved in the browser (`localStorage`, key `lr2-stats`), so each device keeps the records of the players who sit at it. In a network game the host passes each stat on to the device the player is on. **Reset records** in the dialog erases them.

The saved data goes through `STATS_STORE` in `index.html` (a `load` and a `save` function), so a server can take over storage later. It also keeps the last 50 finished matches as plain summaries in `log`, ready to post to a server.

## Camera

In classic the camera follows the leader. When cars spread out it pans back toward the pack and rises, so being a bit too fast or too slow widens the view before it costs anyone the round. A car that leaves the screen gets a countdown badge at the screen edge and is out after 2 seconds off screen. Getting back in view cancels the countdown. Late in a round the widest view closes in, so somebody has to drop out. In battle each view follows its own car and looks a little ahead of it.

## Tracks

The **Track** button cycles through three choices.

- **Classic** is the hand-made figure-8. The road climbs onto a railed bridge where it crosses itself, dips through the far bend, throws you over a hump and then runs underneath the bridge, and sweeps high around the last loop home.
- **Ridge** is a hand-made track built around height. A long ridge high above the valley curls down through a hairpin, passes under its own bridge and comes back low, right beside the ridge. The ridge's inner edge has no fence: steer off it and you drop onto the low road and skip the curl. Miss the low road and you fall like anywhere else.
- **Random** generates a new figure-8 for every match from a seed shown in the lobby; **New track** re-rolls it. Every random track gets rolling hills. Where it crosses itself there is usually a bridge and sometimes a flat crossroads, and about half of them get a hump. When two stretches happen to run side by side at different heights, that is a drop like the one on Ridge.

How height works:

- Hills pull on the car: you lose speed climbing and gain it going down (`FEEL.hill`).
- A hump or any sharp crest throws a fast car into the air. In the air you steer only a little.
- A car that leaves the road falls, and lands on any road below it on the way down (a lower stretch beside a ridge, or the road under a bridge). Only a car that reaches the ground or the river is out.
- Bridges have fences, so you cannot simply turn off them, but a blast or a ramp can still throw you over.
- Laps and the leader follow the road you land on. A drop that skips ahead counts as a short cut. A drop that would skip more than 35% of a lap (`SKIP`) counts as dropping back a lap instead, and that lap sets no lap record, so falling off a bridge onto the road below never pays.

Track recipes are lists of control points `[x, z, half-width, rail, height, hump]` (see `CLASSIC` and `RIDGE` in `index.html`). Where the loop crosses itself, `shapeHeights` evens nearly level arms into a flat crossroads, or lifts the higher arm and sinks the lower one until the bridge clears the road below by `CLEAR` (8). `analyzeLoop` rejects stretches that are too close without enough height between them, roads steeper than 0.4, and bends that are too tight.

## Tuning

All tuning numbers live in three tables in the script in `index.html`:

- `SPECS`: one row per car (top speed, acceleration, grip, drift grip, mass, boost length, collider size).
- `FEEL`: shared settings (steering response, drift-boost timing, collision bounce, how long a hit loosens grip, how hard hills pull).
- `CAM`: camera height when the pack is tight and when it is spread out, how much of the screen the pack may fill, and the off-screen grace time in seconds.

## Look

The **Look** button switches between the PS1 filter (low resolution, dithering, reduced colours) and a clean full-resolution picture.

## Status

Prototype. Two hand-made tracks plus generated ones, placeholder papercraft visuals, no sound yet. Network play has been tested with two browsers on one machine, not yet on separate devices or against the public pairing server.
