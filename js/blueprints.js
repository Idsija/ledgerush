// Ledge Rush · Car blueprints: what each car is made of, read by js/carbuild.js. Sizes are game units; the car faces +z,
// x is to its left-right and y is up from the road. Change a car here and reload: no build step, no Blender.
//
//   wheels   [x, z, radius, width] for each wheel (front wheels have z > 0 and steer). Wheels are only looks:
//            the collider is SPECS in js/core.js, so keep the car about the same size.
//   rim      style 'spoke' | 'y' | 'mesh' | 'dish' | 'beadlock', spokes, mat (a material name, e.g. 'paint' or 'chrome')
//   ride     suspension, looks only: hz (bounce frequency), damp (0..1, 1 = no overshoot), roll and pitch (lean in
//            radians in a hard corner and under hard braking), travel (how far the wheels droop in the air)
//   chassis  the painted body shell, lofted along z:
//            top    [z, y] the shoulder line from tail to nose (bonnet, waist, boot); its first and last z are the ends
//            width  [z, half width] in plan; flare widens it around the wheels (box arches)
//            sill   bottom edge height; arches cut a round wheel arch archGap above each tyre (arches:false for none)
//            round  how round the top edges are, tumble how much narrower the top is than the bottom, crown the bulge
//   cabin    the greenhouse: stations [z, roof y, roof half width, flag] from back to front. The first and last sit on
//            the body (rear window, windscreen); flag 'p' paints a span's sides (a pillar), 'g' makes the roof glass
//   parts    everything else, each with a material name: box (rounded box), tube, bar (tubes through points), ball,
//            round (a lamp or exhaust tip facing along z), stripe and roundel (lying on 'body' or 'roof'; num:true prints the seat number), door (shut lines and a handle), fender
//            (over a wheel), slats. mirror:true adds the same part on the other side. Material 'tail' parts light up
//            when braking; 'lamp' parts glow.
//   pipes    exhaust ends [x, y, z] for the smoke puffs; cw, cd the contact shadow size; size the dent reach
const CAR_BLUEPRINTS={
  // Rally: a short hatchback rally car with box arches, a roof scoop, a light pod and a wing on the hatch
  rally:{
    wheels:[[-1,1.22,.6,.55],[1,1.22,.6,.55],[-1,-1.22,.6,.55],[1,-1.22,.6,.55]],
    rim:{style:'spoke',spokes:5,mat:'white'},
    ride:{hz:2.3,damp:.42,roll:.09,pitch:.055,travel:.16},
    chassis:{
      top:[[-2.1,.98],[-2.02,1.16],[-1.86,1.22],[-.4,1.24],[.95,1.25],[1.75,1.13],[2.08,1.0],[2.16,.84]],
      width:[[-2.1,.92],[-1.95,1.0],[1.9,1.0],[2.16,.86]],flare:.14,
      sill:.42,archGap:.05,round:.3,tumble:.93,crown:.05,rb:.1},
    cabin:{stations:[[-1.78,null,null],[-1.42,1.9,.74],[-.5,1.93,.78,'p'],[-.34,1.93,.78],[.22,1.9,.78],[1.08,null,null]],inset:.9,crown:.05},
    parts:[
      {t:'box',mat:'trim',size:[2.04,.3,.26],at:[0,.6,2.06],r:.08},                      // front bumper
      {t:'box',mat:'trim',size:[1.1,.16,.06],at:[0,.95,2.12],r:.03},                     // grille
      {t:'box',mat:'trim',size:[2.04,.3,.24],at:[0,.62,-2.04],r:.08},                    // rear bumper
      {t:'round',mat:'lamp',rim:'chrome',r:.17,d:.06,at:[.6,.98,2.12],mirror:true},       // headlamps
      {t:'box',mat:'trim',size:[1.24,.2,.18],at:[0,1.35,1.78],r:.06,rot:[.2,0,0]},       // light pod on the bonnet
      {t:'round',mat:'amber',rim:'chrome',r:.12,d:.05,at:[.2,1.37,1.88],mirror:true},
      {t:'round',mat:'amber',rim:'chrome',r:.12,d:.05,at:[.48,1.37,1.88],mirror:true},
      {t:'box',mat:'tail',size:[.38,.22,.06],at:[.66,1.02,-2.06],r:.04,mirror:true},     // tail lamps
      {t:'box',mat:'paint',size:[.9,.14,.4],at:[0,1.98,-.3],r:.06,tz:.8},               // roof scoop
      {t:'box',mat:'trim',size:[.72,.08,.06],at:[0,1.98,-.1],r:.02},
      {t:'box',mat:'paint',size:[1.7,.06,.42],at:[0,1.98,-1.62],r:.03,rot:[-.18,0,0]},  // hatch wing
      {t:'box',mat:'paint',size:[.06,.2,.42],at:[.82,1.9,-1.6],r:.02,mirror:true},
      {t:'box',mat:'paint',size:[.22,.14,.3],at:[1.0,1.55,.98],r:.05,mirror:true},       // mirrors
      {t:'box',mat:'trim',size:[.05,.34,.44],at:[.86,.46,-1.98],r:.02,mirror:true},       // mud flaps
      {t:'door',z0:-.42,z1:.86,mirror:true},
      {t:'stripe',mat:'white',on:'body',x:.24,w:.22,z0:-2.0,z1:2.06,mirror:true},
      {t:'roundel',num:true,on:'roof',x:0,z:-.9,r:.34},
      {t:'round',mat:'chrome',r:.08,d:.22,at:[.62,.48,-2.06],face:-1}],
    pipes:[[.62,.46,-2.26]],cw:3.2,cd:5.1,size:[1.05,1.9]},
  // Hauler: a big pickup with a tall cab, an open bed with a crate, a bull bar, a roof light bar and an exhaust stack
  hauler:{
    wheels:[[-1.16,1.45,.64,.59],[1.16,1.45,.64,.59],[-1.16,-1.45,.64,.59],[1.16,-1.45,.64,.59]],
    rim:{style:'dish',spokes:6,mat:'rim'},
    ride:{hz:1.6,damp:.32,roll:.14,pitch:.08,travel:.24},
    chassis:{
      top:[[-2.56,1.22],[-2.5,1.3],[-.68,1.3],[-.6,1.76],[1.2,1.8],[2.42,1.74],[2.56,1.56]],
      width:[[-2.56,1.18],[2.42,1.18],[2.56,1.1]],flare:.1,
      sill:.66,archGap:.06,round:.14,tumble:.97,crown:.03,rb:.08},
    cabin:{stations:[[-.6,null,null],[-.52,2.66,1.04],[.0,2.68,1.04,'p'],[.12,2.68,1.04],[.52,2.66,1.04],[1.22,null,null]],inset:.94,crown:.04,round:.12},
    parts:[
      {t:'box',mat:'paint',size:[.16,.42,1.9],at:[1.1,1.5,-1.58],r:.05,mirror:true},     // bed sides
      {t:'box',mat:'paint',size:[2.36,.44,.14],at:[0,1.5,-2.48],r:.05},                  // tailgate
      {t:'box',mat:'trim',size:[2.0,.06,1.84],at:[0,1.32,-1.58],r:.02},                  // bed floor
      {t:'box',mat:'rim',size:[1.5,.5,.1],at:[0,1.32,2.56],r:.05},                    // grille
      {t:'slats',mat:'trim',w:1.3,th:.06,n:3,on:'body',x:0,z0:2.58,z1:2.58},
      {t:'box',mat:'trim',size:[1.26,.08,.04],at:[0,1.22,2.62],r:.01},
      {t:'box',mat:'trim',size:[1.26,.08,.04],at:[0,1.42,2.62],r:.01},
      {t:'round',mat:'lamp',rim:'chrome',r:.2,d:.08,at:[.92,1.4,2.58],mirror:true},
      {t:'bar',mat:'trim',r:.09,pts:[[-.98,.72,2.66],[-.98,1.36,2.86],[.98,1.36,2.86],[.98,.72,2.66]]},   // bull bar
      {t:'tube',mat:'trim',r:.08,a:[-1.06,.78,2.78],b:[1.06,.78,2.78]},
      {t:'tube',mat:'trim',r:.07,a:[-.4,.8,2.8],b:[-.4,1.36,2.86]},{t:'tube',mat:'trim',r:.07,a:[.4,.8,2.8],b:[.4,1.36,2.86]},
      {t:'box',mat:'trim',size:[2.4,.26,.3],at:[0,.78,-2.5],r:.08},                      // rear bumper
      {t:'box',mat:'tail',size:[.2,.42,.06],at:[1.06,1.5,-2.56],r:.04,mirror:true},
      {t:'box',mat:'trim',size:[1.7,.12,.2],at:[0,2.78,.9],r:.04},                       // light bar
      {t:'round',mat:'lamp',r:.1,d:.05,at:[-.6,2.8,1.01]},{t:'round',mat:'lamp',r:.1,d:.05,at:[-.2,2.8,1.01]},
      {t:'round',mat:'lamp',r:.1,d:.05,at:[.2,2.8,1.01]},{t:'round',mat:'lamp',r:.1,d:.05,at:[.6,2.8,1.01]},
      {t:'box',mat:'trim',size:[.26,.32,.4],at:[1.32,2.05,1.1],r:.05,mirror:true},       // tow mirrors
      {t:'box',mat:'trim',size:[.3,.08,1.5],at:[1.32,.64,.0],r:.03,mirror:true},         // side steps
      {t:'tube',mat:'engine',r:.11,a:[.92,1.4,-.72],b:[.92,3.2,-.72]},                   // exhaust stack
      {t:'round',mat:'trim',r:.13,d:.05,at:[.92,3.2,-.72],face:1},
      {t:'door',z0:-.5,z1:1.16,mirror:true},
      {t:'stripe',mat:'white',on:'body',x:.0,w:.4,z0:1.3,z1:2.4},
      {t:'roundel',num:true,on:'roof',x:0,z:.1,r:.42}],
    crate:[.1,1.35,-1.55,.56],
    pipes:[[.92,3.3,-.72]],cw:3.8,cd:6.2,size:[1.25,2.35]},
  // Dart: an open dune buggy with a roll cage, a driver, cycle fenders, big rear tyres and the engine out back
  dart:{
    wheels:[[-.98,.98,.54,.48],[.98,.98,.54,.48],[-1.02,-.95,.72,.68],[1.02,-.95,.72,.68]],
    rim:{style:'beadlock',spokes:10,mat:'paint'},
    ride:{hz:2.0,damp:.36,roll:.11,pitch:.07,travel:.26},
    chassis:{
      top:[[-1.62,.98],[-1.5,1.05],[.4,1.0],[1.2,.95],[1.84,.78],[1.96,.6]],
      width:[[-1.62,.6],[1.2,.66],[1.96,.42]],
      sill:.5,arches:false,round:.35,tumble:.9,crown:.03,rb:.12},
    parts:[
      {t:'box',mat:'seat',size:[.7,.16,.7],at:[0,1.08,-.25],r:.06},                      // cockpit
      {t:'box',mat:'seat',size:[.66,.7,.16],at:[0,1.4,-.62],r:.06,rot:[-.18,0,0]},
      {t:'ball',mat:'helmet',at:[0,1.72,-.38],r:.27,sc:[1,1.05,1.1]},                    // driver
      {t:'box',mat:'visor',size:[.4,.14,.1],at:[0,1.74,-.12],r:.04},
      {t:'box',mat:'paint',size:[.18,.06,.5],at:[0,1.98,-.4],r:.03},
      {t:'tube',mat:'trim',r:.035,a:[0,1.1,.5],b:[0,1.38,.24]},
      {t:'tube',mat:'trim',r:.03,n:10,a:[-.18,1.42,.2],b:[.18,1.42,.2]},
      {t:'bar',mat:'trim',r:.07,pts:[[-.6,1.0,.75],[-.56,2.08,-.55],[.56,2.08,-.55],[.6,1.0,.75]]},          // roll cage
      {t:'bar',mat:'trim',r:.07,pts:[[-.58,1.0,-.78],[-.56,2.08,-.55],[-.5,1.12,-1.5]],mirror:true},
      {t:'tube',mat:'trim',r:.06,a:[-.56,1.7,.25],b:[.56,1.7,.25]},
      {t:'fender',mat:'paint',wheel:[.98,.98,.54],w:.5,a0:-1.1,a1:1.0,gap:.08,mirror:true},
      {t:'fender',mat:'paint',wheel:[1.02,-.95,.72],w:.66,a0:-1.2,a1:.95,gap:.08,mirror:true},
      {t:'tube',mat:'trim',r:.045,a:[.5,.9,.98],b:[.76,1.12,.98],mirror:true},
      {t:'tube',mat:'trim',r:.05,a:[.55,.95,-.95],b:[.72,1.42,-.95],mirror:true},
      {t:'box',mat:'engine',size:[.95,.56,.6],at:[0,1.2,-1.42],r:.08},                   // engine
      {t:'box',mat:'trim',size:[1.0,.06,.64],at:[0,1.5,-1.42],r:.03},
      {t:'box',mat:'chrome',size:[.4,.22,.3],at:[0,1.62,-1.3],r:.06},
      {t:'tube',mat:'chrome',r:.07,a:[.26,1.32,-1.72],b:[.3,1.55,-2.0],mirror:true},
      {t:'round',mat:'lamp',rim:'chrome',r:.13,d:.08,at:[.38,2.18,-.48],mirror:true},    // spots on the cage
      {t:'round',mat:'lamp',rim:'trim',r:.11,d:.06,at:[.3,.74,1.95],mirror:true},
      {t:'box',mat:'tail',size:[.2,.12,.06],at:[.44,1.0,-1.66],r:.03,mirror:true},
      {t:'tube',mat:'trim',r:.09,a:[-.64,.58,2.0],b:[.64,.58,2.0]},
      {t:'stripe',mat:'white',on:'body',x:0,w:.3,z0:.6,z1:1.9},
      {t:'roundel',num:true,on:'body',x:0,z:1.15,r:.26}],
    pipes:[[-.3,1.55,-2.1],[.3,1.55,-2.1]],cw:2.8,cd:4.2,size:[.85,1.6]},
  // Slider: a low mid-engine wedge with a bubble canopy, side intakes, a splitter and a tall rear wing
  slider:{
    wheels:[[-1.04,1.32,.52,.48],[1.04,1.32,.52,.48],[-1.06,-1.3,.58,.66],[1.06,-1.3,.58,.66]],
    rim:{style:'y',spokes:5,mat:'rim'},
    ride:{hz:2.9,damp:.5,roll:.06,pitch:.04,travel:.12},
    chassis:{
      top:[[-2.26,.82],[-2.16,.98],[-1.7,1.06],[-.9,1.08],[.6,1.0],[1.6,.86],[2.22,.66],[2.32,.5]],
      width:[[-2.26,1.06],[-1.3,1.14],[.4,1.04],[2.0,.98],[2.32,.82]],flare:.08,
      sill:.3,archGap:.05,round:.42,tumble:.9,crown:.07,rb:.08},
    cabin:{stations:[[-1.55,null,null],[-.95,1.5,.66],[-.2,1.6,.7],[.25,1.58,.7],[1.15,null,null]],inset:.82,crown:.06,round:.2},
    parts:[
      {t:'box',mat:'trim',size:[2.1,.06,.42],at:[0,.34,2.2],r:.03},                      // splitter
      {t:'box',mat:'trim',size:[1.9,.22,.2],at:[0,.4,-2.2],r:.06},                       // diffuser
      {t:'box',mat:'lamp',size:[.48,.08,.2],at:[.58,.74,2.06],rot:[.2,-.1,0],r:.03,mirror:true},   // headlamp strips
      {t:'box',mat:'tail',size:[1.7,.1,.06],at:[0,.94,-2.2],r:.03},                      // tail light bar
      {t:'box',mat:'trim',size:[.08,.24,.9],at:[1.1,.72,-.45],r:.03,mirror:true},         // side intakes
      {t:'slats',mat:'trim',w:.7,th:.06,n:4,on:'body',x:0,z0:-1.75,z1:-1.2},               // engine vents
      {t:'slats',mat:'trim',w:.24,th:.05,n:3,on:'body',x:.55,z0:1.05,z1:1.35,mirror:true}, // bonnet vents
      {t:'box',mat:'paint',size:[2.3,.07,.6],at:[0,1.62,-1.95],r:.03,rot:[-.12,0,0]},     // wing
      {t:'box',mat:'trim',size:[.05,.26,.62],at:[1.15,1.6,-1.95],r:.02,mirror:true},
      {t:'tube',mat:'trim',r:.05,a:[.55,1.0,-1.9],b:[.55,1.6,-1.95],mirror:true},
      {t:'box',mat:'paint',size:[.18,.12,.26],at:[.92,1.22,.85],r:.04,mirror:true},       // mirrors
      {t:'door',z0:-.82,z1:.72,mirror:true},
      {t:'stripe',mat:'white',on:'body',x:.42,w:.16,z0:-2.2,z1:2.26},
      {t:'stripe',mat:'white',on:'roof',x:.36,w:.14,z0:-.9,z1:.3},
      {t:'roundel',num:true,on:'body',x:-.05,z:1.5,r:.28},
      {t:'round',mat:'chrome',r:.08,d:.18,at:[.2,.46,-2.24],face:-1,mirror:true}],
    pipes:[[-.2,.46,-2.36],[.2,.46,-2.36]],cw:3.4,cd:5.4,size:[1.15,2.05]}};
