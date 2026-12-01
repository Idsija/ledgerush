// Ledge Rush · Car blueprints: what each car is made of, read by js/carbuild.js. Sizes are game units; the car faces +z,
// x is to its left-right and y is up from the road. Change a car here and reload: no build step, no Blender.
//
//   wheels   [x, z, radius, width] for each wheel (front wheels have z > 0 and steer). Wheels are only looks:
//            the collider is SPECS in js/core.js, so keep the car about the same size.
// The four cars are drawn to the proportions of real ones: about two and a half times as long as wide, wheels inside
// the arches and a quarter of the height. They are designs of this game's own, after kinds of car and no one model.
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
  // Rally: a hot hatchback set up for rallying: box arches, a light pod on the bonnet, a roof vent and a hatch spoiler
  rally:{
    wheels:[[-.93,1.42,.4,.32],[.93,1.42,.4,.32],[-.93,-1.4,.4,.32],[.93,-1.4,.4,.32]],
    rim:{style:'spoke',spokes:5,mat:'white'},
    ride:{hz:2.3,damp:.42,roll:.07,pitch:.045,travel:.14},
    chassis:{
      top:[[-2.26,.76],[-2.2,.98],[-2.0,1.04],[-.4,1.04],[.95,1.02],[1.72,.95],[2.2,.84],[2.34,.64]],
      width:[[-2.26,.9],[-2.08,.99],[1.9,.99],[2.34,.84]],flare:.09,
      sill:.3,archGap:.05,round:.3,tumble:.9,crown:.05,rb:.1},
    cabin:{stations:[[-2.02,null,null],[-1.74,1.56,.74],[-.62,1.6,.79,'p'],[-.48,1.6,.79],[.26,1.57,.79],[1.06,null,null]],inset:.9,crown:.05},
    parts:[
      {t:'box',mat:'trim',size:[1.98,.26,.24],at:[0,.44,2.26],r:.08,loose:'front'},                    // front bumper
      {t:'box',mat:'trim',size:[1.5,.06,.3],at:[0,.3,2.34],r:.02,loose:'front'},                       // splitter
      {t:'box',mat:'trim',size:[1.0,.14,.05],at:[0,.74,2.33],r:.03},                     // grille
      {t:'box',mat:'lamp',size:[.36,.15,.06],at:[.62,.8,2.3],r:.04,mirror:true},         // headlamps
      {t:'round',mat:'amber',rim:'chrome',r:.07,d:.04,at:[.6,.48,2.39],mirror:true},     // fog lamps
      {t:'box',mat:'trim',size:[1.16,.16,.16],at:[0,1.1,1.82],r:.05,rot:[.18,0,0]},      // light pod on the bonnet
      {t:'round',mat:'lamp',rim:'chrome',r:.1,d:.05,at:[.16,1.12,1.92],mirror:true},
      {t:'round',mat:'lamp',rim:'chrome',r:.1,d:.05,at:[.42,1.12,1.92],mirror:true},
      {t:'box',mat:'trim',size:[1.98,.26,.22],at:[0,.46,-2.2],r:.08,loose:'rear'},                    // rear bumper
      {t:'box',mat:'tail',size:[.34,.18,.06],at:[.66,.9,-2.24],r:.04,mirror:true},       // tail lamps
      {t:'box',mat:'trim',size:[.5,.07,.3],at:[0,1.64,-.2],r:.03,tz:.7},                 // roof vent
      {t:'box',mat:'paint',size:[1.56,.05,.34],at:[0,1.66,-1.86],r:.02,rot:[-.16,0,0],loose:'rear'},  // hatch spoiler
      {t:'box',mat:'paint',size:[.05,.16,.3],at:[.74,1.58,-1.84],r:.02,mirror:true,loose:'rear'},
      {t:'box',mat:'paint',size:[.2,.12,.24],at:[.99,1.2,.9],r:.05,mirror:true},         // mirrors
      {t:'box',mat:'trim',size:[.04,.26,.36],at:[.86,.34,-1.86],r:.02,mirror:true},      // mud flaps
      {t:'box',mat:'trim',size:[.06,.1,1.9],at:[.98,.32,0],r:.03,mirror:true},           // sills
      {t:'bar',mat:'seal',r:.02,n:5,pts:[[0.12,1.07,1.0],[0.52,1.31,0.68]]},            // wipers
      {t:'bar',mat:'seal',r:.02,n:5,pts:[[-0.56,1.07,1.0],[-0.16,1.31,0.68]]},
      {t:'stripe',mat:'seam',on:'body',x:0,w:1.46,z0:1.2,z1:1.2249999999999999,lift:.02},        // bonnet shut lines
      {t:'stripe',mat:'seam',on:'body',x:0.72,w:.025,z0:1.2,z1:2.08,lift:.02,mirror:true},
      {t:'stripe',mat:'seam',on:'body',x:0,w:1.46,z0:2.08,z1:2.105,lift:.02},
      {t:'box',mat:'white',size:[.46,.13,.03],at:[0,.46,2.39],r:.01,loose:'front'},   // number plates
      {t:'box',mat:'white',size:[.46,.13,.03],at:[0,.5,-2.32],r:.01,loose:'rear'},
      {t:'bar',mat:'chrome',r:.014,n:5,pts:[[-.8,1.03,-1.6],[-.86,1.95,-1.92]]},      // aerial
      {t:'box',mat:'orange',size:[.08,.1,.05],at:[.6,.3,2.4],r:.02},                  // tow eye
      {t:'door',z0:-.56,z1:.92,mirror:true},
      {t:'stripe',mat:'white',on:'body',x:.2,w:.18,z0:-2.16,z1:2.2,mirror:true},
      {t:'stripe',mat:'white',on:'roof',x:.2,w:.18,z0:-1.7,z1:.24,mirror:true},
      {t:'roundel',num:true,on:'roof',x:0,z:-1.02,r:.32},
      {t:'round',mat:'chrome',r:.07,d:.2,at:[.58,.36,-2.26],face:-1}],
    pipes:[[.58,.36,-2.44]],cw:2.5,cd:5.2,size:[1.0,2.3]},

  // Dart: a low two-seat coupe: a long sloping back window, a ducktail, slim lamps and a splitter under the nose
  dart:{
    wheels:[[-.97,1.48,.41,.34],[.97,1.48,.41,.34],[-.97,-1.42,.42,.38],[.97,-1.42,.42,.38]],
    rim:{style:'y',spokes:5,mat:'chrome'},
    ride:{hz:2.9,damp:.5,roll:.045,pitch:.03,travel:.1},
    chassis:{
      top:[[-2.36,.7],[-2.3,.9],[-1.95,.98],[-.5,.96],[.9,.9],[1.8,.78],[2.3,.64],[2.46,.46]],
      width:[[-2.36,.94],[-2.1,1.04],[1.8,1.04],[2.46,.8]],flare:.07,
      sill:.24,archGap:.04,round:.36,tumble:.88,crown:.06,rb:.1},
    cabin:{stations:[[-1.98,null,null],[-.95,1.26,.68],[-.3,1.3,.74],[.3,1.27,.74],[1.2,null,null]],inset:.88,crown:.06,round:.2},
    parts:[
      {t:'box',mat:'trim',size:[1.9,.05,.36],at:[0,.2,2.36],r:.02,loose:'front'},                      // splitter
      {t:'box',mat:'trim',size:[1.2,.12,.05],at:[0,.4,2.44],r:.03},                      // intake
      {t:'box',mat:'lamp',size:[.44,.07,.06],at:[.6,.58,2.36],r:.03,mirror:true},        // slim headlamps
      {t:'box',mat:'trim',size:[.06,.08,2.0],at:[1.03,.26,0],r:.03,mirror:true},         // side skirts
      {t:'box',mat:'trim',size:[.04,.18,.5],at:[1.05,.6,-.7],r:.02,mirror:true},         // side intakes
      {t:'box',mat:'paint',size:[1.84,.06,.3],at:[0,1.02,-2.22],r:.03,rot:[-.3,0,0],loose:'rear'},    // ducktail
      {t:'box',mat:'tail',size:[1.5,.07,.05],at:[0,.84,-2.36],r:.03},                    // tail lamp bar
      {t:'box',mat:'trim',size:[1.7,.2,.2],at:[0,.38,-2.34],r:.06,loose:'rear'},                      // diffuser
      {t:'box',mat:'paint',size:[.2,.1,.22],at:[1.0,1.06,.95],r:.04,mirror:true},        // mirrors
      {t:'bar',mat:'seal',r:.02,n:5,pts:[[0.12,0.91,1.14],[0.52,1.07,0.8]]},            // wipers
      {t:'bar',mat:'seal',r:.02,n:5,pts:[[-0.56,0.91,1.14],[-0.16,1.07,0.8]]},
      {t:'stripe',mat:'seam',on:'body',x:0,w:1.42,z0:1.32,z1:1.345,lift:.02},        // bonnet shut lines
      {t:'stripe',mat:'seam',on:'body',x:0.7,w:.025,z0:1.32,z1:2.12,lift:.02,mirror:true},
      {t:'stripe',mat:'seam',on:'body',x:0,w:1.42,z0:2.12,z1:2.145,lift:.02},
      {t:'box',mat:'white',size:[.46,.13,.03],at:[0,0.76,-2.375],r:.01},
      {t:'door',z0:-.5,z1:.98,mirror:true},
      {t:'stripe',mat:'white',on:'body',x:.0,w:.34,z0:.95,z1:2.3},
      {t:'stripe',mat:'white',on:'roof',x:.0,w:.34,z0:-.9,z1:.3},
      {t:'stripe',mat:'white',on:'body',x:.0,w:.34,z0:-2.3,z1:-1.95},
      {t:'roundel',num:true,on:'body',x:0,z:1.5,r:.3},
      {t:'round',mat:'chrome',r:.08,d:.18,at:[.34,.36,-2.4],face:-1,mirror:true}],
    pipes:[[-.34,.36,-2.56],[.34,.36,-2.56]],cw:2.6,cd:5.4,size:[1.05,2.4]},

  // Hauler: a crew-cab pickup: an open bed with a crate, a bull bar, a roof light bar and tall mirrors
  hauler:{
    wheels:[[-1.02,1.72,.5,.38],[1.02,1.72,.5,.38],[-1.02,-1.66,.5,.38],[1.02,-1.66,.5,.38]],
    rim:{style:'dish',spokes:6,mat:'rim'},
    ride:{hz:1.7,damp:.34,roll:.1,pitch:.065,travel:.2},
    chassis:{
      top:[[-2.76,.98],[-2.7,1.08],[-.78,1.08],[-.7,1.3],[1.3,1.32],[2.3,1.28],[2.64,1.16],[2.76,.96]],
      width:[[-2.76,1.02],[-2.6,1.08],[2.5,1.08],[2.76,1.0]],flare:.1,
      sill:.52,archGap:.06,round:.18,tumble:.95,crown:.03,rb:.08},
    cabin:{stations:[[-.7,null,null],[-.6,1.96,.86],[.06,1.98,.86,'p'],[.2,1.98,.86],[.78,1.95,.86],[1.5,null,null]],inset:.93,crown:.04,round:.14},
    parts:[
      {t:'box',mat:'paint',size:[.14,.32,1.9],at:[1.0,1.24,-1.72],r:.04,mirror:true},    // bed sides
      {t:'box',mat:'paint',size:[2.14,.34,.12],at:[0,1.24,-2.68],r:.04,loose:'rear'},    // tailgate
      {t:'box',mat:'trim',size:[1.86,.05,1.86],at:[0,1.1,-1.72],r:.02},                  // bed floor
      {t:'box',mat:'rim',size:[1.36,.36,.08],at:[0,1.0,2.74],r:.04},                     // grille
      {t:'slats',mat:'trim',w:1.2,th:.05,n:3,on:'body',x:0,z0:2.76,z1:2.76},
      {t:'box',mat:'lamp',size:[.3,.22,.07],at:[.88,1.04,2.72],r:.04,mirror:true},       // headlamps
      {t:'box',mat:'trim',size:[2.2,.26,.26],at:[0,.62,2.72],r:.08,loose:'front'},       // front bumper
      {t:'bar',mat:'trim',r:.07,pts:[[-.8,.6,2.86],[-.8,1.12,2.98],[.8,1.12,2.98],[.8,.6,2.86]],loose:'front'},   // bull bar
      {t:'box',mat:'trim',size:[2.2,.24,.26],at:[0,.64,-2.72],r:.08,loose:'rear'},                    // rear bumper
      {t:'box',mat:'tail',size:[.16,.34,.06],at:[.98,1.22,-2.76],r:.03,mirror:true},
      {t:'box',mat:'trim',size:[1.4,.1,.16],at:[0,2.05,1.0],r:.04},                      // light bar
      {t:'round',mat:'lamp',r:.08,d:.05,at:[-.48,2.06,1.09]},{t:'round',mat:'lamp',r:.08,d:.05,at:[-.16,2.06,1.09]},
      {t:'round',mat:'lamp',r:.08,d:.05,at:[.16,2.06,1.09]},{t:'round',mat:'lamp',r:.08,d:.05,at:[.48,2.06,1.09]},
      {t:'box',mat:'trim',size:[.2,.26,.3],at:[1.14,1.52,1.34],r:.05,mirror:true},       // tow mirrors
      {t:'box',mat:'trim',size:[.24,.07,1.7],at:[1.12,.5,.1],r:.03,mirror:true},         // side steps
      {t:'bar',mat:'seal',r:.02,n:5,pts:[[0.12,1.37,1.44],[0.52,1.665,1.14]]},            // wipers
      {t:'bar',mat:'seal',r:.02,n:5,pts:[[-0.56,1.37,1.44],[-0.16,1.665,1.14]]},
      {t:'stripe',mat:'seam',on:'body',x:0,w:1.66,z0:1.62,z1:1.645,lift:.02},        // bonnet shut lines
      {t:'stripe',mat:'seam',on:'body',x:0.82,w:.025,z0:1.62,z1:2.5,lift:.02,mirror:true},
      {t:'stripe',mat:'seam',on:'body',x:0,w:1.66,z0:2.5,z1:2.525,lift:.02},
      {t:'box',mat:'white',size:[.46,.13,.03],at:[0,0.62,2.86],r:.01,loose:'front'},
      {t:'box',mat:'white',size:[.46,.13,.03],at:[0,0.64,-2.86],r:.01,loose:'rear'},
      {t:'bar',mat:'chrome',r:.014,n:5,pts:[[.62,1.97,.2],[.68,2.75,-.12]]},          // aerial
            {t:'door',z0:-.6,z1:.5,mirror:true},{t:'door',z0:.52,z1:1.42,mirror:true},
      {t:'stripe',mat:'white',on:'body',x:.0,w:.36,z0:1.5,z1:2.6},
      {t:'roundel',num:true,on:'roof',x:0,z:.1,r:.36},
      {t:'round',mat:'chrome',r:.08,d:.2,at:[.7,.56,-2.8],face:-1}],
    crate:[.1,1.13,-1.7,.5],
    pipes:[[.7,.56,-2.96]],cw:2.8,cd:6.2,size:[1.1,2.7]},

  // Slider: a muscle car: a long bonnet with a scoop, a short deck with a lip, chrome bumpers and fat rear tyres
  slider:{
    wheels:[[-.98,1.56,.42,.34],[.98,1.56,.42,.34],[-.97,-1.5,.44,.4],[.97,-1.5,.44,.4]],
    rim:{style:'mesh',spokes:5,mat:'chrome'},
    ride:{hz:1.9,damp:.36,roll:.085,pitch:.06,travel:.14},
    chassis:{
      top:[[-2.6,.78],[-2.54,.98],[-1.6,1.03],[-.2,1.02],[1.0,1.0],[2.2,.96],[2.52,.86],[2.6,.64]],
      width:[[-2.6,.98],[-2.4,1.05],[-.4,1.0],[1.2,1.04],[2.3,1.04],[2.6,.94]],flare:.06,
      sill:.3,archGap:.05,round:.22,tumble:.9,crown:.04,rb:.09},
    cabin:{stations:[[-1.8,null,null],[-1.12,1.38,.7],[-.4,1.41,.75,'p'],[-.26,1.41,.75],[.22,1.39,.75],[.98,null,null]],inset:.9,crown:.05,round:.16},
    parts:[
      {t:'box',mat:'chrome',size:[2.06,.14,.14],at:[0,.5,2.62],r:.05,loose:'front'},     // front bumper
      {t:'box',mat:'trim',size:[1.7,.24,.06],at:[0,.78,2.58],r:.03},                     // grille
      {t:'round',mat:'lamp',rim:'chrome',r:.1,d:.05,at:[.52,.78,2.6],mirror:true},       // four round headlamps
      {t:'round',mat:'lamp',rim:'chrome',r:.1,d:.05,at:[.76,.78,2.6],mirror:true},
      {t:'box',mat:'trim',size:[1.5,.05,.2],at:[0,.34,2.62],r:.02},                      // chin spoiler
      {t:'box',mat:'paint',size:[.62,.12,.9],at:[0,1.06,1.5],r:.05,tz:.75},              // bonnet scoop
      {t:'box',mat:'trim',size:[.5,.06,.04],at:[0,1.07,1.96],r:.02},
      {t:'box',mat:'chrome',size:[2.06,.14,.14],at:[0,.52,-2.62],r:.05,loose:'rear'},    // rear bumper
      {t:'box',mat:'tail',size:[.56,.12,.05],at:[.6,.84,-2.6],r:.03,mirror:true},        // tail lamps
      {t:'box',mat:'paint',size:[1.9,.05,.22],at:[0,1.08,-2.46],r:.02,rot:[-.22,0,0]},   // deck lip
      {t:'box',mat:'paint',size:[.18,.1,.22],at:[1.0,1.14,.86],r:.04,mirror:true},       // mirrors
      {t:'tube',mat:'chrome',r:.06,a:[1.06,.3,-.9],b:[1.06,.3,.6],mirror:true},          // side pipes
      {t:'bar',mat:'seal',r:.02,n:5,pts:[[0.12,1.05,0.92],[0.52,1.215,0.62]]},            // wipers
      {t:'bar',mat:'seal',r:.02,n:5,pts:[[-0.56,1.05,0.92],[-0.16,1.215,0.62]]},
      {t:'stripe',mat:'seam',on:'body',x:0,w:1.5,z0:1.1,z1:1.125,lift:.02},        // bonnet shut lines
      {t:'stripe',mat:'seam',on:'body',x:0.74,w:.025,z0:1.1,z1:2.36,lift:.02,mirror:true},
      {t:'stripe',mat:'seam',on:'body',x:0,w:1.5,z0:2.36,z1:2.385,lift:.02},
      {t:'stripe',mat:'seam',on:'body',x:0,w:1.5,z0:-1.92,z1:-1.895,lift:.02},        // boot shut lines
      {t:'stripe',mat:'seam',on:'body',x:0.74,w:.025,z0:-2.46,z1:-1.92,lift:.02,mirror:true},
      {t:'stripe',mat:'seam',on:'body',x:0,w:1.5,z0:-2.46,z1:-2.435,lift:.02},
      {t:'box',mat:'white',size:[.46,.13,.03],at:[0,0.5,2.7],r:.01,loose:'front'},
      {t:'box',mat:'white',size:[.46,.13,.03],at:[0,0.52,-2.7],r:.01,loose:'rear'},
      {t:'bar',mat:'chrome',r:.014,n:5,pts:[[.9,1.0,1.3],[.93,1.72,1.08]]},           // aerial
      {t:'door',z0:-.5,z1:.92,mirror:true},
      {t:'stripe',mat:'white',on:'body',x:.2,w:.24,z0:.9,z1:2.5,mirror:true},
      {t:'stripe',mat:'white',on:'roof',x:.2,w:.24,z0:-1.1,z1:.22,mirror:true},
      {t:'stripe',mat:'white',on:'body',x:.2,w:.24,z0:-2.52,z1:-1.75,mirror:true},
      {t:'roundel',num:true,on:'roof',x:0,z:-.45,r:.3},
      {t:'round',mat:'chrome',r:.08,d:.12,at:[1.06,.3,-.96],face:-1,mirror:true}],
    pipes:[[-1.06,.3,-1.0],[1.06,.3,-1.0]],cw:2.7,cd:5.9,size:[1.05,2.6]}};
