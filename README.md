  # Ledge Rush

An original top-down 3D couch party racer for the browser, built with Three.js.

The track is a road that lies on the land, with a strip of sand or bare earth beside it that a car can slide onto and come back from. Along the road that strip ends at a bank of rock; on the outside of the bends it ends at a cliff down to a lake, the sea or a dry canyon. In the classic mode one camera frames the whole pack. Fall off the road, or drop too far behind the leader, and you're out. Points are a tug of war: everyone starts on 6 of 12, the last car left takes two points and the one before it one, the first one out loses two and the next one, and the first to 12 wins. In battle mode everyone gets their own view and you knock each other off the road instead.

It plays on one shared screen, and other devices on the same network can join the same game.

## Play

Open `index.html` in a modern browser (Chrome, Edge or Firefox). It loads `style.css` and the scripts in `js/` next to it, so keep the folder together. Three.js is one of those scripts (`js/three.js`), so the game needs no internet connection. That is enough for play on one screen. For network play, run the game's own server (see [Network play](#network-play)):

```sh
npm install
npm start
```

In the lobby, each player presses any of their keys to join (or A on a gamepad). On your own card, left and right pick a car, down switches steering style, up turns **Assist** on or off (X on a gamepad), and your drift key leaves. `C` adds a CPU car. `Enter` or `Space` starts; if you're alone, it puts you on WASD against a CPU car. `Esc` goes back to the lobby.

## Controls

| Layout | Drive | Drift | Use item | Drop item |
|---|---|---|---|---|
| W A S D | W A S D | Left Shift | E | Q |
| Arrow keys | Arrows | Right Shift | / | . |
| I J K L | I J K L | U | O | P |
| T F G H | T F G H | R | Y | B |
| Numpad | 8 4 5 6 | 0 | + | - |
| Gamepad | Left stick or D-pad, RT/A gas, LT brake | B or RB | X or LB | Y |

The item key works in three ways, depending on what you hold. Most items go **one a press**: a mine, a barrel, a Scattergun shell, the Seeker, the Flash. The Rattler, the Flamethrower and the Oil slick run **for as long as you hold the key**. The Mortar fires **when you let go**. The tag over your car says which, and shows what you have left. **Drop item** throws away what you hold, unused, so you can take the next pickup; if your saved keys already used a layout's Drop key for something else, that layout starts with no Drop key until you pick one.

Every key can be changed in the lobby under **Help & keys**. Each player also picks a steering style on their card:

- **Classic**: up is gas, down is brake and reverse, left and right turn the car from its own point of view. The steering builds up while you hold it to one side, as in the Mashed games: it starts at two thirds of full lock and doubles over two seconds, and letting go or crossing over starts it again. With the brake down it is at full lock at once. So a tap is a small correction, a long bend tightens as you hold it, and braking turns the car in. Gas and brake together are the handbrake, the same as the drift key: the car keeps its drive, the tail steps out and it turns sharply.
- **Point the way**: hold the direction on screen you want to go.

### Phones and tablets

On a touch screen the lobby shows **Tap to join** on the first empty card. That seats one touch player per device, goes fullscreen and asks for landscape where the browser allows it (iPhone Safari has no fullscreen for pages; adding the game to the home screen gets close). Touch players start with point-the-way steering: put your left thumb down anywhere on the left half of the screen and push toward where you want to go. **Drift** and **Item** sit on the right, plus a small **Brake** (stop and reverse) and a small **Drop** (throw the item away). With classic steering the stick only steers and **Gas** and **Brake** appear. **☰** at the top left, tapped twice, goes back to the lobby; at the end of a match **Rematch** and **Lobby** buttons appear. A phone can join a network game the same way as any other device: Network play, Join, then Tap to join. Pinch zoom, double-tap zoom and pull-to-refresh are switched off on the game, and sound starts with the first tap. On Android a hard hit buzzes the phone.

### Assist

Each person's card has an **Assist** button for new players, younger kids and anyone who wants an easier time; it is remembered per keyboard layout, gamepad or touch seat. With Assist on:

- near an open edge (no fence) the car is eased back toward the middle of the road: sliding outward is damped and a gentle push brings it in;
- if it slides off anyway, it bounces back onto the road once every 5 seconds;
- in classic and grand prix it may fall a fifth further behind the leader before it is out: 15 car lengths instead of 12.5.

Assist leaves fences, bridges, drop shortcuts onto a road below and time trial alone, and it does nothing to CPU cars. The numbers are in `ASSIST` in `js/items.js`. In the persona sessions (below) it cut the falls of the five beginner drivers from 18 to 6 over the same play time, and their rounds lasted about twice as long.

## Modes

The **Mode** button in the lobby switches between five modes.

- **Classic**: 2 to 4 cars on one shared screen. Fall off the road or drop 12.5 car lengths behind the leader and you are out of the round. Points are a tug of war, scored as the Mashed games score a battle. A match always fills up to four cars, and with four the bar has 12 pips and everyone starts on 6: the first car out loses 2, the second loses 1, the third takes 1 and the last car left takes 2. (With two or three cars, which only happens in tests, the bar has 8, everyone starts on 4, the last car left takes a point and the first out loses one.) Cars that go out in the same moment all get the points of the first of them, so when the last two go out together neither takes the winner's two. Nobody drops below 0. The first to the top of the bar wins the match, and only the car that wins a round can take that last point: a car on 11 that comes second stays on 11. A leader who goes out first drops back by two, so a match stays open. After 5 minutes of racing the end game starts: nobody loses points any more, so the match comes to an end. The round-end line shows what everyone gained or lost. The table, the starting points and the targets are `TUG` in `js/core.js`.
- **Battle**: everyone gets their own view, so nobody is out for falling behind. On one device the screen splits per player; with three players the fourth quarter shows an overview. The **Win** button picks how a battle ends:
  - **3 crashes**: every fall costs a life, the third one puts you out, and the last car left wins.
  - In every battle, a car that falls far from the fight comes back on the road about 55 m behind the nearest rival. A car that hardly moves for 4 seconds is called out as camping: CPU cars go for it and a shell drops on it every 2 seconds, and if it is still parked 8 seconds later it blows up, which counts as a crash.
  - **2, 3 or 5 minutes**: when the clock runs out the best score wins. You get 1 point for knocking a rival off the road and lose 1 each time you fall. A fall counts as a knock-off for the last car that hit you in the 3.5 seconds before it. Ties go to the car with fewer crashes.
- **Grand Prix**: a cup of tracks for 2 to 4 cars, people and CPU cars, on one device or over the network. The **Cup** button (in place of the Track button) picks the cup: **Meadow cup** (Classic, Corkscrew, Pretzel), **Cliff cup** (Ridge, Leap, Switchback) or **Random cup** (four random tracks). Each track is 3 classic knockout rounds. Every round, a car scores 1 point for each car it outlasts, so with four cars the last one on the road gets 3, then 2, 1 and 0; cars that go out in the same moment share the place. A points table shows after each track and a podium at the end. Ties on points go to the car with more round wins.
- **Time trial**: one driver alone on the track, against the clock, with no power-ups, crates or CPU cars. A lap timer runs at the top, the lap is split in thirds and each split shows how far ahead (green) or behind (red) your best lap you are, and a see-through ghost car replays your best lap in that car on that track. Fall off and you are back on the line with a fresh lap; your item key restarts the lap on purpose. Only the first person in the lobby drives, and time trial is not offered during network play.
- **Practice**: no eliminations. Fall off or drop too far behind and you are put back on the road. Works solo.

Ghosts are saved in the browser (`localStorage`, key `lr2-ghosts`), one per track and car type. On a random track the ghost is kept under its track number for the 8 most recently driven random tracks, and starting the trial again keeps the same random track (the lobby's **New track** button rolls a new one). A trial lap is a normal lap for the records: it goes into the fastest-lap record of its track, and on random tracks into the pace-ranked random book.

A car that falls off the road tumbles, and its wreck lies the way it landed. The part that comes down first (the nose, the tail, a side, a corner, the roof or the wheels) is crushed in, the bumpers and wings at that end and the wheels at that corner break off, bounce and lie where they stop, and the rest of the car hops and rolls onto whatever is nearest: its wheels, its roof or a side. Sparks, bits in the car's colour and a ring of dust go up where it hits, and the wreck burns. In water it goes in with a splash and sinks part of the way, and the parts that break off go under (`WRECK` in `js/cars.js`). Each screen works the tumble out for itself, so in a network game two screens can show the same wreck lying differently. In classic it stays there for the rest of the round. In battle and practice the car is put back on the road a moment later. A battle car that falls again within a few seconds of being put back, at about the same place, starts further back each time (up to about 150 m), so it gets a run-up instead of dropping into the same gap over and over.

## House rules

Three more lobby buttons change the rules for everyone in the game. They are kept between visits, the host's choice goes to guests, and a time trial ignores them so its records stay comparable.

- **Handling**: **Grip** is the standard game. **Loose** is a rally feel: a sideways slide dies at 45% of the usual rate on any surface, so cars drift through every bend and a shove carries further, but a car pointing nearly the way it is going gets most of its grip back, so it still tracks straight. CPU drivers plan their bends for it the way they do for a wet road.
- **Jumps**: **Normal**, or **Floaty**: gravity on a car in the air off a hump or a ledge is 70% of normal, so jumps hang longer and carry further. A car that has gone over the edge still falls at full speed. CPU drivers work out their leaps with the gravity in force.

- **Extras**: **Off** plays classic, grand prix and practice by the rules of the Mashed games. **On** brings back what Ledge Rush adds to them: each car drives its own way and a drift earns a boost (see **Cars**), the late-round squeeze closes the view in (from 18 seconds into a round the distance a car may fall behind the leader shrinks, from 12.5 car lengths to 5 over 24 seconds, so two even cars cannot lap for ever; not in practice), and two items the Mashed games do not have, the Shield and the Grapple, turn up among the pickups. Battle and time trial always have the cars' own handling and the drift boost, and battle always has both items. The button shows in classic, grand prix and practice.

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

There are four cars, drawn to the proportions of real ones: about five units long and two wide, two and a half times as long as wide, lower than they are wide, with their wheels inside the arches. They are designs of this game's own, after kinds of car and no one model.

A match of the Mashed games puts everyone in the same car, and so do classic, grand prix and practice here. The car you pick is its look; all four drive on one row of numbers (`EVEN` in `js/core.js`: the Rally's, with a handbrake that turns the car 1.5 times as fast as the wheel alone), weigh the same and share one collider, and a drift earns no boost. The card in the lobby says **Same car for everyone** in place of the bars.

With the **Extras** house rule on, and always in battle and time trial, each car drives its own way and has the collider of its own body:

| Car | What it is | Character |
|---|---|---|
| Rally | A rally hatchback with a light pod and a hatch spoiler | Balanced all-rounder |
| Dart | A low coupe with a long sloping back window and a ducktail | Light, quickest off the line and through the turns, lowest top speed, easy to shove |
| Hauler | A crew-cab pickup with a crate in the bed and a bull bar | Heavy and slow off the line, highest top speed, shoves everyone |
| Slider | A muscle car with a bonnet scoop and chrome bumpers | Slides easily, high top speed, and the biggest boost out of drifts |

**Paint.** The paint is glossy: it mirrors the sky of the look the car stands in, most where you look along a panel, so roofs, shoulders and edges catch the light by day and go nearly black at night (`PAINT` and `glossCoat` in `js/scene.js`). Every car wears stripes and its seat number.

**Damage.** A knock dents the body where it landed, and what happens next depends on where that was (`DMG` in `js/cars.js`). Each of the four sides counts its own knocks; a light tap only dents. At an end, the loose parts there (a bumper, a wing, a tailgate; `loose` in a blueprint) first hang askew and then come off and tumble away. On a side, the wheels there are bent and stand crooked. The engine is hurt by knocks on the nose and a little by knocks on a side, never by one on the tail: it smokes grey, then black, and burns at the last. Hitting a wall, a ridge of rock or a boulder hard dents the car where it struck. It is felt a little too (`HURT`): an engine that smokes loses up to 7% of its top speed as it gets worse, and a side with bent wheels pulls the steering gently that way. Neither is enough to decide a round alone. A fresh round puts everything back.

**Things beside the road.** Bushes (small cacti in the desert) and boulders stand on the rough ground beside the road (`OBS` in `js/scene.js`). A car goes through a bush, which bursts apart and costs it a fifth of its speed. Stretches of wooden fence, signs on a post and stacks of crates stand there as well (`PROPS`): a car goes through one for a seventh of its speed, and its boards fly off the way the car went, bounce, lie on the ground a moment and are gone (`scatter` in `js/props.js`). A boulder stops the car like a wall, throws it back a little and dents it. A tree on the open land stops a slow car the same way, but a car that hits it at more than 11 m/s knocks it over: the tree falls the way the car was going and lies there, out of the way, while the car keeps half its speed and is dented (`OBS.tree`, `fellTree`). A blast breaks scenery too: within most of its reach the bushes burst and the trees fall away from it (`obstPop`), on every device. Bushes and trees are back when a round starts. They are the same on every device because they follow from the track, and battle arenas have none.

The cars are tuned so each wins about a quarter of Classic rounds between CPU drivers across all the tracks, but not on every track: Dart does best on the twisty tracks with drop-offs (Ridge, Switchback), Hauler on long sweeps (Corkscrew), Slider where it can drift (Classic, random tracks). See **Tuning** for how this is measured.

Where the cars drive their own way, hold a slide for about half a second and straighten up to get a drift boost. The smoke turns yellow, then orange, as the boost charges.

### The start, the slipstream and catching up

These three follow the Mashed games (`TURBO` and `DRAFT` in `js/core.js`) and count the same for people and CPU drivers.

**Turbo start.** The gas held on the grid winds the car up, a second for a second, and letting go unwinds it as fast. At GO a car wound up for a third of a second or less gets a turbo start, a short hard shove: the longer inside that third the better, so the best start is the gas pressed a third of a second before GO. It is worth about two car lengths after two seconds; a press right on GO still gets about one and a half. A car wound up for longer bogs down and has no drive for up to a quarter of a second, which costs up to two lengths, so holding the gas through the countdown is the worst start. With four cars the two at the back of the grid are shoved 1.6 times as hard, about three lengths, which nearly makes up their row. **TURBO START** or **BOGGED DOWN** shows over the car, and the engine revs with the wind-up. Of the CPU drivers 15% of the easy ones, 45% of the normal ones and 75% of the hard ones get a turbo start, and 25%, 15% and 8% bog down. A time trial has neither.

**Slipstream.** Straight behind another car (within 8 degrees of the line it travels on) and nearer than six car lengths, a car loses an eighth of its drag for every car length inside that, down to a quarter on the bumper. Drag is what sets the top speed, so a car in the tow pulls harder near its top speed and runs on past it: a quarter faster at three lengths. Out of the tow the extra speed is gone in about a second.

**Left behind.** In the first 30 seconds of a round, while three or more cars are racing, a car in the warning zone of the shared view (8.75 car lengths behind the leader and more) has half its drag, so it comes back at up to 1.4 times its top speed. With two cars left, or later in the round, there is no such help. CPU drivers get no other speed help in any mode.

**Weight.** A car takes about 2.3 seconds to reach nine tenths of its top speed (0.7 s to half of it), where it once took 1.3: the Mashed games take 2.9 through their five gears, and a car that gets going at once feels light. So speed lost in a bend, a bump or a blast takes a while to win back.

**Contact.** Car against car gives back half the closing speed, as in the Mashed games, plus a fixed shove apart of about 6% of top speed, as theirs is (`FEEL.restitution` and `bumpKick`). Where everyone has the same car, everyone weighs the same, so a shove is decided by speed and angle.

The cars drive with some weight to them. Braking shifts the weight onto the nose so the car turns in sharper and the tail goes light, and a tyre only grips so hard, so a big sideways slide from a shove or a landing scrubs off at a steady rate. The body rides on springs: it leans out of corners, squats on the throttle, dives on the brakes and bounces on landing, while the wheels stay on the road, droop in the air, spin up on a launch and point along the slide when the tail steps out. The suspension is looks only and every device works it out from the same car state.

### Car blueprints

Each car is described in `js/blueprints.js` and built in the game by `js/carbuild.js`, with no build step and no Blender. A blueprint has:

- **chassis**: the painted body shell, lofted along the car from its side profile (bonnet, waist, boot), its plan width and its sill. A round wheel arch is cut over every wheel, and the sides can flare out around the wheels.
- **cabin**: the greenhouse, as stations from the rear window to the windscreen. Its sides and screens are glass and its roof and pillars are paint.
- **wheels** and **rim**: where the wheels sit and their size, and the rim style (spokes, Y-spokes, mesh, dish or beadlock). Every wheel has a tyre with tread blocks, a rim, a hub and a brake disc with a caliper.
- **ride**: the suspension: how fast and how far the body bounces, rolls and pitches.
- **parts**: everything else: bumpers, grilles, lamps, wings, mirrors, bull bars, vents, stripes and a racing roundel with the seat number. A part marked `loose:'front'` or `loose:'rear'` can come off when that end of the car is hit.

Every part names a material (`paint`, `glass`, `trim`, `chrome`, `lamp`, `tail`, ...) and `carMats` in `js/carbuild.js` picks the real material, with `paint` in the player's colour. The comment at the top of `js/blueprints.js` lists every field. The wheels and the body are looks only: the collider is the car's row in `SPECS` (three circles along the car), or `EVEN` where everyone has the same car.

## Weapons and gadgets

Power-ups float over the road as round badges, each showing its own icon in its own colour (the same icon and colour as in the Help legend, over your car and next to your name), with a glow and a ring of that colour on the road. So you can see what a pickup holds before you take it. They stand in **rows of four across the road**, three or four rows a lap about 300 m apart, and the four of a row always hold four different items: every car can have one, and the skill is steering for the one you want. A row is never on or beside a crossing, and a row on the starting grid only appears 20 seconds into the round. Drive through a pickup to take it (within 2.6 m). A car that already holds something cannot take another: the pickup it runs into just hops. Throw your item away with the Drop key if you would rather have the next one. A taken pickup is back 20 seconds later with a new item. When any car takes a pickup, the item's name shows in big letters in its colour on that spot for a second, so everyone on the screen knows who is armed with what.

What a pickup holds is settled when it appears (`rollPickup` and `ROLL` in `js/items.js`): in classic and grand prix each of the nine weapons is as likely as the next, as in the Mashed games; battle has its own odds. Oil is not offered while an oil slick still lies on the road. The Shield and the Grapple are Ledge Rush's own additions, so in classic and grand prix they only turn up with the **Extras** house rule on; a car alone on the track is not offered oil or mines. The numbers are in `GEM` in `js/items.js`. This follows the Mashed games, where pickups stand in rows, show what they hold, and are back after a while.

![The power-up badges](docs/items/badges.png)

Every item has a use and a counter, because in Ledge Rush you lose by being knocked off the road or left behind. A blast throws a car away from it and up, and each weapon has its own balance of the two, taken from the Mashed games (`LIFT` in `js/items.js`): a mine lifts most (up is 1.5 times sideways), then the barrel bomb (1.33), the Seeker (1.25) and the Mortar (1.0), while the Airstrike mostly shoves (0.75). A Seeker dead on throws a car about a car length and a half into the air, which costs it a second it cannot steer or drive in. Every push lands within a fifth either side of its number, and `WPN` in `js/items.js` scales every hit. It has two sets of numbers (`WPNSET`). In the racing modes a dead-on blast throws a car sideways at about a third of its top speed and as high as it always did, so there the lift is twice those shares of the sideways push; a hit costs places, it does not end the round on the spot. Battle keeps the punch it had, twice that sideways throw with the shares above, and there a hit within 4.5 m of a drop also pushes the car out toward the edge. In simulated classic rounds (`node tools/kocheck.js`, see **Tuning**) about half of the knock-outs between CPU drivers (51%), and a third with people in the field (33%), come within 2.5 seconds of a weapon hit or while dazzled by a Flash. It was about three in four when pickups stood every 42 m; with rows of four every 300 m there are far fewer items in a round, as in the Mashed games, and more rounds are decided by a car simply being left behind.

| Item | What it does | How to beat it |
|---|---|---|
| Grapple | Hooks the nearest car ahead on the road (up to about 75 m along it) and reels you in toward it for about a second, dragging it back a little. A catch-up tool for the back of the pack, or a way to close in for a shove. It never hooks across a gap to another part of the track | Shield, or get off the road it is following |
| Rattler | A machine gun with 50 rounds, fired straight ahead for as long as you hold the key, one every 0.06 seconds; let go and the rest stays in hand. Its laser sight turns red when it locks on, and the stream bends toward a locked car. Each hit knocks a car sideways and twists it. The rounds also set off mines and shoot down missiles | Get out of the beam, or shield |
| Seeker | A homing missile: its laser sight turns red on a lock, and then it hunts that car; without a lock it follows the road to the leader (in battle, the nearest rival). It blows up on the first car it touches, with a blast 9 m across | It turns only so fast: swerve late and it flies past and burns out. A car in its path takes the hit instead. Rounds shoot it down |
| Mortar | Three shells, one a press: hold the key down, and the shell is lobbed at the car ahead (or down the road if nobody is there) when you let go. Each aims where its target will be and lands 0.7 seconds later with a blast 9 m across; a second and third shell walk on ahead of the target. A ring never lands where the car that fired it will be | The red ring shows where: drive out of it |
| Scattergun | Three shells, one per press. Each is a shotgun blast out of each side of your car at once (about 18 m), and each side's blast swings toward a rival on that side, ahead or behind, so it can hit two cars. They are thrown out toward the edge, light cars into the air; the same car hit again within 2.5 seconds is thrown 1.4 times, then twice as hard. It also sets off mines and downs missiles | Don't sit beside someone, or shield |
| Mines | Two, one a press, dropped right behind you; each arms after 0.75 seconds (its red light comes on) and blows up under the next car, throwing everything within 7 m. Blasts set off other mines close by | Drive round it, hop it, or shoot it |
| Oil slick | A trail of oil laid for as long as you hold the key: a pool every 1.3 m you drive, ten in all. A car that drives through it loses its grip and spins. A pool lies for 70 seconds, or until three cars have slid on it, and while any lies no pickup offers more oil | Drive round it; it is where you saw it laid |
| Flamethrower | Fire out of the back for as long as you hold the key, 2.4 seconds in all, and a little push forward unless you lead a classic round. Cars in the fire slow, twist and get scorched | Don't tailgate, or shield |
| Barrel bomb | Two explosive barrels, one a press, rolled back down the road; steer as one goes to swing it to that side. It blows up on a car or a wall it hits, or after 5 seconds (off the edge, where it lands), and its blast is the biggest there is: 14 m | Steer round them, and keep your distance from walls |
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

Every hand-made track also has at least one open stretch that narrows to about two thirds of its usual width, where the pack has to fight for the line: Classic's far bend, Leap's canyon, and one each on Ridge, Corkscrew, Pretzel, Switchback, and Frost Pier's jetty and breakwater.

## The start

In classic and grand prix the cars line up on a staggered grid, each one half a row behind the car beside it, so nobody launches door to door. For the first 6 seconds after GO a low red and white start fence stands on the open edges of the first 150 m of road from the grid; then it sinks into the road. While it stands nobody is out for falling behind either, but the badge already warns a car that is too far back, and when the fence sinks a car more than 12.5 car lengths behind the leader is out at once. Rounds used to be decided in the scrum off the line: in 2,100 simulated rounds a third of all knock-outs (and 39% of the people's) came in the first 6 seconds, four in five of them right after two cars touched beside an open edge. With the fence and the staggered grid hardly anybody falls off in those 6 seconds. What is left is the car that is already too far behind when the fence sinks: in the last measurement (240 rounds a field) that was 5% of the knock-outs between normal CPU drivers and 20% with two simulated people in the field, most of those the people's. A track's own start line is on a straight, so with the rails along the straights the fence has little to hold in the first round of a match; it matters at restarts, which line up wherever the last round ended. Battle, practice and time trial have no fence. The numbers are in `START` in `js/core.js`, and `node tools/startcheck.js` measures it (see **Tuning**).

## Camera

The camera has a long lens (see Lens below). Roads are about nine cars wide. In classic and grand prix one shared view follows the rule of the Mashed games, as their code has it: it looks at the middle between the first and the last car and zooms by the straight-line gap between those two. With the cars together it sits low and close behind them, about 19 m away and 13° below the horizon with the wide lens (the long lens stands about 1.6 times as far back), and looks two car lengths up the road past them. As the gap grows it rises and pulls back, to 59 m away (wide) and 58° down at a gap of 12.5 car lengths, and by then it looks back over the pack so the last car stays in view. The view turns with the road, so the way ahead always points up the screen; it leans into a bend a little before the leader gets there, and with several cars racing it turns with the group, a moment after the leader. It follows on a spring that is loose on a tight pack and stiff on a stretched one, and when another car becomes first or last it holds for half a second and then eases over.

A car that falls 12.5 car lengths (about 54 m) behind the leader, in a straight line, is out on the spot. There is no countdown, and being off the side of the screen costs nothing. From seven tenths of that distance a badge on the car shows the metres it has left. With the **Extras** house rule on, the distance shrinks from 18 seconds into a round (`CAM.close`), so somebody has to drop out. In battle each view follows its own car and looks a little ahead of it.

At the start of a round the view sits low, straight behind the grid, as far back as the gap from the front of the grid to the back asks for. The first round starts under the gantry. Later rounds restart where the winner stopped, moved back to the nearest stretch that is straight enough (`START.straight`, `START.search`), so the cars never line up around a bend with the view standing across them.
## Tracks

The **Track** button cycles through seven hand-made tracks and Random. Every track works in classic, battle and practice, and each hand-made track keeps its own record book.

**What lies beside the road.** In the Mashed games the road is not fenced in: a car can drift off it onto sand, dirt or grass and come back, and what ends a round lies further out. These tracks do the same. A rule sets the edges (`ruleEdges` and `RULE` in `js/track.js`):
**Light and leaves.** The light works as in Bruno Simon's folio-2025 (MIT): there is no sky light and no tone curve, and a surface is its own colour times the warm light of the look where the sun reaches it and its own colour times the look's violet shade colour where it does not, with a soft turn between and the sun's cast shadows in the same mix (`MOOD` in `js/theme.js`, `TWO` and `BandLighting` in `js/scene.js`). So shade is colour, never grey or brown, and colours are drawn as they were chosen. The sun stands low (`SUN_AT` in `js/render.js`) for long shadows. Bushes and the round trees of the forest are balls of leaf cards round a solid heart: small sheets with a few leaves each, everything that is not leaf cut away, lit as one ball, cool underneath and yellow on top. A forest has round crowns only, one in three green and the others turned orange and pink, and a pine is three tiers of needle cards on solid cones (`leafBall`, `pineG`, `leafTex`, `LEAF` and `leafMat` in `js/scene.js`); they cost a few hundred triangles each and no texture.

**Leaves give way.** Groves and trees stand from about 12 m off the road's edge (`SIGHT` in `js/scene.js`; cabins keep 36 m off). Where a crown stands between the view and a car, its leaves thin out in a fine pattern round the car on the screen, as folio-2025's foliage does, so a car by or behind a tree is never lost (`PEEK` and `peekNode` in `js/scene.js`, `peekCars` in `js/render.js`). Shadows keep the whole crown.

**Things in the air.** Leaves come down around what the camera looks at, lie where they land, are taken up again by the wind after a while and fly up when a car passes close by; there are more of them where the trees are leafy, and none in a dry land, in snow or with reduced motion. Now and then a white streak of wind slides by. An earth road gives off dust in its own tone under a fast car when it is dry, and a car on the land leaves the marks of its wheels. All of it is in `AIR` and `airTick` in `js/render.js`; the leaves are one batch and cost about a tenth of a millisecond a frame.

**The car in its world.** The paint runs from bright at the roof to a darker, cooler tone at the sills (`PAINT.fade` in `js/scene.js`), head lamps and brake lights are brighter than white so they stand out bright (`LAMP` in `js/cars.js`), and on an earth road and on the land every wheel rides the bumps on its own while the body shivers with them (`BOB` in `js/render.js`).

**Frame budget.** The shadow map is 2048 pixels a side, 1024 on a phone or tablet (`QUALITY` and `LITE` in `js/scene.js`). Edges are smoothed only when the screen has fewer than two device pixels a pixel. The FPS button in the lobby, or F3, shows frames a second, the longest frame of the last half second, and the draw calls and triangles of a frame (`FPS` in `js/render.js`); the choice is remembered.

**Draw budget.** A frame with four cars on Ridge is about 300 draw calls where it was about 600, and a test holds it under 330. A wheel is one mesh and its brake another, coloured by vertex (`mergeParts` and `WHEEL_TONE` in `js/carbuild.js`); only the large shapes of a car's body are drawn as its see-through silhouette (`SIL_TRIS` in `js/cars.js`); all the clouds are one mesh; a crate and a stack of tyres are one mesh each (`oneMesh` in `js/scene.js`); and only the large parts of a car cast a shadow.

**Lens.** The game starts with Long, a 36 degree lens from farther away, as folio-2025 frames its world; the Lens button in the lobby switches to Wide, the 54 degree lens the game first had, which frames the same stretch of road at the point the view aims at (`LENSES`, `setLens` in `js/round.js`). Long is flatter and tidier, and shows less of the road far ahead. The lobby's view and the podium stand back by as much, so they frame the same with either. Each device picks its own and remembers it; who is out is decided by distance, so it does not change the rules.

**A calm picture.** The land, the rock and the road show only part of their surface pictures (`DETAIL.calm` in `js/detail.js`, tone and relief per surface), the hand-made paper, wood and grass textures are drawn faintly (`TEX` in `js/scene.js`) so the picture reads as shapes and colour first.

**Lit and shaded planes, cut stones.** A face is either in a lamp's light or out of it, with a soft band between, where plain shading would fade every slope to a different grey (`LIGHT` in `js/scene.js`, patched into three's Lambert and Phong shading). Crags are rounded lumps with smooth shading (`ROCK`, `smoothNormals`); boulders and loose stones are pale cut stones of a few flat faces, which catch the sun on one side and go violet on the other.

**Road edge into the land.** Where the rough ground beside a road meets the land, it takes the colour the land really has at that height (`landTone` in `js/scene.js`), so the edge fades out with no seam.

**Pressed grass.** A car driving over the land lays the grass flat under its wheels, and it stands up again over some seconds (`PRESS`, `grassPress`, `grassRise` in `js/scene.js`: a small repeating picture of how tall the grass may stand, read by the grass field's shader).

**Flowers.** Clusters of flowers stand in the grass beside the road, each cluster one colour, all of them one mesh (`FLOWERS`, `flowerG` in `js/scene.js`); none in the desert or the snow.

**Cabins as one mesh.** A cabin is one mesh coloured by vertex plus one for its two windows (`bakeMeshes` in `js/scene.js`), which takes about 14 draws per cabin out of a frame; loose stones no longer cast a shadow of their own.

**Three.js r187 on WebGPU.** The game is drawn with three's `WebGPURenderer` (`js/three.js` is three's WebGPU build): WebGPU where the browser has it, WebGL 2 where not (`?gl=1` in the address forces that, to compare). A browser with neither gets a plain message. Everything that shades a surface is a node material written in TSL, three's shading language. A short block keeps what the game's numbers were tuned on: its own colour handling (`THREE.ColorManagement.enabled=false` in `js/core.js`), lamps a factor pi brighter (on the lamps themselves, `js/core.js`), spot lamps that fade evenly to their range and the light band `LIGHT` (`BandLighting` in `js/scene.js`), and the end of every material in the order the colours were chosen on: tone curve, sRGB curve, then the haze (`setupOutput` in `js/scene.js`, with the renderer's own curves off). The pieces: the surface detail of land, road and rock (`detailCoat` in `js/detail.js`), the grass field with its wind and pressed tracks (`grassNodeMat`), the sway of trees and leaves (`swayNode`), the water with its shore, foam and ice (`waterCoat`), the gloss of car paint and glass (`glossCoat`), the car silhouettes, stars and snow, which are small squares because WebGPU has no points wider than a pixel (`dots` in `js/theme.js`), and the pixel pass (`fsNodeMat` in `js/render.js`). Tests hold a plain lit sheet and the lobby's view to the shades the game was tuned on.

**Open land.** A race has no rails and no banks of rock. Where the track has land beside it (a `l` side) or had a wall (a `w` side), a car can drive off the road and on over the ground itself, which is the land as it is drawn (`OPEN` in `js/scene.js`, `landY`, `landUnder`). On the land a car keeps half its top speed, so leaving the road never pays, and it lies the way the ground does. A slope steeper than about 37 degrees stops it like a wall, trees, rocks, crags and cabins stop it and dent it, and a cactus or a bush bursts. What ends a round for a car is unchanged: being left behind off the screen first of all, and falling. A drop of more than a metre is a fall, so a cliff, the side of a bridge or of a raised road, and water all put a car out. A car that reaches another stretch of road over the land is on that stretch from then on, as after a drop. Battle arenas keep their walls. Where the rest of this text speaks of a rail, a wall or a bank of rock beside the road, that now holds for battle arenas only; the start fence is still there for the first seconds of a knockout round.

- **Land.** Along the road lies a strip of rough ground 12 m wide (`VERGE`), in the colour of the bare earth of the look. A car keeps four fifths of its top speed there and has less grip (`FEEL.rough`, `FEEL.roughGrip`), and its wheels kick up dust. The strip ends at a low bank of rock that holds a car like a wall.
- **Shore.** On the **outside of every bend** tighter than 80 m, from 8 m ahead of the bend to 25 m past it, the same strip ends in a drop: the glowing rim and the grit are at its far edge, and that is where a car teeters and falls.
- **Where there is no room** for the strip, because another stretch of road runs through it or right behind it, the side gets a rail in place of land and a drop right at the road in place of shore. A ridge above a lower stretch of road keeps its rail, unless the track means the drop there to be a short cut, and a bridge has rails.

**Battle** is the game of knocking each other off the road, so there every shore is built as a drop right at the road, with no rough ground before it (`ARENA` in `js/road.js`); the land along the road stays. The track is built again when the mode changes.

A recipe can still set a side by hand, and that is how Ridge and Switchback open their drops, how Leap keeps its canyon open under the jump, how three pinch points on straights get a drop at the road, and how Frost Pier keeps its open jetties. On the hand-made tracks other than Frost Pier about four fifths of all edges have rough ground beside them (a quarter of those end in a drop), a tenth are a rail and a tenth or less are a drop right at the road.

**Tyre stacks** stand along the drops the rule lays, about 1.7 m in from the drop (so out on the rough ground of a shore), one every 30 m or so (`CLUTTER` in `js/game.js`). A car that slides into one is caught and the stack is shoved off the road; it stands there again the next round. They also show where the edge is. None stand on an edge a recipe opens by hand, and a time trial has none.

- **Classic** is the hand-made figure-8. The road climbs onto a railed bridge where it crosses itself, dips through the far bend, throws you over a hump and then runs underneath the bridge, and sweeps high around the last loop home.
- **Ridge** is a hand-made track built around height. A long ridge high above the lake curls down through a hairpin, passes under its own bridge and comes back low, right beside the ridge. The ridge's inner edge has no fence: steer off it and you drop onto the low road and skip the curl. Miss the low road and you fall like anywhere else.
- **Corkscrew** is one endless left-hander. A long climbing sweep round the outside, railed but for a narrow stretch that is open to the valley, leads over a bridge into a tight curl that spirals down underneath it with the drop on its outside, then a low run home.
- **Pretzel** has three lobes in a row and two bridges. You go up over the right-hand bridge, round the right lobe and under it, through the middle, under the left-hand bridge, and climb the left lobe to cross over it. Lots of up and down; the bridges and the long runs between them are railed, and the outside of each lobe is open.
- **Leap** climbs to a high mesa that ends in a hump, right where the road ducks down into a narrow canyon bend with a rail on its inside only. Brake and take the bend, or hit the hump at top speed and fly across the canyon onto the low road on the far side, which skips about a fifth of the lap. The jump comes down across the low road, which is railed there and catches the slide. Anything much slower than top speed drops into the canyon.
- **Switchback** climbs the outside and then zigzags down a hillside through two hairpins. Just before each hairpin the next terrace runs right below the open edge: drop onto it to skip the hairpin, or miss it and fall to the valley.
- **Frost Pier** is an icy harbour lap on a solid quay just above the sea, laid out after what makes the Mashed games' icy dock tracks race the way they do, with its own layout. The **north jetty** (the grid) is a long straight with no fences and open water both sides, narrowed halfway by a net shed: a nudge there is a swim. The **snow fan** is a short kink onto a wide right-hander, ice going in and packed snow after, with the sea on its outside and rough ground inside, where the pack slides wide and the last car falls behind. The **timber yard** is a walled S on packed snow between the log stacks, then an icy ramp up to a **timber bridge** over the north jetty. The **breakwater** brings you down onto a narrower open road back south, and the walled **boathouse hairpin** puts you back on the jetty. About two thirds of the road is ice, the rest packed snow (see [Surfaces](#surfaces)). It looks its part with the Winter look.
- **Random** generates a new figure-8 for every match from a seed shown in the lobby; **New track** re-rolls it. Every random track gets rolling hills. Where it crosses itself there is usually a bridge and sometimes a flat crossroads, and about half of them get a hump. When two stretches happen to run side by side at different heights, that is a drop like the one on Ridge. About three seeds in ten give a **low track** instead: flat, at sea level on a solid quay like Frost Pier, with a level crossroads. The edges of both kinds follow the rule above; a low track has land in place of the drop on about half of its tight bends, and along a straight now and then.

How height works:

- Hills pull on the car: you lose speed climbing and gain it going down (`FEEL.hill`).
- A hump or any sharp crest throws a fast car into the air. In the air you steer only a little.
- A car that leaves the road falls, and lands on any road below it on the way down (a lower stretch beside a ridge, or the road under a bridge). Only a car that reaches the ground or the water is out, and that includes one thrown over a rail onto the land beside the road.
- Bridges have fences, so you cannot simply turn off them, but a blast or a ramp can still throw you over.
- Laps and the leader follow the road you land on. A drop that skips ahead counts as a short cut. A drop that would skip more than 35% of a lap (`SKIP`) counts as dropping back a lap instead, and that lap sets no lap record, so falling off a bridge onto the road below never pays.

Track recipes are lists of control points `[x, z, half-width, (unused), height, hump, edges]`. `edges` is optional and says what is beside the road on the left and the right of the way the lap runs: `o` a drop right at the road, `w` a wall, `l` land (a strip of rough ground `VERGE` (12) wide, then a bank of rock), `s` shore (the same strip, then a drop), `-` whatever the rule gives. `'ol'` is open on the left and land on the right, `'-o'` leaves the left to the rule and opens the right; without it the rule sets both sides. The fourth number was a rail switch before the rule and is no longer read. A track can also have a row in `META` in `js/track.js`: `sea` puts the water at that height, which makes it a track just above the sea; `solid` marks such a track and goes to guests with it (every road lies on the land now, so it no longer changes how the road is drawn). See `CLASSIC`, `RIDGE` and the others there; add a new one to `TRACKS` and `TRACKNAME` and it shows up in the lobby and the records screen. Where the loop crosses itself, `shapeHeights` evens nearly level arms into a flat crossroads, or lifts the higher arm and sinks the lower one until the bridge clears the road below by `CLEAR` (8). `analyzeLoop` rejects stretches that are too close without enough height between them, roads steeper than 0.4, and bends that are too tight.

### Surfaces

What the road is made of is its own layer, apart from the track's shape and the look. `SURFACES` in `js/core.js` has a row per surface, each number a share of the car's own value on a dry road:

| Surface | Grip | Pull | Braking | Top speed |
| --- | --- | --- | --- | --- |
| Dry | 1 | 1 | 1 | 1 |
| Wet | 0.7 | 0.92 | 0.78 | 0.97 |
| Snow | 0.8 | 0.95 | 0.8 | 1 |
| Ice | 0.5 | 1 | 0.55 | 1 |

Grip is how fast a sideways slide dies, so it also sets how far a shove carries.

Snow and ice play as they do in the Mashed games (read from the rebuilt game code, MFL-recomp): a car keeps its top speed and hardly slows when it coasts, but it is hard to point. Three more numbers do that. `fall`: the grip gives way as the slide grows with speed, so a slide at speed runs away while a slow one is caught (down to `floor` of the grip). `mu`: the most a tyre can pull sideways, so a car cannot turn hard at speed on ice however it steers. `point` (ice only): the pull under throttle is cut to cos⁸ of the angle between where the nose points and where the car is going, never below half, so a sliding car cannot drive itself straight. `roll`: a coasting car on ice keeps most of its speed. CPU cars get milder ice (the `cpu` row), as the Mashed games give theirs, so they stay on the road. `node tools/icecheck.js` prints how each surface drives for a person and for a CPU car.

A track names its surface in `META` in `js/track.js` (`surface:'ice'` on Frost Pier; dry when not given), and a stretch can name its own (the eighth field of a control point, for example packed snow in one bend of an icy track). The weather can make every stretch slicker (rain wet, ice icy). `surfAt(i)` is what the road is made of at sample `i`, `botSurfAt(i)` what a CPU car drives on there; the road is drawn dark when dry or wet, white on snow and pale blue on ice. CPU drivers plan from the surface stretch by stretch: earlier braking, and corner speeds that keep the slide small.

## Tuning

All tuning numbers live in four tables in `js/core.js`:

- `SPECS`: one row per car (top speed, acceleration, grip, drift grip, mass, boost length, collider size). `EVEN`: the one row everybody drives on where the Mashed rules are in force.
- `TURBO`, `DRAFT`, `STEER`: the turbo start, the slipstream and the help for a car left behind, and how classic steering builds up.
- `FEEL`: shared settings (steering response, weight transfer, tyre grip limit, drift-boost timing, collision bounce, how long a hit loosens grip, how hard hills pull).
- `TEETER`: the open edge: how far past it a car can hang, how fast it tips, what hanging costs in speed, and how much slower an assisted car tips.
- `START`: the start of a classic round: grid row spacing and stagger, and how long and how far the start fence stands.
- `CAM`: the shared view's rule: zoom per car length of gap between first and last, the lowest zoom, the angle, how far it looks ahead, the spring it follows on, how the view turns with the road (`turn`, set `on:false` for a view with north always at the top), and from what share of the out distance the falling-behind badge shows.

`node tools/startcheck.js` checks the start of classic rounds. It plays classic rounds in headless Chromium on every track with four hard CPU drivers, four normal ones, and a mixed field (a beginner and an average driver on the persona driver model, plus two normal CPUs; on the grid half of the beginner's starts and a quarter of the average driver's bog down and 5% and 35% are turbo starts, which is an assumption and not playtest data), and for every car that goes out it records when, how, and whether a car or a weapon touched it just before. It prints the share of knock-outs in the first 6 seconds per track. Options: `--rounds 100`, `--tracks classic,leap`, `--scen cpu,normal,mixed`, `--early 6`, `--json file`, and `--start '{"fence":0}'` to try other `START` numbers. 100 rounds per track and field take about two and a half minutes.

`node tools/balance.js` checks car balance, with the Extras house rule on so each car is on its own row. It runs CPU-only races in headless Chromium (Playwright needed, as for the tests) on every hand-made track and a random one, and prints per car and track: the solo lap time, the share of Classic rounds won with one car of each type on the grid (25% is even), and knock-offs scored and crashes per Battle match. Options: `--level easy|normal|hard`, `--rounds 120`, `--battles 10`, `--tracks classic,leap`, `--only lap,win,battle`, and `--specs '{"dart":{"maxV":44}}'` or `--feel '{"hill":.5}'` to try new numbers without editing the file. A full run takes about three minutes.

`node tools/kocheck.js` checks what decides classic rounds. It plays classic matches in headless Chromium on every track with four normal CPU drivers (`normal`), four hard ones (`hard`) or two simulated people and two normal CPUs (`mixed`, the persona model of `startcheck.js`), and prints per track: the share of knock-outs a weapon decided, how many cars fell, landed in the water or were left behind, the average round, and rounds and minutes per match; then the share by weapon, how many cars each weapon hit and how often each item was used per round. A knock-out counts as a weapon's when that weapon hit the car (or a Flash dazzled it) in the 2.5 seconds (`KO.window`) before the car started to fall or first fell far enough behind for its badge to show (`koCause` in `js/items.js`). Options: `--rounds 30`, `--tracks classic,ridge`, `--scen normal,mixed`, `--json file`, and `--set '{"WPN":{"pow":1.5},"STRIKE":{"reload":4}}'` to patch any tuning table for a run. 25 rounds per track and field take about a minute.

## Persona play sessions

`node tools/persona-play.js [outDir] [--only 01-maya,05-sofia]` plays the game in headless Chromium as the simulated players in `tools/personas.json`: each one sets a device (screen size, touch, pixel ratio), how they join (a key, a tap, a gamepad), the mode, track, theme and CPU level, and a simple driver model for their car (a skill level, how quickly they follow the line, how much they wander, whether they drift, how they use items). It saves screenshots of the lobby, the countdown, the race, the first item, the first knock-out and the end, plus a `log.json` per persona with rounds, deaths and their causes, items and what the lobby looked like on that device. It is a design review aid, not playtest data: the driver model is the CPU driver with human-like noise.

## Look

The picture starts crisp and smooth: as sharp as the screen, with smoothed edges. The **Pixels** slider in the corner turns it into a pixel look: moved left from the top, the view is drawn small and blown up with hard pixels, ordered dithering and reduced colours, from 720 rows of pixels (fine) down to 180 (chunky). The choice is kept (`PXROWS` in `js/render.js`). The car preview in the lobby follows it.

The finish is folio-2025's (`GLOW` and `BLUR` in `js/render.js`). The picture is kept in half floats, so whatever is brighter than white (a street lamp's bulb, lit windows, the fire of an explosion) keeps that and glows softly through three's bloom, with fewer steps of it on a phone. In the sharp picture the top and bottom are a little out of focus, as in a photo of a model; a phone and the pixel look go without that blur. The haze runs from one colour in the top left corner to another across the picture, the sky is drawn in it, and in a race it starts part of the way from the nearest ground the view shows to the farthest (`HAZE` in `js/render.js`, `hazeColor` in `js/scene.js`, `MOOD` in `js/theme.js`), so the top of the picture always fades into it while the cars stay clear.

Shadows come from one shadow map that covers what the view shows: 2048 pixels on a computer and 1024 on phones and tablets. It moves in whole shadow-map pixels and resizes in steps, so shadow edges do not crawl while the camera follows the cars, and its edges are softened by about the same width whatever it covers (`SOFT` in `js/render.js`). Cars take shadows (from trees, bridges and each other) and rocks cast them.

Every open edge is marked the same way in every scenery: a hot orange line runs along the rim and down the side of the deck in ragged drips, and a strip of loose grit lies on the last 2 m of road. The grit is not only paint: a car on it loses speed a little faster (`RIM` in `js/core.js`), so the edge is felt before it is crossed. The wheels also kick dust off it, and off the rough land beside the road: the colour of the bare earth of the look, white in the snow, and none at a crawl, on a wet road (which throws spray) or on ice. Walls, land edges, bridges and crossroads have neither.

A car hidden under a bridge deck (or behind anything else) shows through it as a see-through silhouette in its player colour, so you never lose your car under a bridge. The silhouette is drawn with the depth test reversed and a stencil mask, so it only appears where the car itself cannot be seen. Boosting cars trail white speed lines, the countdown numbers bounce in (3 red, 2 yellow, 1 blue, GO green), and the knock-off that wins a round plays in slow motion for about a second. Slow motion only changes how much game time each drawn frame covers: the game still runs in fixed steps, so round times, lap times and records are untouched, and a network guest slows its own drawing when it sees the round end.

With the system's *reduce motion* setting on, the camera does not shake, boosting cars leave no speed lines, the countdown numbers do not bounce, the knockout call-out appears in place instead of flying in, and the trees and the cloud shade stand still.

**One typeface.** Every title, button, label, number and line of text is set in Barlow (`--face` in `style.css`, `FACE` in `js/core.js` for text drawn on a canvas: the numbers on the cars, the call-outs over them, the podium). Its figures all have one width, so a clock or a score does not wobble while it counts. To try another face, change those two names and the font link in `index.html`; pick one with tabular figures.

**The knockout call-out.** When a car is out, three lines are thrown across the bottom of the screen for a second and a half: who sent it off ("Blue takes out", in Blue's colour) or just "Out!", the name of the car in its own colour, and how it went: left behind, off the edge, or out of lives in a battle. A second knockout takes the place of the first. A car is credited the way the records credit a knock-off: it hit the other one in the three and a half seconds before that one went over the edge (`koCall` in `js/game.js`).

**The world moves.** The crowns of the trees lean to and fro in the wind, each in its own time and more in the rain; a cactus stands stiff. By day in dry weather, wide soft patches of shade drift over the land as clouds pass the sun, and dim the road and the cars with it (`SWAY` and `SHADE` in `js/scene.js`). A patch is a flat sheet drawn over what it covers on the screen, not a real shadow, which is cheap and reads the same from above.

Smoke, dust and debris are small balls drawn as one batch (`puff` in `js/props.js`, 320 at the most), lit by the sun and the sky like everything else and, at night, by the headlights they drift through. Smoke and dust fade toward the colour of the haze as they age; debris keeps its colour.

The road, the land and the rock have a surface you can see close up: stones, pits and the odd crack in the asphalt, grass as thousands of short blades over fresher and drier patches, wind ripples in the desert sand, soft drifts in the snow, and layered, fractured rock on cliffs, terrace steps and boulders. All of it is worked out in code when the game starts (`js/detail.js`), five small pictures and no image files, and laid on by where a point is in the world, so it tints each look's own colours. Each picture also says which way the surface slopes at every spot, so stones, blades, ripples and layers catch the sun, and how much a spot shines; a wet or an icy road shines more. Painted lines, curbs and wooden trim keep their flat colour. The numbers are in `DETAIL`.

The cars carry small parts too: wipers, bonnet and boot shut lines, number plates on the bumpers (they come off with them), an aerial. Their glass mirrors the sky of the look, far more than the paint does, so a windscreen seen from above is a piece of sky (`GLASS` in `js/carbuild.js`).

The road is an earth road, by the scenery (`road` on a row of `THEMES` in `js/theme.js`, `ROADS` in `js/road.js`): gravel in the valley, the forest and the mountains, packed dirt in the desert. It has no painted lines. Across its width it is pale at the edges, dark in the two ruts the wheels have worn and paler again on the crown between them (`RUT`), and it runs out in a worn shoulder that fades into the rough ground beside it, which turns to grass further out. Red and white curbs are only in corners that have a drop beside them (`BEND`), a wall is a ragged ridge of rock, and the sides of the road are rock and earth. When it snows the road looks like blue ice with cracks in it; that is only its look, the grip is that of a dry road, and the Ice weather is still the one that is slippery. A look that names no `road` gets the asphalt with its dashes, curbs and wooden rails. Earth roads cost a few more triangles per metre of road and nothing else.

The water shows how deep it is (`SEA` in `js/scene.js`): over the shallows it has the colour of the bed, then it turns teal and a dark sea green where it is deep. A white line of foam lies where it meets the land, a few wavy rings of ripples run in to the shore, and when it snows plates of ice lie along the shore and drift loose further out. It is drawn from one small picture of the depth, so nothing is see-through and it costs two texture reads per pixel. A shadow on the water is only half as deep as on land (`shadeFloor`), so it stays water-coloured, and anything standing in the water (a rock, a tree, a car) has a thin white line at the water's level, as in folio-2025 (`WATERLINE` in `js/scene.js`).

Grass stands on the land as a field of single blades (`GRASS` in `js/scene.js`). The field is a square that moves with the view: a blade that leaves it on one side comes back in on the other, so about 60,000 blades (30,000 on a phone) cover whatever land is in sight. Each blade stands on the land under it and has its colour, a little darker at the foot and lighter at the tip, where it also turns a little yellow in the light (`GRASS.sun`), and bends in the wind. As in folio-2025, a blade stands in its own shade at the foot, fading to none at the tip, and the ground under grass is in the shade as far as grass stands on it (`GRASS.feet` and `GRASS.floor`, through a material's `shadeNode` in `BandLighting`), so a field is dark at the root and gold at the tips. None grow where the land is not green or olive (sand, rock, snow, the desert), on the road and its rough ground, or in the water, and the lobby's wide view has none. The graphics card places them from three small pictures (the land's height, its colour, and where the road is), so the field is one draw call of one triangle per blade.

A dry land has its own small things (`DRY` in `js/scene.js`): clumps of round barrel cactus, some with a pink flower, grey-green shrubs, and outcrops of flat slabs of rock lying on one another, past the rough ground beside the road. They are scenery only for now: nothing collides with them.

Rock stands out of the land (`CRAGS` in `js/scene.js`): clusters of crags beside the road, one big one with smaller ones round its foot, never on the verge; small mountains further back, which are mesas in the desert and carry snow in the mountain scenery, and which stay low enough for their distance that none stands between the view and the cars; and a skyline of far mountains in the colour of the haze. How many and how tall is set per scenery (`dress` in `js/theme.js`). The daylight is warm and comes in lower, so things throw longer shadows; the Glow look adds a little more warmth and darker corners.

Tufts of grass and loose stones lie on the land beside the road, thickest close to it (`LITTER` in `js/scene.js`): few tufts in the desert and none in the snow.

## Looks: scenery, time and weather

Any track, hand-made or random, can be played in any look. A look is three choices, each on its own button in the lobby:

- **Scenery**: Valley, Forest, Mountain or Desert.
- **Time**: Day or Night.
- **Weather**: Clear, Rain, Snow or Ice.

A scenery can rule out a kind of weather (`weather` in its row of `SCENERY`): it never snows or freezes in the Desert. Scenery, time and snow change the look only. **Rain makes the road wet** (see [Surfaces](#surfaces)): less grip, longer braking, and CPU drivers slow down for it. **Ice** is the snow look on a frozen road: every stretch of every track plays as ice. A track or stretch that is already slicker than the weather, like the ice on Frost Pier, stays as it is.

In the code a look is `'scenery/time/weather'` (`js/theme.js`). `THEMES` holds the hand-made colour rows, `SCENERY` says which row a scenery uses by day, at night and in snow, and anything it has no row for is worked out from its day row (`nightLook`, `rainLook`, `snowLook`). The three looks from before the split keep their short names (`day`, `night`, `winter`), so saved choices carry over. A first visit is the Valley by day. The game used to have two indoor sceneries, the Playroom and the Wooden Playset; a saved choice of either loads as the Valley by day.

- **Valley** by day is the original warm meadow.
- **Forest** is rolling dark-green ground with many more groves, pines mixed with round-crowned trees, and earth-brown terraces.
- **Mountain** has tall grey peaks with snow on top close around the track, boulders, a few pines and a clear lake. Where a track runs into the mountains they open into a pass.
- **Desert** is sand dunes, flat-topped red mesas, cactus and sandstone rocks, with a dry wash where the river would be. There is no water to fall into unless the track brings its own sea (Frost Pier does).
Each scenery names its shape of land (`terrain`, a row of `TERRAINS` in `js/scene.js`: how much the floor rolls, how deep the river is cut, where the rim of hills starts, how tall it gets and the height of a terrace), its terrace colours (`strata`) and what stands on it (`dress`: cabins, groves, trees, rocks, leafy trees or cactus). **The road lies on the land.** `shapeGround` shapes the land to each track (`RAISE` and `CLIFF` in `js/scene.js`). Beside a rail, a wall or a land edge the ground comes up to the road, 0.6 m under it, stays level for 12 m and eases back to the lie of the land over the next 70. Beside an open edge it does not: there it is a cliff, with the ground at least 10 m below the road, and where the scenery has water the foot of the cliff is under it for 60 m out. So from above, land next to the road means a rail and water next to it means a drop; the desert is dry and shows a canyon wall and floor instead. The half of the road toward an open edge stands out over the drop on a rock face. Land lifted to one stretch never comes up through another, so the road under a bridge stays clear, and only a bridge stands on legs. The low land between is 4 to 5 m deeper than it was, which turns the old valley floor into a lake with a few islands. Further out the hills rise as before, and near the road they are still held below it, so tall ones open into a pass. Trees and cabins keep 30 m clear of the road, so none stands between the low view and the cars. A car that goes over an open edge falls as far as it always did.

- **Night** has a dark blue sky with stars and a moon, street lamps with pools of light on the road, and working car lights: each car throws a headlight beam ahead and its tail lights flare red when it brakes, so you can see who is slowing down in the dark.
- **Rain** has a grey sky and flat light, falling rain you can hear, a darker wet road and spray off the rear wheels.
- **Snow** has snow on the ground and on the pines, snow banks behind the rails, ice floes on the water and falling snow.
The host's theme is used by everyone in a network game; a guest's own choice comes back when they leave. Add a theme by adding a row to `THEMES` in `js/theme.js`.

## Sound

Everything you hear is made in the browser with WebAudio; there are no audio files. Each car has an engine that rises with speed and a tyre squeal when it slides. Each car type has its own pitch and its own uneven beat (lumpiest for the Hauler), each seat is tuned a few cents apart so two cars of a kind do not sound as one, and lifting off at high revs pops in the exhaust (`ENGINE` in `js/audio.js`). Everything but the music has a little room around it (`REVERB`). Picking up and using every power-up, hits, rail scrapes, landings, falls, wrecks, splashes, mines, the countdown, round wins and the match win all have their own sound, and a short four-bar music loop plays in the lobby (bass, chords, hats) and fills out with drums and a lead during a race.

The **Sound** button (bottom right) cycles **on**, **no music** and **off**, and the choice is remembered. Browsers only allow sound after a click or key press, so the game stays silent until the first one.

Who hears what: in classic every car is heard from the shared camera, panned left or right by where it is on screen. In split-screen battle each view listens around its own car and leans toward its side of the screen. This device's own players are louder than CPU cars and players on other devices. In network play every device makes its own sound from what the host sends, so a guest hears the same race as the host, mixed for its own players.

## CPU drivers

CPU drivers read everything from the track data, so they handle hand-made and random tracks alike. When a track is built, `makePlan` in `js/bots.js` works out:

- a racing line that cuts the bends as far as the road allows, staying further from an open edge than from a wall, side by side: most bends have a rail on the inside and a drop on the outside;
- for each car type and level, the fastest speed through every bend (from the car's turn rate), braking early enough for the next one, uphill or downhill;
- crests: for each one, the fastest speed whose jump still lands on the road ahead, so CPU cars fly over humps on straights but not into bends;
- bends worth drifting through (long, tight, walled in or with room outside), where they slide in and come out with a drift boost;
- drops off an open edge onto a lower road that cut a corner without skipping too much of a lap. On Ridge they sometimes take the drop flat out; on Switchback, where the terrace below runs back the other way, they slow down, turn off the edge and swing round on landing;
- jumps that cut a corner: a crest that, taken flat out with the wheel held straight, flies the car onto a road further round (the Leap canyon). The plan simulates the flight the way the physics does and works out the slowest speed that still makes it; a hard CPU car sometimes goes for it and brakes for the bend instead when it is not fast enough.

While racing they steer around slower cars, crates and dropped hazards, and ram rivals toward an open edge in classic and battle (never in practice). With empty hands they move over for the pickup in the row ahead that takes the least change of line, leaving the ones out by an open edge. They use weapons when they help: the Grapple when someone is a fair way ahead on the road, the Scattergun when a rival is beside them (best beside an open edge), the Rattler in bursts when its sight locks on, a mortar shell at the car ahead, a shield when a missile or a mortar is coming. What goes out of the back, a mine, oil or a barrel, waits for a rival close behind and a bend to catch it in. They tap or hold the item key as a person would, with a pause between shots, so they never empty their hands in one go. They also steer out of a mortar's landing ring. A sharp driver keeps a Folded spring to bounce back after sliding off.

In battle they hunt. Each CPU car picks the nearest rival along the road (a person a little sooner than another CPU car), runs it down when it is ahead and eases off to let it come when it is behind (`BATTLE_WAIT`), then rams it once it is close. Two cars that pick each other always meet, so the field bunches up instead of spreading round the track.

The lobby's CPU button sets the level for every CPU car (`lr2-cpu` in localStorage): easy drives slower and a little sloppy, never drifts or rams and eases off when it is far ahead of every person; hard drives the full plan. Tune the levels in `BOTLEVEL`.

## Code layout

There is no build step. `index.html` holds the page markup and loads `style.css`, Three.js (`js/three.js`: r187 from npm, built into one plain script by `npm run three` and committed, with three's bloom from its examples added as `THREE.bloom`, because Three.js itself ships only as modules now), and then the files in `js/` as plain scripts, in this order:

| File | What is in it |
|---|---|
| `js/core.js` | Constants, `SPECS` (car table), `FEEL` (shared handling), `CAM` (camera), `clamp`, `mulberry` (seeded random), `store` (localStorage) |
| `js/scene.js` | Renderer, scene, lights, paper textures and materials, the meadow, river and scenery around the track, `groundAt` |
| `js/track.js` | Track recipes (`CLASSIC`, `RIDGE`, `TRACKS`), `sampleLoop`, `shapeHeights`, `analyzeLoop`, `randomTrack` |
| `js/road.js` | The current track (`N`, `PX`, `PZ`, `PY`, `TX`, `TZ`, `NX`, `NZ`, `HW`, `RAIL`, `EL`, `ER`, `SAFE`, `CROSS`, `CROSSINGS`, `BRIDGE`), `buildTrack` (road mesh, rails, the legs of a bridge), and road queries (`nearest`, `surfY`, `slopeAt`, `deckAt`, `baseY`, `edgeOf`, `extOf`, `barrierAt`), and `buildEdges` (land strips, barriers, quay walls) |
| `js/blueprints.js` | Car blueprints: body, cabin, wheels, suspension and parts for each car |
| `js/carbuild.js` | Builds the cars from their blueprints, and picks each part's material for the theme |
| `js/cars.js` | Car meshes, wreck flames, dents, and the lobby car previews |
| `js/props.js` | Meshes for pickups, weapons and hazards, particles, tyre marks |
| `js/theme.js` | Track themes (`THEMES`): sky, fog, lights and scenery colours, night car lights and lamps, snow |
| `js/input.js` | Keyboard layouts (`KB`), key binding, gamepads, touch, steering styles, `readInput` (drive, drift, item and drop) |
| `js/game.js` | Game state, the lobby, modes and track choice, the help dialog, the weapon table (`ITEMS`) |
| `js/cup.js` | Grand Prix: the cups (`CUPS`), round scoring (`cupAward`), the points table, the podium and its camera |
| `js/trial.js` | Time trial: ghosts (`lr2-ghosts`), lap and split timing (`trialRules`, `trialLap`), the ghost car (`ghostSync`) |
| `js/records.js` | Records, achievements and totals (`STATS_STORE`) |
| `js/net.js` | Effects (`emit`, which the host plays and passes on) and network play (`NETCFG`, pairing, hosting, joining, messages) |
| `js/bots.js` | CPU drivers: the difficulty levels (`BOTLEVEL`, the lobby's CPU button), the plan worked out from the track data (`makePlan`: racing line, corner speeds, crests, drift bends, ridge shortcuts), and driving and power-up choices (`botInput`, `botWantsItem`) |
| `js/physics.js` | `drive`, `collide`, `track` (moving, falling and landing), `trackProg` (laps) |
| `js/items.js` | Weapons and gadgets: the pickup rows (`GEM`, `rollPickup`), ammo and the item key (`useItem` on a press, `heldItems` while held, `releaseItem` on letting go, `dropItem`), and updating rounds, missiles, mortar shells, oil and mines (`blast` is the shared explosion; it is drawn by `boom` in `js/props.js`: a ball of fire with a brighter heart, a black mark left on the ground, clods of earth and smoke) |
| `js/round.js` | Round flow: the classic camera, eliminations, respawns, `update` (one fixed step) |
| `js/battle.js` | Battle scoring and one view per player |
| `js/render.js` | Drawing: syncing meshes, tags and badges, the pixel filter, the frame loop |
| `js/audio.js` | Sound: engines, tyre squeal, effect sounds, stings and the music loop (`audioTick`, `sfx`, `hear`), and the Sound button |
| `js/main.js` | Start-up, and the test hook `window.__game` |

Things to know when you change the code:

- The files share one global scope. Every top-level `const`, `let` and `function` in one file can be used by the files after it, and by any file once the game is running. There are no imports.
- Order matters only for code that runs while the page loads. A file may call a function from a later file inside a function body (it runs later), but not at its own top level. Add a new file by adding a `<script src="js/...">` line to `index.html` in the right place; `server.js` serves any `js/<name>.js` (lower-case letters, digits and dashes).
- Top-level names should not clash with browser globals. `CSS` and `origin` already shadow `window.CSS` and `window.origin`, so use `window.CSS` if you ever need the browser one.
- `js/core.js` and `js/track.js` must not touch the page or the renderer while they load, because the track tests load them in Node.

### Single file

`npm run bundle` writes `dist/ledge-rush.html`, one file with `style.css` and every script pasted inline in the same order. Use it for hosts that take a single HTML file, such as a claude.ai Artifact. It plays exactly the same; a test checks that. The files in the repository are what you edit; the bundle is only an export and is not committed.

## Tests

```sh
npm install
npm test
```

The test files run one at a time (`--test-concurrency=1`, Node 20.10 or newer), because the network checks keep several live browser pages busy and would slow the timing-sensitive checks next to them.

`test/tracks.test.js` runs in Node with no browser. It checks that `analyzeLoop` passes for every hand-made track and for 38 random seeds; that each hand-made track keeps the bridges, drops and humps it was designed around, starts on a gentle stretch clear of crossings and has no drop off an open edge that skips close to `SKIP` from 1 to 99999, that no stretch is steeper than 0.4, that bridges clear the road below, that random starts sit away from crossings, and that a seed (or a recipe sent over the network) always rebuilds the same track, edges included, that the edges follow the rule on every hand-made track and every seed (a rail along the straights and inside the bends, an open drop on the outside of a bend, a rail on a ridge above a lower road unless the recipe opens it), and that the generator makes both high tracks and low sea-level ones, with walls on one or both sides and land that no other stretch of road runs through.

`test/game.test.js` runs the game in headless Chromium through Playwright, which is not a dependency of the game. Install it once with `npm i --no-save playwright && npx playwright install chromium`; without it these checks are skipped. They start `server.js`, also open `index.html` as a local file and as the single-file bundle, and serve Three.js from the `three` npm package so no internet is needed. `Math.random` is seeded and the frame loop is held, so every run is the same. They check:

- the page loads with no errors each way, and the server serves the game files and nothing else;
- every car nears but never passes its top speed on the level and brakes to a stop, hills pull, a head-on hit keeps momentum and moves the lighter car more, rails hold, a wet road is slower and slicker than dry while snow and ice keep the top speed and pull but let a shove slide further, hardly slow a coasting car and cut the pull of a sliding car, CPU cars get milder ice and plan slower for it, the ice weather freezes every track and a stretch can name its own surface, open edges drop you to the ground, on Frost Pier the land beside the road slows a car and its barrier holds it while the pier still drops into the sea, bridges and the road under them each keep their car, a drop off Ridge or Switchback lands on the road below and counts as a short cut, the Leap hump clears the canyon at top speed (and the car stays on the low road after landing) and not at 30, and a drop that skips too much of a lap costs a lap;
- the four cars have the proportions of real cars, wheels inside their arches, a collider of three circles that fits the body, parts that can come off and paint that mirrors the sky of the look; a battered engine smokes, a hard hit knocks the loose part off the end it landed on and a fresh car is whole again;
- a car takes over two seconds to get up to speed, a bump shoves it at about 6% of top speed, and a blast in a race throws it half as far as one in a battle, as high, with no push toward a drop;
- classic, grand prix and practice put everyone in the same car while Extras, battle and a time trial give each car its own row and the drift boost; car against car gives back half the closing speed plus a fixed shove, alike for both where they weigh the same;
- the start: gas pressed just before GO is a turbo start, held too long the engine bogs down, both are called out over the car, the back of a four-car grid is shoved harder, harder CPU drivers get more turbo starts and a time trial has neither;
- straight behind another car within six car lengths a car has less drag and runs past its top speed, not beside it, ahead of it or behind a parked car; a car left behind early in a round with three or more racing has half its drag;
- classic steering builds up while it is held on a key or a stick and is at full lock at once with the brake down, gas and brake together are the handbrake (so is the drift key) and turn the car 1.5 times as fast, and point-the-way and CPU drivers steer as before;
- smoke, dust and debris are one batch that the light of the scene falls on, smoke and dust thin out into the haze as they age and debris keeps its colour; wheels kick dust off the grit in the colour of the land, white in the snow, none on the road, at a crawl, in the wet or on ice; the Glow look adds grain, a far haze in the colour of the horizon, corners that darken with speed and drops on the lens in the rain, and reduced motion keeps all of it still;
- the page is set in one typeface with figures of one width; a knockout throws its three-line call-out with who did it, the car and how it went, to every device, and clears by itself;
- the light is two-toned (the light colour where the sun lands, the shade colour where it does not), a material can stand in its own shade (grass) or lift it (water), a thing at the level of the water is white, and the haze runs across the picture from its first colour in the top left corner;
- the finish: the picture is kept in half floats, a lamp brighter than white glows and the glow stays near it, the haze starts behind the cars and the sky is drawn in it, cars take shadows and rocks cast them;
- leaves thin out round a car behind a crown and nowhere else, and trees stand from about 12 m off the road;
- tree crowns sway and cloud shade drifts over the land by day, not at night or in the rain, a patch dims the picture under it, and reduced motion keeps both still;
- every engine has a beat of its own and no two seats are tuned alike, lifting off at high revs pops once and not again at once, easing off or low revs do not, and a little of every sound goes through the room;
- a car that runs wide goes on over the open land along the road and goes over the drop on the outside of a bend; on the land it keeps at most half its top speed, trees and rocks stop it, a cactus bursts and water puts it out; and a driver who steers back is on the road again with most of the speed kept;
- battle keeps the drop right at the road on the outside of the bends, and the track is built again when the mode changes;
- tyre stacks stand a little in from the drops the rule lays and nowhere a recipe opens an edge by hand, a car that slides into one is caught and the stack is shoved off, and it is back the next round;
- in classic a start fence holds the open edges ahead of the staggered grid until it sinks away 6 seconds after GO, nobody is out for falling behind meanwhile, and practice and battle have none;
- the shared view looks at the middle of the first and the last car and zooms by the gap between them, a car 12.5 car lengths behind the leader is out on the spot with a badge warning before and a little more room with Assist, and the Extras house rule is off unless picked, is kept, goes to guests and brings the late-round squeeze back;
- the lobby Track button reaches every track, and a record set on a hand-made track goes into that track's own book;
- the Scenery, Time and Weather buttons step through their choices, the choice is remembered, old saved looks still load and a saved Playroom or Wooden Playset loads as the Valley; in every scenery, on every hand-made track and on random ones, the land never comes up through the road, lies about level with it beside at least four fifths of the rails and is a full drop (or the sea) beside at least four fifths of the open edges, the desert has no water unless the track brings its sea, and every time and weather of every scenery draws; rain makes every road wet, can be heard, and CPU drivers plan slower for it, while snow, night and scenery leave the road alone, the ice weather freezes it and Frost Pier stays ice; night and winter draw without errors in classic and four-way split-screen battle, night cars have their headlights on, cars drive exactly the same in every theme, and a network guest takes the host's theme without saving it;
- four CPU cars (one of each type) each do two laps at racing pace on every hand-made track and on five random tracks, hard CPU drivers lap faster than easy ones, a hard one takes the Ridge and Switchback drops on purpose, the plan finds the drops and the Leap jump in the track data, the lobby's CPU button cycles and is remembered, a classic match and a two-minute battle run to the end, and battle CPU cars spend most of their time near a rival and score knock-offs;
- a car under a bridge shows through the deck in its colour while a car in the open looks the same with its silhouette on; the round-winning slow motion slows frames but not the game clock; the countdown numbers bounce in;
- pickups stand in rows of four different items across the road, three or four rows a lap, clear of crossings and the same on every device; an empty-handed car takes the one it drives through and it is back 20 seconds later, a car that holds something only knocks it, the item's name shows over the spot for everyone, no Oil is offered while a slick lies, and the Shield and the Grapple only turn up with Extras; the Drop key throws an item away unused on every layout, on touch and for guests, and a saved key that clashes leaves it unset;
- every weapon has a name, icon, sound, Help entry and CPU rule; a Rattler fires its 50 rounds only while the key is held, a Mortar lobs a shell when the key is let go, mines and barrels go one a press, oil is laid a pool every 1.3 m while the key is held and lies for 70 seconds, the Flamethrower burns while held and does not push the leader, a barrel goes off on a wall, and the blasts reach 7, 9, 9 and 14 m; a CPU driver with empty hands moves over for a pickup, and what it drops behind waits for a bend with a rival close; a Rattler stream knocks the car ahead sideways and a shield stops it; rounds set off a mine and shoot down a missile; a Seeker hits the leader and one that has flown past burns out; a Mortar shows its ring while in the air, hits the car it aimed at and misses one that drove out; an Oil slick spins four cars and wears out; on Classic and Pretzel a blast under a bridge leaves the car on the deck alone and rounds stay on their level; on Leap rounds fly level over the canyon; a network guest draws the host's missiles, rounds, shells, rings, oil and mines; old saved power-up use carries over; and hard CPU drivers use every weapon in a battle;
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

Prototype. Seven hand-made tracks plus generated ones in four sceneries by day or night and in clear weather, rain or snow, sound and music made in the browser. Automated checks cover tracks and physics (`npm test`). Network play is tested automatically with two and three browsers on one machine (see Tests), not yet on separate devices, over real wifi or mobile networks, or against the public PeerJS pairing server itself.
