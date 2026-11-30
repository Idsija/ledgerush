  # Ledge Rush

An original top-down 3D couch party racer for the browser, built with Three.js.

The track is a hand-painted storybook cardboard road on popsicle-stick stilts above Paper Mario-inspired scalloped-grass hills, cozy folded-paper cottages, and a flowing sky-aqua stream, and most of it has no fences. In the classic mode one camera frames the whole pack. Fall off the road, or drop too far behind the leader, and you're out. Points are a tug of war: everyone starts on 4 of 8, the last car left takes a point, the first one out loses one, and the first to 8 wins. In battle mode everyone gets their own view and you knock each other off the road instead.

It plays on one shared screen, and other devices on the same network can join the same game.

## Play

Open `index.html` in a modern browser (Chrome, Edge or Firefox). It loads `style.css` and the scripts in `js/` next to it, so keep the folder together. It also loads Three.js r128 from cdnjs, so you need an internet connection. That is enough for play on one screen. For network play, run the game's own server (see [Network play](#network-play)):

```sh
npm install
npm start
```

In the lobby, each player presses any of their keys to join (or A on a gamepad). On your own card, left and right pick a car, down switches steering style, up turns **Assist** on or off (X on a gamepad), and your drift key leaves. `C` adds a CPU car. `Enter` or `Space` starts; if you're alone, it puts you on WASD against a CPU car. `Esc` goes back to the lobby.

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

### Phones and tablets

On a touch screen the lobby shows **Tap to join** on the first empty card. That seats one touch player per device, goes fullscreen and asks for landscape where the browser allows it (iPhone Safari has no fullscreen for pages; adding the game to the home screen gets close). Touch players start with point-the-way steering: put your left thumb down anywhere on the left half of the screen and push toward where you want to go. **Drift** and **Item** sit on the right, plus a small **Brake** (stop and reverse). With classic steering the stick only steers and **Gas** and **Brake** appear. **☰** at the top left, tapped twice, goes back to the lobby; at the end of a match **Rematch** and **Lobby** buttons appear. A phone can join a network game the same way as any other device: Network play, Join, then Tap to join. Pinch zoom, double-tap zoom and pull-to-refresh are switched off on the game, and sound starts with the first tap. On Android a hard hit buzzes the phone.

### Assist

Each person's card has an **Assist** button for new players, younger kids and anyone who wants an easier time; it is remembered per keyboard layout, gamepad or touch seat. With Assist on:

- near an open edge (no fence) the car is eased back toward the middle of the road: sliding outward is damped and a gentle push brings it in;
- if it slides off anyway, it bounces back onto the road once every 5 seconds;
- in classic and grand prix it may fall a fifth further behind the leader before it is out: 15 car lengths instead of 12.5.

Assist leaves fences, bridges, drop shortcuts onto a road below and time trial alone, and it does nothing to CPU cars. The numbers are in `ASSIST` in `js/items.js`. In the persona sessions (below) it cut the falls of the five beginner drivers from 18 to 6 over the same play time, and their rounds lasted about twice as long.

## Modes

The **Mode** button in the lobby switches between five modes.

- **Classic**: 2 to 4 cars on one shared screen. Fall off the road or drop 12.5 car lengths behind the leader and you are out of the round. Points are a tug of war on a bar of 8: everyone starts on 4, the last car left takes a point and the first car out loses one; the others keep what they have (with two cars +1 and −1). Cars that go out in the same moment share the better place, so when the last two go out together neither gains. Nobody drops below 0, and the first to 8 wins the match. A leader who goes out first drops back, so a match stays open. After 5 minutes of racing the end game starts: nobody loses points any more, so the match comes to an end. The round-end line shows what everyone gained or lost. This follows Mashed's own battle mode as it shows in footage of the game. The table is `TUG` and the target `WIN` in `js/core.js`.
- **Battle**: everyone gets their own view, so nobody is out for falling behind. On one device the screen splits per player; with three players the fourth quarter shows an overview. The **Win** button picks how a battle ends:
  - **3 crashes**: every fall costs a life, the third one puts you out, and the last car left wins.
  - In every battle, a car that falls far from the fight comes back on the road about 55 m behind the nearest rival. A car that hardly moves for 4 seconds is called out as camping: CPU cars go for it and a shell drops on it every 2 seconds, and if it is still parked 8 seconds later it blows up, which counts as a crash.
  - **2, 3 or 5 minutes**: when the clock runs out the best score wins. You get 1 point for knocking a rival off the road and lose 1 each time you fall. A fall counts as a knock-off for the last car that hit you in the 3.5 seconds before it. Ties go to the car with fewer crashes.
- **Grand Prix**: a cup of tracks for 2 to 4 cars, people and CPU cars, on one device or over the network. The **Cup** button (in place of the Track button) picks the cup: **Meadow cup** (Classic, Corkscrew, Pretzel), **Cliff cup** (Ridge, Leap, Switchback) or **Random cup** (four random tracks). Each track is 3 classic knockout rounds. Every round, a car scores 1 point for each car it outlasts, so with four cars the last one on the road gets 3, then 2, 1 and 0; cars that go out in the same moment share the place. A points table shows after each track and a podium at the end. Ties on points go to the car with more round wins.
- **Time trial**: one driver alone on the track, against the clock, with no power-ups, crates or CPU cars. A lap timer runs at the top, the lap is split in thirds and each split shows how far ahead (green) or behind (red) your best lap you are, and a see-through ghost car replays your best lap in that car on that track. Fall off and you are back on the line with a fresh lap; your item key restarts the lap on purpose. Only the first person in the lobby drives, and time trial is not offered during network play.
- **Practice**: no eliminations. Fall off or drop too far behind and you are put back on the road. Works solo.

Ghosts are saved in the browser (`localStorage`, key `lr2-ghosts`), one per track and car type. On a random track the ghost is kept under its track number for the 8 most recently driven random tracks, and starting the trial again keeps the same random track (the lobby's **New track** button rolls a new one). A trial lap is a normal lap for the records: it goes into the fastest-lap record of its track, and on random tracks into the pace-ranked random book.

A car that falls off the road lands on the cardboard terrace below as a flattened, flaming wreck — or splashes into the turquoise river with a floating ripple. In classic it stays there for the rest of the round. In battle and practice the car is put back on the road a moment later. A battle car that falls again within a few seconds of being put back, at about the same place, starts further back each time (up to about 150 m), so it gets a run-up instead of dropping into the same gap over and over.

## House rules

Three more lobby buttons change the rules for everyone in the game. They are kept between visits, the host's choice goes to guests, and a time trial ignores them so its records stay comparable.

- **Handling**: **Grip** is the standard game. **Loose** is a rally feel: a sideways slide dies at 45% of the usual rate on any surface, so cars drift through every bend and a shove carries further, but a car pointing nearly the way it is going gets most of its grip back, so it still tracks straight. CPU drivers plan their bends for it the way they do for a wet road.
- **Jumps**: **Normal**, or **Floaty**: gravity on a car in the air off a hump or a ledge is 70% of normal, so jumps hang longer and carry further. A car that has gone over the edge still falls at full speed. CPU drivers work out their leaps with the gravity in force.

- **Extras**: **Off** plays classic and grand prix by the rules of the Mashed games. **On** brings back what Ledge Rush adds to them. So far that is the late-round squeeze: from 18 seconds into a round the distance a car may fall behind the leader shrinks, from 12.5 car lengths to 5 over 24 seconds, and the view closes in with it, so two even cars cannot lap for ever. The button shows in classic and grand prix.

The numbers are in `HANDLINGS`, `JUMPSETS` and `EXTRASETS` in `js/core.js`; the squeeze is `CAM.close`.

## Network play

The lobby has two buttons: **Host network game** and **Join network game**. One device hosts and runs the race; up to three other devices join it. Each device can seat more than one player, up to 4 cars in total, and the host can fill empty seats with CPU cars. Both classic and battle work over the network. In classic every device shows the same shared camera. In battle every device shows a view for each of its own players.

**Host network game** opens a short form: a name for the game (remembered for next time) and who can join it:

- **Open**: the game is listed for everyone who plays on the same site, and anyone can join.
- **Password**: the game is listed for everyone with a 🔒, and joining needs the password the host typed. Tell it to your friends.
- **Local**: only devices on the host's own network (the same wifi, or more exactly the same public address) see the game and can join it.

**Join network game** then shows the list of games this device may join, with their name, type, mode and number of players. Pick one (and type its password if it has one). When the list holds exactly one game, and it is on your own network and has no password, it is joined at once. Nobody types a code.

There are two ways the devices find each other. The game picks the first one that works, so the same files run on both kinds of hosting.

1. **The game's own server** (`server.js`, Node 18 or newer). It serves the page, keeps the list of games (open, password and local, see above), checks passwords and passes messages between the devices. Deploy the repository to any host that runs Node and allows WebSockets, and start it with `npm start`. It listens on the port in `PORT`, 3000 by default. Passwords are kept only as a salted hash in memory, and a wrong password gets its answer after a short wait so guessing is slow. When the server itself runs on your home network (`npm start` on your own computer), every device counts as the same network, so Local and Open games look the same there.
2. **Static hosting** (a plain file host without the server). There is nothing to keep a list of games, so this is the one case with a code: hosting shows a 4-letter game code, and the other devices type it after pressing **Join network game**. The devices pair up through the free public PeerJS pairing server and then talk to each other directly. A Password game still asks for its password (the host's own browser checks it). Open and Local work the same here: anyone with the code can join.

Either way the devices try to open a direct connection to each other (WebRTC), which keeps the delay low on a local network. With the game's own server, the race falls back to passing through the server when a direct connection is not possible. On static hosting there is no fallback, so two devices behind strict firewalls may fail to connect.

Things to know:

- The host device runs the race. If the host leaves, closes the page or loses its connection for good, the game ends for everyone and each device says so in its lobby.
- A dropped connection does not end the match. A device that stops hearing from the host for 5 seconds (or whose connection closes) keeps trying to get back into the same game for 30 seconds, and shows **Reconnecting…** meanwhile. On the host a CPU driver takes over its cars, and hands them back when the device returns. In the lobby it gets its seats back. A host that loses the game server takes its room back within 20 seconds (the server holds it that long, `HOST_GRACE_MS`), and devices with a direct connection keep playing in the meantime. On static hosting a host that loses the pairing service registers its game code again; devices that are already connected do not need it.
- Every device must run the same version of the game. The version is a short hash of the game's code, shown in the network box. A device with a different version is turned away with a message to reload the page on every device. (A page opened as a local file cannot read its own scripts and skips the check.)
- A device that joins while a race is running watches until the next match.
- Other cars are drawn about two host messages in the past, sliding between messages, so they move evenly even when messages arrive unevenly. Your own car does not wait for the host: it drives on your input at once with the same handling code, and each message from the host corrects it (replaying the input the host had not used yet), eased over a few frames. Bumps and items still come from the host, so a hit from another car shows up one round trip late. The ping to the host shows in the network box.
- Network play does not work when the page is opened as a local file with no server, or inside a sandboxed preview that blocks WebSockets and WebRTC.

The settings are in `NETCFG` in `js/net.js`:

- `server`: the WebSocket address of the game's own server. Empty means the same host the page came from, at `/ws`.
- `broker`: the pairing server used on static hosting. It speaks the PeerJS server protocol, so you can point it at your own PeerJS server.
- `ice`: the STUN servers used to open direct connections. The default is a public Google STUN server.
- `direct`: set to `false` to always send the race through the game's own server.
- `lost`, `drop`, `retry`: how long (ms) a guest waits before it reconnects, how long the host waits before a CPU takes over a silent device's cars, and how long a guest keeps trying to get back in.

On your own machine, `npm start` and `http://localhost:3000` on the host device plus `http://<that machine's address>:3000` on the others is enough for a test on your home network.

## Cars

| Car | Character |
|---|---|
| Rally | Balanced all-rounder |
| Dart | Light, quickest off the line and through the turns, lowest top speed, easy to shove |
| Hauler | Heavy and slow off the line, highest top speed, shoves everyone |
| Slider | Slides easily, high top speed, and the biggest boost out of drifts |

The cars are tuned so each wins about a quarter of Classic rounds between CPU drivers across all the tracks, but not on every track: Dart does best on the twisty tracks with drop-offs (Ridge, Switchback), Hauler on long sweeps (Corkscrew), Slider where it can drift (Classic, random tracks). See **Tuning** for how this is measured.

Hold a slide for about half a second and straighten up to get a drift boost. The smoke turns yellow, then orange, as the boost charges.

The cars drive with some weight to them. Braking shifts the weight onto the nose so the car turns in sharper and the tail goes light, and a tyre only grips so hard, so a big sideways slide from a shove or a landing scrubs off at a steady rate. The body rides on springs: it leans out of corners, squats on the throttle, dives on the brakes and bounces on landing, while the wheels stay on the road, droop in the air, spin up on a launch and point along the slide when the tail steps out. The suspension is looks only and every device works it out from the same car state.

### Car blueprints

Each car is described in `js/blueprints.js` and built in the game by `js/carbuild.js`, with no build step and no Blender. A blueprint has:

- **chassis**: the painted body shell, lofted along the car from its side profile (bonnet, waist, boot), its plan width and its sill. A round wheel arch is cut over every wheel, and the sides can flare out around the wheels.
- **cabin**: the greenhouse, as stations from the rear window to the windscreen. Its sides and screens are glass and its roof and pillars are paint.
- **wheels** and **rim**: where the wheels sit and their size, and the rim style (spokes, Y-spokes, mesh, dish or beadlock). Every wheel has a tyre with tread blocks, a rim, a hub and a brake disc with a caliper.
- **ride**: the suspension: how fast and how far the body bounces, rolls and pitches.
- **parts**: everything else: bumpers, grilles, lamps, wings, mirrors, roll cages, a driver, fenders, vents, stripes and a racing roundel.

Every part names a material (`paint`, `glass`, `trim`, `chrome`, `lamp`, `tail`, ...) and each theme picks the real material, glossy plastic in the toy themes and paper elsewhere, with `paint` in the player's colour. The comment at the top of `js/blueprints.js` lists every field. The wheels and the body are looks only: the collider is the car's row in `SPECS`.

## Weapons and gadgets

Power-ups float over the road as round badges, each showing its own icon in its own colour (the same icon and colour as in the Help legend, over your car and next to your name), with a glow and a ring of that colour on the road. So you can see what a pickup holds before you take it and steer for the one you want; where two sit side by side they always hold two different power-ups. What a pickup holds is settled when it appears: in battle by the battle odds, in a race by the leader's and the chasers' odds together (`rollPickup` and `ROLL` in `js/items.js`). Drive near one to pick it up: a car with empty hands takes one within 3.5 m, and one within 7 m drifts toward it, so you need not drive right over it. A pickup comes back 5 seconds after it is taken, holding a new power-up (`GEM` in `js/items.js`). You hold one at a time. Its icon floats over your car and sits next to your name at the top. When you pick one up, a label says what it does and which key uses it, and if you are still holding it 10 seconds later the label comes back. A red **Incoming!** tag shows over a car that a Seeker missile is chasing, and a red ring on the road marks where a mortar shell is about to land.

![The power-up badges](docs/items/badges.png)

Every item has a use and a counter, because in Ledge Rush you lose by being knocked off the road or off the screen. Weapons are meant to decide most rounds: a blast, a round or a Scattergun shot that hits a car within 4.5 m of an open drop also pushes it out toward the edge, and `WPN` in `js/items.js` scales every hit. In simulated classic rounds (`node tools/kocheck.js`, see **Tuning**) about three knock-outs in four between CPU drivers, and two in three with people in the field, come within 2.5 seconds of a weapon hit or while dazzled by a Flash; before this tuning it was about one in seven.

| Item | What it does | How to beat it |
|---|---|---|
| Grapple | Hooks the nearest car ahead on the road (up to about 75 m along it) and reels you in toward it for about a second, dragging it back a little. A catch-up tool for the back of the pack, or a way to close in for a shove. It never hooks across a gap to another part of the track | Shield, or get off the road it is following |
| Rattler | A machine gun: a stream of about 50 rounds straight ahead. Its laser sight turns red when it locks on, and the stream bends toward a locked car. Each hit knocks a car sideways and twists it. The rounds also set off mines and shoot down missiles | Get out of the beam, or shield |
| Seeker | A homing missile: its laser sight turns red on a lock, and then it hunts that car; without a lock it follows the road to the leader (in battle, the nearest rival). It blows up on the first car it touches | It turns only so fast: swerve late and it flies past and burns out. A car in its path takes the hit instead. Rounds shoot it down |
| Mortar | Lobs three shells, one after another, at the car ahead (or down the road if nobody is there). Each aims where its target will be, lands 0.7 seconds later with a big blast, and the three walk on ahead of the target. A ring never lands where the car that fired it will be | The red ring shows where: drive out of it |
| Scattergun | Three shells, one per press. Each is a shotgun blast out of each side of your car at once (about 18 m), and each side's blast swings toward a rival on that side, ahead or behind, so it can hit two cars. They are thrown out toward the edge, light cars into the air; the same car hit again within 2.5 seconds is thrown 1.4 times, then twice as hard. It also sets off mines and downs missiles | Don't sit beside someone, or shield |
| Mines | Three dropped behind you, one after another, left, middle and right of your line; each arms after a second (its red light comes on) and blows up under the next car, throwing everything near it. Blasts set off other mines close by | Drive round it, hop it, or shoot it |
| Oil slick | A trail of oil behind you; a car that drives through it loses its grip and spins |
| Flamethrower | Fire out of the back for a couple of seconds, and a little push forward. Cars in the fire slow, twist and get scorched | Don't tailgate, or shield |
| Barrel bomb | Rolls two explosive barrels back down the road; steer while they go to swing them to that side. Each blows up on a car it hits, or after 3 seconds (off the edge, where it lands) | Steer round them |
| Flash | Dazzles everyone else for a few seconds: their cars flare and their steering wanders, and CPU drivers lift off too. On one shared screen nobody's view whites out; in split screen a dazzled player's own view does, softly | Slow down and hold your line |
| Shield | For 5 seconds every weapon bounces off and you are hard to shove | Wait it out |

**Airstrike.** In classic, grand prix and a battle to 3 crashes, a car that is out gets a crosshair a second later while two or more cars still race. Its steering moves the crosshair and its item key drops a bomb from above, which lands 1.2 seconds later; then it reloads for 6.5 seconds. It is for harassing the leader, not for deciding every round. Hold the crosshair on a car for 0.75 seconds and it locks on: the ring turns red and rides along with that car, and a bomb dropped on a lock drifts toward where the car will be when it lands, so a hard brake or a late swerve can still beat it. Knocked-out CPU drivers lock on before they drop. The numbers are in `STRIKE` in `js/arsenal.js`.

Weapons work on hills, bridges and drops: rounds climb with the road and fly straight on over a crest or a gap, blasts only reach cars on about the same level (a car on a bridge is safe from a blast on the road underneath), and the Seeker and Mortar aim at the height of their target.

The item set used to be paper-themed (ink blot, paper plane, cardboard ramp, crate spill, pink eraser, cut & paste, tracing paper), and later had Nitro and Shock pulse, which Grapple and Scattergun replaced: Nitro did little in a fight and often sent new players over the next edge, and the Scattergun is a sharper, aimed version of the pulse. Saved progress carries over: an old ink blot, paper plane, eraser, Nitro or Shock pulse use counts as Oil slick, Seeker, Rattler, Grapple or Scattergun for **Full toolbox**.

## Records and achievements

The **Records** button in the lobby opens three tabs: achievements, track records and totals. A paper slip in the corner announces each achievement you unlock and each record you beat. During a classic or grand prix round the slips wait and come out when the round ends, two at a time, so they never cover the road (or, on a phone, the buttons, where they sit at the top left instead); in battle, practice and time trial they show one at a time. When the same record is beaten twice before its slip shows, only the newest slip shows.

Track records are kept in four books: **Classic track**, **Ridge track**, **Random tracks** and **All tracks**.

| Record | Notes |
|---|---|
| Fastest lap, slowest lap | Per track only. Time trial laps count for the fastest lap. The slowest lap does not count practice or time trial. |
| Top speed | |
| Longest jump | Time in the air off a hump, ramp, spring or blast |
| Longest drift | One unbroken slide |
| Longest on the road | Time from the start (or a respawn) to a crash or the end of the round; not practice or time trial |
| Quickest wipeout | Time from the start (or a respawn) to falling off or being left behind |
| Most crashes in a match, most knock-offs in a match | Finished classic, battle and grand prix matches only (a whole cup is one match) |

Random tracks change every match, so they share one book. Lap records there are ranked by pace (time per metre of track), so a lap on a short track and one on a long track compare fairly, and the track number is shown with the lap.

There are 33 achievements, from finishing a lap and landing in the river to winning a classic match 5 to 0, winning a battle without crashing, using every weapon, beating your own ghost in time trial and winning a Grand Prix against hard CPU drivers. The totals tab counts matches, wins, laps, crashes (on the terrace, in the river, left behind), knock-offs, power-ups, distance and time.

Only human players count; CPU cars set no records. Everything is saved in the browser (`localStorage`, key `lr2-stats`), so each device keeps the records of the players who sit at it. In a network game the host passes each stat on to the device the player is on. **Reset records** in the dialog erases them.

The saved data goes through `STATS_STORE` in `js/records.js` (a `load` and a `save` function), so a server can take over storage later. It also keeps the last 50 finished matches as plain summaries in `log`, ready to post to a server.

## Telling players apart

Every seat has a shape as well as a colour: Red ▲, Blue ●, Yellow ■, Green ◆. The shape is on the lobby card, on the score chip and on the falling-behind badge, and on a shared screen a small pin of that shape floats over every person's car (CPU cars have none), so players who cannot tell red, green and yellow apart can still find their car and their score. On an upright phone the score chips go two to a row without car pictures, and the "turn your phone sideways" hint fades after a few seconds.

## The edge

A car does not drop the moment it crosses an open edge. With its middle past the edge it hangs there with wheels in the air, leaning out over the drop and trembling, and tips over faster the further out it is: just past the edge it holds for about three quarters of a second, 0.7 m out for under half a second, and 0.9 m out it is gone. Steer back onto the road in time and it rights itself; a person who pulls a car back from a real wobble gets "Saved it!". Hanging there costs speed. A hard shove still carries a car straight over, because it crosses that last metre in a few hundredths of a second. With Assist a car tips half as fast. Walls, fences, land edges and crossroads are as before, and so are crates. The numbers are in `TEETER` in `js/core.js`.

Every hand-made track also has at least one open stretch that narrows to about two thirds of its usual width, where the pack has to fight for the line: Classic's far bend, Leap's canyon, and one each on Ridge, Corkscrew, Pretzel, Switchback and both piers of Frost Pier.

## The start

In classic and grand prix the cars line up on a staggered grid, each one half a row behind the car beside it, so nobody launches door to door. For the first 6 seconds after GO a low red and white start fence stands on the open edges of the first 150 m of road from the grid; then it sinks into the road. While it stands nobody is out for falling behind either. Rounds used to be decided in the scrum off the line: in 2,100 simulated rounds a third of all knock-outs (and 39% of the people's) came in the first 6 seconds, four in five of them right after two cars touched beside an open edge. With the fence and the staggered grid it is under 1%. Battle, practice and time trial have no fence. The numbers are in `START` in `js/core.js`, and `node tools/startcheck.js` measures it (see **Tuning**).

## Camera

The camera has a wide lens. Roads are about nine cars wide. In classic and grand prix one shared view follows the rule of the Mashed games, as their code has it: it looks at the middle between the first and the last car and zooms by the straight-line gap between those two. With the cars together it sits low and close behind them, about 19 m away and 13° below the horizon, and looks two car lengths up the road past them. As the gap grows it rises and pulls back, to 59 m away and 58° down at a gap of 12.5 car lengths, and by then it looks back over the pack so the last car stays in view. The view turns with the road, so the way ahead always points up the screen; it leans into a bend a little before the leader gets there, and with several cars racing it turns with the group, a moment after the leader. It follows on a spring that is loose on a tight pack and stiff on a stretched one, and when another car becomes first or last it holds for half a second and then eases over.

A car that falls 12.5 car lengths (about 54 m) behind the leader, in a straight line, is out on the spot. There is no countdown, and being off the side of the screen costs nothing. From seven tenths of that distance a badge on the car shows the metres it has left. With the **Extras** house rule on, the distance shrinks from 18 seconds into a round (`CAM.close`), so somebody has to drop out. In battle each view follows its own car and looks a little ahead of it.

At the start of a round the view sits low, straight behind the grid, as far back as the gap from the front of the grid to the back asks for. The first round starts under the gantry. Later rounds restart where the winner stopped, moved back to the nearest stretch that is straight enough (`START.straight`, `START.search`), so the cars never line up around a bend with the view standing across them.
## Tracks

The **Track** button cycles through six hand-made tracks and Random. Every track works in classic, battle and practice, and each hand-made track keeps its own record book.

- **Classic** is the hand-made figure-8. The road climbs onto a railed bridge where it crosses itself, dips through the far bend, throws you over a hump and then runs underneath the bridge, and sweeps high around the last loop home.
- **Ridge** is a hand-made track built around height. A long ridge high above the valley curls down through a hairpin, passes under its own bridge and comes back low, right beside the ridge. The ridge's inner edge has no fence: steer off it and you drop onto the low road and skip the curl. Miss the low road and you fall like anywhere else.
- **Corkscrew** is one endless left-hander with no straights. A long climbing sweep round the outside leads over a bridge into a tight, fenced curl that spirals down underneath it, then a low run home. Hold the line or drift.
- **Pretzel** has three lobes in a row and two bridges. You go up over the right-hand bridge, round the right lobe and under it, through the middle, under the left-hand bridge, and climb the left lobe to cross over it. Lots of up and down, and the bridge approaches are fenced.
- **Leap** climbs to a high mesa that ends in a hump, right where the road ducks down into a narrow fenced canyon bend. Brake and take the bend, or hit the hump at top speed and fly across the canyon onto the low road on the far side, which skips about a fifth of the lap. The jump comes down across the low road, so that stretch has a fence on its far side to catch the slide. Anything much slower than top speed drops into the canyon.
- **Switchback** climbs the outside and then zigzags down a hillside through two hairpins. Just before each hairpin the next terrace runs right below the open edge: drop onto it to skip the hairpin, or miss it and fall to the valley.
- **Frost Pier** is a flat, simple harbour loop at water level, and the first track that does not stand on stilts. Two long, wide piers with no fences run side by side with a channel between them, and the sea on the outside. A nudge on a pier ends the round. The two hairpins that join them are on the shore: the far one has a strip of rough ground on its outside (it slows a car to about half speed) with a striped barrier behind it, and the near one has walls both sides. No hills or bridges. The road is ice (see [Surfaces](#surfaces)): cars keep sliding where they point away from, a shove carries three times as far, and braking takes more than twice as long. It looks its part with the Winter look.
- **Random** generates a new figure-8 for every match from a seed shown in the lobby; **New track** re-rolls it. Every random track gets rolling hills. Where it crosses itself there is usually a bridge and sometimes a flat crossroads, and about half of them get a hump. When two stretches happen to run side by side at different heights, that is a drop like the one on Ridge. About three seeds in ten give a **low track** instead: flat, at sea level on a solid quay like Frost Pier, with a level crossroads, open water beside its straights, and land or walls round its bends. On the high tracks some tight bends are walled on the outside only, so the inside is still a drop.

How height works:

- Hills pull on the car: you lose speed climbing and gain it going down (`FEEL.hill`).
- A hump or any sharp crest throws a fast car into the air. In the air you steer only a little.
- A car that leaves the road falls, and lands on any road below it on the way down (a lower stretch beside a ridge, or the road under a bridge). Only a car that reaches the ground or the river is out.
- Bridges have fences, so you cannot simply turn off them, but a blast or a ramp can still throw you over.
- Laps and the leader follow the road you land on. A drop that skips ahead counts as a short cut. A drop that would skip more than 35% of a lap (`SKIP`) counts as dropping back a lap instead, and that lap sets no lap record, so falling off a bridge onto the road below never pays.

Track recipes are lists of control points `[x, z, half-width, rail, height, hump, edges]`. `edges` is optional and says what is beside the road on the left and the right of the way the lap runs: `o` an open drop, `w` a wall, `l` land (a strip of rough ground `VERGE` (12) wide, then a barrier). `'ol'` is open on the left and land on the right; without it, `rail` gives walls on both sides or none. A track can also have a row in `META` in `js/track.js`: `sea` puts the water at that height and `solid` draws the road as the top of a quay instead of a deck on trestles. See `CLASSIC`, `RIDGE` and the others there; add a new one to `TRACKS` and `TRACKNAME` and it shows up in the lobby and the records screen. Where the loop crosses itself, `shapeHeights` evens nearly level arms into a flat crossroads, or lifts the higher arm and sinks the lower one until the bridge clears the road below by `CLEAR` (8). `analyzeLoop` rejects stretches that are too close without enough height between them, roads steeper than 0.4, and bends that are too tight.

### Surfaces

What the road is made of is its own layer, apart from the track's shape and the look. `SURFACES` in `js/core.js` has a row per surface, each number a share of the car's own value on a dry road:

| Surface | Grip | Pull | Braking | Top speed |
| --- | --- | --- | --- | --- |
| Dry | 1 | 1 | 1 | 1 |
| Wet | 0.7 | 0.92 | 0.78 | 0.97 |
| Ice | 0.3 | 0.62 | 0.45 | 0.8 |

Grip is how fast a sideways slide dies, so it also sets how far a shove carries. A track names its surface in `META` in `js/track.js` (`surface:'ice'` on Frost Pier; dry when not given), `setSurface` switches it, and the road is drawn pale blue on ice. CPU drivers plan from the surface: lower top speed, earlier braking, and corner speeds that keep the slide small, so they stay on the road on ice.

## Tuning

All tuning numbers live in four tables in `js/core.js`:

- `SPECS`: one row per car (top speed, acceleration, grip, drift grip, mass, boost length, collider size).
- `FEEL`: shared settings (steering response, weight transfer, tyre grip limit, drift-boost timing, collision bounce, how long a hit loosens grip, how hard hills pull).
- `TEETER`: the open edge: how far past it a car can hang, how fast it tips, what hanging costs in speed, and how much slower an assisted car tips.
- `START`: the start of a classic round: grid row spacing and stagger, and how long and how far the start fence stands.
- `CAM`: the shared view's rule: zoom per car length of gap between first and last, the lowest zoom, the angle, how far it looks ahead, the spring it follows on, how the view turns with the road (`turn`, set `on:false` for a view with north always at the top), and from what share of the out distance the falling-behind badge shows.

`node tools/startcheck.js` checks the start of classic rounds. It plays classic rounds in headless Chromium on every track with four hard CPU drivers, four normal ones, and a mixed field (a beginner and an average driver on the persona driver model, plus two normal CPUs), and for every car that goes out it records when, how, and whether a car or a weapon touched it just before. It prints the share of knock-outs in the first 6 seconds per track. Options: `--rounds 100`, `--tracks classic,leap`, `--scen cpu,normal,mixed`, `--early 6`, `--json file`, and `--start '{"fence":0}'` to try other `START` numbers. 100 rounds per track and field take about two and a half minutes.

`node tools/balance.js` checks car balance. It runs CPU-only races in headless Chromium (Playwright needed, as for the tests) on every hand-made track and a random one, and prints per car and track: the solo lap time, the share of Classic rounds won with one car of each type on the grid (25% is even), and knock-offs scored and crashes per Battle match. Options: `--level easy|normal|hard`, `--rounds 120`, `--battles 10`, `--tracks classic,leap`, `--only lap,win,battle`, and `--specs '{"dart":{"maxV":44}}'` or `--feel '{"hill":.5}'` to try new numbers without editing the file. A full run takes about three minutes.

`node tools/kocheck.js` checks what decides classic rounds. It plays classic matches in headless Chromium on every track with four normal CPU drivers (`normal`), four hard ones (`hard`) or two simulated people and two normal CPUs (`mixed`, the persona model of `startcheck.js`), and prints per track: the share of knock-outs a weapon decided, how many cars fell, landed in the water or were left behind, the average round, and rounds and minutes per match; then the share by weapon, how many cars each weapon hit and how often each item was used per round. A knock-out counts as a weapon's when that weapon hit the car (or a Flash dazzled it) in the 2.5 seconds (`KO.window`) before the car started to fall or first fell far enough behind for its badge to show (`koCause` in `js/items.js`). Options: `--rounds 30`, `--tracks classic,ridge`, `--scen normal,mixed`, `--json file`, and `--set '{"WPN":{"pow":1.5},"STRIKE":{"reload":4}}'` to patch any tuning table for a run. 25 rounds per track and field take about a minute.

## Persona play sessions

`node tools/persona-play.js [outDir] [--only 01-maya,05-sofia]` plays the game in headless Chromium as the simulated players in `tools/personas.json`: each one sets a device (screen size, touch, pixel ratio), how they join (a key, a tap, a gamepad), the mode, track, theme and CPU level, and a simple driver model for their car (a skill level, how quickly they follow the line, how much they wander, whether they drift, how they use items). It saves screenshots of the lobby, the countdown, the race, the first item, the first knock-out and the end, plus a `log.json` per persona with rounds, deaths and their causes, items and what the lobby looked like on that device. It is a design review aid, not playtest data: the driver model is the CPU driver with human-like noise.

## Look

The **Look** button switches between three pictures: **Glow**, **Clean** and **PS1**.

- **Glow** is the full-resolution picture with a finishing pass: anything brighter than white (the rim of an open edge, lamps, flames, boosts) spills light, the top and bottom of the screen go softly out of focus like a photo of a model (not in split screen), highlights are a little warmer and shadows cooler, and the corners are darker. It is the look a computer starts in. It needs WebGL 2 with float render targets and is not offered where a device has neither; phones and tablets start in Clean. The numbers are in `GLOW` in `js/render.js`.
- **Clean** is the full-resolution picture as it is drawn.
- **PS1** is the filter with low resolution, dithering and reduced colours.

Shadows come from one shadow map that covers what the view shows: 4096 pixels on a computer and 2048 on phones and tablets. It moves in whole shadow-map pixels and resizes in steps, so shadow edges do not crawl while the camera follows the cars.

Every open edge is marked the same way in every scenery: a hot orange line runs along the rim and down the side of the deck in ragged drips, and a strip of loose grit lies on the last 2 m of road. The grit is not only paint: a car on it loses speed a little faster (`RIM` in `js/core.js`), so the edge is felt before it is crossed. Walls, land edges, bridges and crossroads have neither.

A car hidden under a bridge deck (or behind anything else) shows through it as a see-through silhouette in its player colour, so you never lose your car under a bridge. The silhouette is drawn with the depth test reversed and a stencil mask, so it only appears where the car itself cannot be seen. Boosting cars trail white speed lines, the countdown numbers bounce in (3 red, 2 yellow, 1 blue, GO green), and the knock-off that wins a round plays in slow motion for about a second. Slow motion only changes how much game time each drawn frame covers: the game still runs in fixed steps, so round times, lap times and records are untouched, and a network guest slows its own drawing when it sees the round end.

With the system's *reduce motion* setting on, the camera does not shake, boosting cars leave no speed lines and the countdown numbers do not bounce.

## Looks: scenery, time and weather

Any track, hand-made or random, can be played in any look. A look is three choices, each on its own button in the lobby:

- **Scenery**: Valley, Forest, Mountain, Desert, Playroom or Wooden Playset.
- **Time**: Day or Night.
- **Weather**: Clear, Rain or Snow.

The Playroom and the Wooden Playset are indoors, so they have no time of day or weather and those two buttons are hidden. A scenery can also rule out a kind of weather (`weather` in its row of `SCENERY`): it never snows in the Desert. Scenery, time and snow change the look only. **Rain makes the road wet** (see [Surfaces](#surfaces)): less grip, longer braking, and CPU drivers slow down for it. A track that is already slicker than wet, like the ice on Frost Pier, stays as it is.

In the code a look is `'scenery/time/weather'` (`js/theme.js`). `THEMES` holds the hand-made colour rows, `SCENERY` says which row a scenery uses by day, at night and in snow, and anything it has no row for is worked out from its day row (`nightLook`, `rainLook`, `snowLook`). The five looks from before the split keep their short names (`day`, `night`, `winter`, `playroom`, `wood`), so saved choices carry over.

- **Valley** by day is the original warm meadow.
- **Forest** is rolling dark-green ground with many more groves, pines mixed with round-crowned trees, and earth-brown terraces.
- **Mountain** has tall grey peaks with snow on top close around the track, boulders, a few pines and a clear lake. Where a track runs into the mountains they open into a pass.
- **Desert** is sand dunes, flat-topped red mesas, cactus and sandstone rocks, with a dry wash where the river would be. There is no water to fall into unless the track brings its own sea (Frost Pier does).
Each scenery names its shape of land (`terrain`, a row of `TERRAINS` in `js/scene.js`: how much the floor rolls, how deep the river is cut, where the rim of hills starts, how tall it gets and the height of a terrace), its terrace colours (`strata`) and what stands on it (`dress`: cabins, groves, trees, rocks, leafy trees or cactus). Whatever the land, it never stands in the road's way: `shapeGround` holds it under the road around each track and lets it rise again further out, so tall hills open into a pass, and cars that fall still land on it.

- **Night** has a dark blue sky with stars and a moon, street lamps with pools of light on the road, and working car lights: each car throws a headlight beam ahead and its tail lights flare red when it brakes, so you can see who is slowing down in the dark.
- **Rain** has a grey sky and flat light, falling rain you can hear, a darker wet road and spray off the rear wheels.
- **Snow** has snow on the ground and on the pines, snow banks behind the rails, ice floes on the water and falling snow.
- **Playroom** is a toy track on a wooden floor in warm window light. The road is a smooth dark track with red and white kerbs, glossy orange sides and blue guard rails on posts, under a chequered start gantry, and it stands on stacks of painted wooden blocks and books instead of trestles. A play rug with a printed town lies under the track, a blue toy river runs across the floor, and block houses, towers, book piles and crates lie around. The cars are glossy toy models (see [Playroom models](#playroom-models)) in the player's colour, the dust puffs are round, and the score chips at the top become rounded toy-box pills. The floor is flat, so a car that falls lands on the floor or splashes into the toy river. The camera is the same as in every other look. Picking the Playroom also switches the Look to clean (the Look button still turns the PS1 filter back on).

- **Wooden Playset** is a wooden toy track over a model landscape board, on a pale table in soft warm light. The road is dark between rounded birch edges: a low lip where the road is open and a tall wooden wall where it has a rail, easing from one to the other. It stands on round wooden pillars with a collar and a foot. The board is fitted to each track (`js/wood.js`): terraced hills cut like stacked plywood, each layer one step high, rise around the road but always stay under it and step down toward it, so they fit any hand-made or random track; a flat blue river runs across the board, and cone trees, little block houses and round bushes stand on flat ground clear of the road. A car that falls lands on the terrace below, splashes into the river or, past the board's edge, drops to the table. It shares the Playroom's toy cars, crates and HUD, and everything in it is made from simple shapes in code, with no Blender models of its own.

Both follow the same track rules as the outdoor sceneries. A sea-level track such as Frost Pier or a low random track floods the room or the board with a sheet of blue water just under the road: the road stands on quay walls in the look's own colours instead of block stacks or pillars, the toys on the floor are left out, and a car that leaves the edge splashes. Land verges, barriers and a wall on one side only are drawn there too, and ice and wet roads grip the same as outdoors.

In the lobby, the two pictures in Race Control pick the Playroom or the Wooden Playset; the Scenery button cycles through every scenery. On the lobby cards, the toy themes stand each car on a round wooden plinth.

The host's theme is used by everyone in a network game; a guest's own choice comes back when they leave. Both the PS1 and clean looks work with every theme. Add a theme by adding a row to `THEMES` in `js/theme.js`.

### Playroom models

The blocks, roof and arch blocks, books, crate and gem are made in Blender by a script, `blender/build_assets.py`, and saved to `js/models.js` as plain data (positions, normals and triangles for each material), so the game still loads with no build step and no model loader. The road itself stays generated in the game, so random tracks get the same look: the block and book stacks are placed under whatever track comes out (`toyStack` in `js/toy.js`).

To change a model, edit `blender/build_assets.py` and run it with Blender 4.1 or newer from the repository root:

```sh
blender -b -P blender/build_assets.py              # with the Blender app
pip install bpy && python blender/build_assets.py   # or with Blender's Python module
python blender/build_assets.py --previews           # also renders blender/previews/*.png with Cycles
```

It rewrites `js/models.js` and saves every asset side by side in `blender/playroom.blend` to look at or tweak by hand (the game only reads `js/models.js`, so run the script again after a change). Sizes are in game units. The game picks its own material for each material name (`TOY_MATS` in `js/toy.js`). The script still holds the old toy cars, but the game now builds its cars from `js/blueprints.js` (see **Car blueprints**).

## Sound

Everything you hear is made in the browser with WebAudio; there are no audio files. Each car has an engine that rises with speed (each car type has its own pitch) and a tyre squeal when it slides. Picking up and using every power-up, hits, rail scrapes, landings, falls, wrecks, splashes, mines, the countdown, round wins and the match win all have their own sound, and a short four-bar music loop plays in the lobby (bass, chords, hats) and fills out with drums and a lead during a race.

The **Sound** button (bottom right) cycles **on**, **no music** and **off**, and the choice is remembered. Browsers only allow sound after a click or key press, so the game stays silent until the first one.

Who hears what: in classic every car is heard from the shared camera, panned left or right by where it is on screen. In split-screen battle each view listens around its own car and leans toward its side of the screen. This device's own players are louder than CPU cars and players on other devices. In network play every device makes its own sound from what the host sends, so a guest hears the same race as the host, mixed for its own players.

## CPU drivers

CPU drivers read everything from the track data, so they handle hand-made and random tracks alike. When a track is built, `makePlan` in `js/bots.js` works out:

- a racing line that cuts the bends as far as the road allows, staying further from open edges than from walls;
- for each car type and level, the fastest speed through every bend (from the car's turn rate), braking early enough for the next one, uphill or downhill;
- crests: for each one, the fastest speed whose jump still lands on the road ahead, so CPU cars fly over humps on straights but not into bends;
- bends worth drifting through (long, tight, walled in or with room outside), where they slide in and come out with a drift boost;
- drops off an open edge onto a lower road that cut a corner without skipping too much of a lap. On Ridge they sometimes take the drop flat out; on Switchback, where the terrace below runs back the other way, they slow down, turn off the edge and swing round on landing;
- jumps that cut a corner: a crest that, taken flat out with the wheel held straight, flies the car onto a road further round (the Leap canyon). The plan simulates the flight the way the physics does and works out the slowest speed that still makes it; a hard CPU car sometimes goes for it and brakes for the bend instead when it is not fast enough.

While racing they steer around slower cars, crates and dropped hazards, ram rivals toward an open edge in classic and battle (never in practice), and use weapons when they help: the Grapple when someone is a fair way ahead on the road, the Scattergun when a rival is close in front (best beside an open edge), the Rattler when a rival is in front, a mortar at the car ahead, a mine or oil when someone is right behind, a shield when a missile or a mortar is coming. They also steer out of a mortar's landing ring. A sharp driver keeps a Folded spring to bounce back after sliding off.

In battle they hunt. Each CPU car picks the nearest rival along the road (a person a little sooner than another CPU car), runs it down when it is ahead and eases off to let it come when it is behind (`BATTLE_WAIT`), then rams it once it is close. Two cars that pick each other always meet, so the field bunches up instead of spreading round the track.

The lobby's CPU button sets the level for every CPU car (`lr2-cpu` in localStorage): easy drives slower and a little sloppy, never drifts or rams and eases off when it is far ahead of every person; hard drives the full plan. Tune the levels in `BOTLEVEL`.

## Code layout

There is no build step. `index.html` holds the page markup and loads `style.css`, Three.js r128 from cdnjs, and then the files in `js/` as plain scripts, in this order:

| File | What is in it |
|---|---|
| `js/core.js` | Constants, `SPECS` (car table), `FEEL` (shared handling), `CAM` (camera), `clamp`, `mulberry` (seeded random), `store` (localStorage) |
| `js/scene.js` | Renderer, scene, lights, paper textures and materials, the meadow, river and scenery around the track, `groundAt` |
| `js/models.js` | The Playroom's Blender models as data, written by `blender/build_assets.py` |
| `js/wood.js` | The Wooden Playset theme: the board's terraced height field fitted to the track (`woodField`, `woodGround`), the wooden road and pillars, the river, trees, houses and bushes |
| `js/toy.js` | The Playroom theme: decoding the models, toy materials and reflections, floor, rug, toy river, room, the block and book stacks under the road, the toys on the floor, the start gantry |
| `js/track.js` | Track recipes (`CLASSIC`, `RIDGE`, `TRACKS`), `sampleLoop`, `shapeHeights`, `analyzeLoop`, `randomTrack` |
| `js/road.js` | The current track (`N`, `PX`, `PZ`, `PY`, `TX`, `TZ`, `NX`, `NZ`, `HW`, `RAIL`, `EL`, `ER`, `SAFE`, `CROSS`, `CROSSINGS`, `BRIDGE`), `buildTrack` (road mesh, rails, trestles), and road queries (`nearest`, `surfY`, `slopeAt`, `deckAt`, `baseY`, `edgeOf`, `extOf`, `barrierAt`), and `buildEdges` (land strips, barriers, quay walls) |
| `js/blueprints.js` | Car blueprints: body, cabin, wheels, suspension and parts for each car |
| `js/carbuild.js` | Builds the cars from their blueprints, and picks each part's material for the theme |
| `js/cars.js` | Car meshes, wreck flames, dents, and the lobby car previews |
| `js/props.js` | Meshes for pickups, weapons and hazards, particles, tyre marks |
| `js/theme.js` | Track themes (`THEMES`): sky, fog, lights and scenery colours, night car lights and lamps, snow |
| `js/input.js` | Keyboard layouts (`KB`), key binding, gamepads, steering styles, `readInput` |
| `js/game.js` | Game state, the lobby, modes and track choice, the help dialog, the weapon table (`ITEMS`) |
| `js/cup.js` | Grand Prix: the cups (`CUPS`), round scoring (`cupAward`), the points table, the podium and its camera |
| `js/trial.js` | Time trial: ghosts (`lr2-ghosts`), lap and split timing (`trialRules`, `trialLap`), the ghost car (`ghostSync`) |
| `js/records.js` | Records, achievements and totals (`STATS_STORE`) |
| `js/net.js` | Effects (`emit`, which the host plays and passes on) and network play (`NETCFG`, pairing, hosting, joining, messages) |
| `js/bots.js` | CPU drivers: the difficulty levels (`BOTLEVEL`, the lobby's CPU button), the plan worked out from the track data (`makePlan`: racing line, corner speeds, crests, drift bends, ridge shortcuts), and driving and power-up choices (`botInput`, `botWantsItem`) |
| `js/physics.js` | `drive`, `collide`, `track` (moving, falling and landing), `trackProg` (laps) |
| `js/items.js` | Weapons and gadgets: picking up, using, and updating rounds, missiles, mortar shells, oil and mines (`blast` is the shared explosion) |
| `js/round.js` | Round flow: the classic camera, eliminations, respawns, `update` (one fixed step) |
| `js/battle.js` | Battle scoring and one view per player |
| `js/render.js` | Drawing: syncing meshes, tags and badges, the PS1 post filter, the frame loop |
| `js/audio.js` | Sound: engines, tyre squeal, effect sounds, stings and the music loop (`audioTick`, `sfx`, `hear`), and the Sound button |
| `js/main.js` | Start-up, and the test hook `window.__game` |

Things to know when you change the code:

- The files share one global scope. Every top-level `const`, `let` and `function` in one file can be used by the files after it, and by any file once the game is running. There are no imports.
- Order matters only for code that runs while the page loads. A file may call a function from a later file inside a function body (it runs later), but not at its own top level. Add a new file by adding a `<script src="js/...">` line to `index.html` in the right place; `server.js` serves any `js/<name>.js` (lower-case letters, digits and dashes).
- Top-level names should not clash with browser globals. `CSS` and `origin` already shadow `window.CSS` and `window.origin`, so use `window.CSS` if you ever need the browser one.
- `js/core.js` and `js/track.js` must not touch the page or WebGL while they load, because the track tests load them in Node.

### Single file

`npm run bundle` writes `dist/ledge-rush.html`, one file with `style.css` and every script pasted inline in the same order. Use it for hosts that take a single HTML file, such as a claude.ai Artifact. It plays exactly the same; a test checks that. The files in the repository are what you edit; the bundle is only an export and is not committed.

## Tests

```sh
npm install
npm test
```

The test files run one at a time (`--test-concurrency=1`, Node 20.10 or newer), because the network checks keep several live browser pages busy and would slow the timing-sensitive checks next to them.

`test/tracks.test.js` runs in Node with no browser. It checks that `analyzeLoop` passes for every hand-made track and for 38 random seeds; that each hand-made track keeps the bridges, drops and humps it was designed around, starts on a gentle stretch clear of crossings and has no drop off an open edge that skips close to `SKIP` from 1 to 99999, that no stretch is steeper than 0.4, that bridges clear the road below, that random starts sit away from crossings, and that a seed (or a recipe sent over the network) always rebuilds the same track, edges included, and that the generator makes both high tracks and low sea-level ones, with walls on one or both sides and land that no other stretch of road runs through.

`test/game.test.js` runs the game in headless Chromium through Playwright, which is not a dependency of the game. Install it once with `npm i --no-save playwright && npx playwright install chromium`; without it these checks are skipped. They start `server.js`, also open `index.html` as a local file and as the single-file bundle, and serve Three.js from the `three` npm package so no internet is needed. `Math.random` is seeded and the frame loop is held, so every run is the same. They check:

- the page loads with no errors each way, and the server serves the game files and nothing else;
- every car nears but never passes its top speed on the level and brakes to a stop, hills pull, a head-on hit keeps momentum and moves the lighter car more, rails hold, wet and ice roads give less grip, pull, braking and top speed in that order and CPU drivers plan slower for them, open edges drop you to the ground, on Frost Pier the land beside the road slows a car and its barrier holds it while the pier still drops into the sea, bridges and the road under them each keep their car, a drop off Ridge or Switchback lands on the road below and counts as a short cut, the Leap hump clears the canyon at top speed (and the car stays on the low road after landing) and not at 30, and a drop that skips too much of a lap costs a lap;
- in classic a start fence holds the open edges ahead of the staggered grid until it sinks away 6 seconds after GO, nobody is out for falling behind meanwhile, and practice and battle have none;
- the shared view looks at the middle of the first and the last car and zooms by the gap between them, a car 12.5 car lengths behind the leader is out on the spot with a badge warning before and a little more room with Assist, and the Extras house rule is off unless picked, is kept, goes to guests and brings the late-round squeeze back;
- the lobby Track button reaches every track, and a record set on a hand-made track goes into that track's own book;
- the Scenery, Time and Weather buttons step through their choices, indoor sceneries hide Time and Weather, the choice is remembered and old saved looks still load; in forest, mountain and desert the land always stays under the road on every hand-made track and on random ones, the desert has no water unless the track brings its sea, and every time and weather of every scenery draws; rain makes every road wet, can be heard, and CPU drivers plan slower for it, while snow, night and scenery leave the road alone and ice stays ice; the wooden playset's terraces never reach the road, its river is wet and the table lies past the board's edge, and the lobby's Wooden Playset picture switches to it; night and winter draw without errors in classic and four-way split-screen battle, night cars have their headlights on, cars drive exactly the same in every theme, and a network guest takes the host's theme without saving it;
- four CPU cars (one of each type) each do two laps at racing pace on every hand-made track and on five random tracks, hard CPU drivers lap faster than easy ones, a hard one takes the Ridge and Switchback drops on purpose, the plan finds the drops and the Leap jump in the track data, the lobby's CPU button cycles and is remembered, a classic match and a two-minute battle run to the end, and battle CPU cars spend most of their time near a rival and score knock-offs;
- a car under a bridge shows through the deck in its colour while a car in the open looks the same with its silhouette on; the round-winning slow motion slows frames but not the game clock; the countdown numbers bounce in;
- every weapon has a name, icon, sound, Help entry and CPU rule; a Rattler burst knocks the car ahead sideways and a shield stops it; rounds set off a mine and shoot down a missile; a Seeker hits the leader and one that has flown past burns out; a Mortar shows its ring while in the air, hits the car it aimed at and misses one that drove out; an Oil slick spins four cars and wears out; on Classic and Pretzel a blast under a bridge leaves the car on the deck alone and rounds stay on their level; on Leap rounds fly level over the canyon; a network guest draws the host's missiles, rounds, shells, rings, oil and mines; old saved power-up use carries over; and hard CPU drivers use every weapon in a battle;
- sound waits for a key press, then a whole match plays engines, countdown, stings, hits and item sounds; the Sound button setting survives a reload; and in split-screen each player's car is panned to their side.

`test/net.test.js` plays network games with two and three browser pages at once, each its own browser context, with the frame loop running for real. Static hosting is checked against a small stand-in for the PeerJS pairing server that follows the PeerJS protocol (the public one cannot be reached from the test). It checks:

- server.js, a static host and the single-file build all report the same game version;
- the game server on its own, with devices on different networks: a Local game is listed and joinable only from its own network, Open and Password games from anywhere, a Password game turns away a missing or wrong password, and a Password game cannot be hosted without one;
- the game list in the browser: two games are listed (names shown as text, a 🔒 on the password game, no code box), picking the password game asks for the password, a wrong one is turned down and the right one gets in;
- Classic through the game server over a direct connection: the Join button finds the game, the guest's own car moves before the host has seen the key press, the host's car moves evenly on the guest even with host messages arriving 0 to 40 ms late and out of order, both devices agree where the guest's car stopped, and a guest whose connection drops mid-race is replaced by a CPU, gets back into the same match and drives its car again;
- Battle with three devices through the relay only: each guest drives its own car with its own view, sees the other guest's car where the host has it, and after the host's link to the game server drops, the host takes its room back and the battle goes on with matching scores;
- leaving the host page tells the guest at once, and a host that goes silent mid-match ends the game with a message after the server's grace time;
- a device with a different game version is turned away with a message on both sides;
- static hosting: a wrong game code, a Password game asking for its password and turning down a wrong one, joining by code, a match, the host losing and regaining the pairing service, the guest's direct connection dropping and coming back with its car, and the host disappearing for good.

To use a Chromium that Playwright did not install, set `CHROMIUM_PATH`.

## Status

Prototype. Six hand-made tracks plus generated ones in day, night and winter themes, sound and music made in the browser. Automated checks cover tracks and physics (`npm test`). Network play is tested automatically with two and three browsers on one machine (see Tests), not yet on separate devices, over real wifi or mobile networks, or against the public PeerJS pairing server itself.
