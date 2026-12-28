// Everything personal lives here. Edit this file; the page updates itself.
// Empty fields are simply not shown.
const PROFILE = {
  name: "",            // e.g. "Your Name" (replaces the header text and page title)
  company: "Aquagreen",
  role: "Engineer",
  period: "",          // e.g. "2022 to present"
  summary: "Hydro-mechanical design for hydropower and pumped storage. A package moves through five stages, from the first reservoir level to the drawing that goes to the fabricator.",
  email: "",
  linkedin: "",        // full URL
  resume: "",          // e.g. "files/resume.pdf"
  github: "https://github.com/akiiyon",
};

// Add real projects here once cleared to share. The Projects section appears when this has entries.
// { name: "Project name", type: "PSP, 1,000 MW", place: "State, India", work: "What you designed", result: "What came of it" }
const PROJECTS = [];

const STEPS = [
  ["Design basis", "Fix the levels, discharge, transients, load cases, materials and allowable stresses that everything else rests on."],
  ["Sizing", "Hand calculations for plate, girders, wheels, bars and liners, so the governing case is understood early."],
  ["Verification", "Detailed analysis of what hand checks cannot settle: gate deflection, bifurcation stress, vibration and fatigue."],
  ["Drawings", "General arrangement, embedded parts, seals, weld symbols and tolerances that agree with the calculations."],
  ["Interfaces", "Block-outs and second-stage concrete with civil, hoists and controls with electrical, valves with the turbine supplier."],
];

// at: centre of the zoom, w: width of the zoom, dot: marker, label: text position
const PARTS = [
  { id:"upper", name:"Upper reservoir", at:[190,175], w:520, dot:[190,196], label:[205,201],
    text:"The battery. Water pumped up here at low demand is released when the grid needs power, so the level can swing across its full range every day.",
    design:["Full reservoir level and minimum drawdown level set the head on every gate","Intake submergence at drawdown, to keep vortices and air out","Rapid level changes on the intake structure"], code:"Live storage 5.6 million m³ between 825 m and 850 m" },
  { id:"rack", name:"Trash rack", at:[335,205], w:230, dot:[329,216], label:[308,268], anchor:"end",
    text:"The screen in front of the tunnel. In a PSP it sees flow from both sides: water is drawn in while generating and jets out while pumping.",
    design:["Bar spacing matched to the runner passage","Head loss when clean and when partly clogged","Bar vibration, especially under reverse flow","Panels, guides and the raking machine"], code:"IS 11388", bench:"b-rack" },
  { id:"igate", name:"Intake gate", at:[385,160], w:330, dot:[385,150], label:[402,155],
    text:"A fixed wheel gate that drops down its shaft to shut the tunnel. Its hardest duty is closing against full flow if the pressure shaft ruptures.",
    design:["Skin plate, girders and end girders under full reservoir head","Wheels, axles and track contact stress","Closing under its own weight in flowing water","Hoist capacity, air vent and filling bypass"], code:"IS 4622, IS 6938, IS 11855", bench:"b-gate" },
  { id:"headrace", name:"Headrace tunnel", at:[510,225], w:400, dot:[500,227], label:[500,262], anchor:"middle",
    text:"A low-pressure tunnel carrying the full station discharge. Its moving mass of water is what drives the surge when units stop suddenly.",
    design:["Velocity and friction loss at full discharge","Lining and rock cover","Transition from rectangular gate section to circular"], code:"8 m diameter, 1,000 m long in this scheme" },
  { id:"surge", name:"Surge shaft", at:[620,150], w:420, dot:[620,120], label:[646,125],
    text:"A relief valve made of open water. Trip the units and watch the level climb, fall and settle as the headrace flow loses its momentum.",
    design:["Highest upsurge below the shaft top","Lowest downsurge above the tunnel crown","Surge shaft gate, where one is provided"], code:"16 m diameter. Levels here are solved live from the mass oscillation equations." },
  { id:"shaft", name:"Pressure shaft", at:[722,420], w:560, dot:[722,420], label:[742,425],
    text:"A steel-lined drop of more than 400 m. Pressure builds with depth, so the plate gets thicker and the steel stronger toward the bottom.",
    design:["Hoop stress under static head plus water hammer","Sharing of load with concrete and rock","Buckling from groundwater when the shaft is emptied","Fatigue from several mode changes a day"], code:"IS 11639 Part 2", bench:"b-pipe" },
  { id:"wye", name:"Bifurcation and penstock", at:[830,610], w:330, dot:[830,620], label:[822,592], anchor:"middle",
    text:"One shaft splits to feed four units. Cutting a branch into a pressure pipe leaves an unbalanced force that a sickle plate has to carry.",
    design:["Sickle plate and branch geometry","Finite element check of peak stresses","Head loss in both flow directions","Shop pressure test and weld inspection"], code:"IS 11639 Part 3" },
  { id:"miv", name:"Main inlet valve", at:[925,612], w:230, dot:[914,643], label:[900,680], anchor:"end",
    text:"The last barrier before the machine, normally a spherical valve at this head. It isolates one unit while the others keep running.",
    design:["Usually supplied with the turbine package","Penstock connection and dismantling joint","Axial thrust passed to the foundation when closed"], code:"Interface with the electro-mechanical supplier" },
  { id:"power", name:"Pump-turbine", at:[985,585], w:360, dot:[985,508], label:[985,488], anchor:"middle",
    text:"One reversible runner does both jobs. It spins one way to generate and the other way to pump, and sits deep below the lower reservoir to avoid cavitation.",
    design:["Four 250 MW units in an underground cavern","Setting depth fixed by pumping","Transient pressures from this machine govern the liner design"], code:"Interface with the electro-mechanical supplier" },
  { id:"dgate", name:"Draft tube gate", at:[1100,610], w:300, dot:[1100,600], label:[1100,700], anchor:"middle",
    text:"It closes the low side of the unit so the machine can be drained for maintenance. Because the unit is set deep, tailwater load is high.",
    design:["Full lower reservoir head plus transients","Bonnet and seals where the gate sits in a closed housing","Interlock with the main inlet valve"], code:"IS 4622" },
  { id:"lgate", name:"Tailrace gate and rack", at:[1255,565], w:330, dot:[1238,552], label:[1272,500], day:true,
    text:"The outlet while generating, the intake while pumping. The gate isolates the tailrace and the rack protects the pump.",
    design:["Rack loads checked in both directions","Gate, stoplogs and gantry crane","Submergence at lower drawdown level"], code:"IS 4622, IS 11388" },
  { id:"lower", name:"Lower reservoir", at:[1400,575], w:520, dot:[1410,606], label:[1425,611],
    text:"It receives the water after generating and gives it back for pumping. The two reservoirs trade the same volume, so make-up water only covers losses.",
    design:["Spillway gates for floods from its own catchment","Bottom outlet and stoplogs","Tailwater level that sets the draft tube gate load"], code:"Operating range 380 m to 400 m" },
];
