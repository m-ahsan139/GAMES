// Squads based on each board's most recent announcements (late 2026).
// bat / bowl are 0–100 skill ratings used by the match engine.
// type: 'pace' | 'spin' | null (doesn't bowl), wk marks the wicketkeeper.
const P = (name, bat, bowl = 0, type = null, extra = {}) => ({ name, bat, bowl, type, ...extra });

export const TEAMS = {
  IND: {
    code: 'IND', name: 'India', short: 'India',
    colors: { kit: '#1f5fbf', trim: '#ff8c1a', pants: '#1a3f7a', cap: '#123a7a', crowd: ['#1f5fbf', '#ff8c1a', '#ffffff', '#138808'] },
    captain: { test: 'Shubman Gill', odi: 'Shubman Gill', t20: 'Shreyas Iyer' },
    players: [
      P('Rohit Sharma', 86), P('Shubman Gill', 88), P('Virat Kohli', 90), P('Shreyas Iyer', 82),
      P('KL Rahul', 82, 0, null, { wk: true }), P('Hardik Pandya', 74, 70, 'pace'), P('Ravindra Jadeja', 68, 80, 'spin'),
      P('Kuldeep Yadav', 22, 84, 'spin'), P('Jasprit Bumrah', 18, 95, 'pace'), P('Mohammed Siraj', 15, 82, 'pace'), P('Arshdeep Singh', 14, 81, 'pace'),
    ],
  },
  PAK: {
    code: 'PAK', name: 'Pakistan', short: 'Pakistan',
    colors: { kit: '#0b8a3e', trim: '#b6e04a', pants: '#06572a', cap: '#06572a', crowd: ['#0b8a3e', '#ffffff', '#0b8a3e', '#b6e04a'] },
    captain: { test: 'Salman Ali Agha', odi: 'Shaheen Shah Afridi', t20: 'Salman Ali Agha' },
    players: [
      P('Saim Ayub', 79, 45, 'spin'), P('Fakhar Zaman', 79), P('Babar Azam', 87), P('Salman Ali Agha', 76, 52, 'spin'),
      P('Mohammad Rizwan', 82, 0, null, { wk: true }), P('Shadab Khan', 64, 74, 'spin'), P('Faheem Ashraf', 60, 68, 'pace'),
      P('Mohammad Nawaz', 58, 72, 'spin'), P('Shaheen Shah Afridi', 22, 88, 'pace'), P('Naseem Shah', 18, 85, 'pace'), P('Abrar Ahmed', 10, 82, 'spin'),
    ],
  },
  ENG: {
    code: 'ENG', name: 'England', short: 'England',
    colors: { kit: '#1d3a8f', trim: '#d6213b', pants: '#12245c', cap: '#12245c', crowd: ['#d6213b', '#ffffff', '#1d3a8f', '#ffffff'] },
    captain: { test: 'Ben Stokes', odi: 'Harry Brook', t20: 'Harry Brook' },
    players: [
      P('Ben Duckett', 82), P('Phil Salt', 80), P('Joe Root', 90, 40, 'spin'), P('Harry Brook', 88),
      P('Ben Stokes', 78, 70, 'pace'), P('Jos Buttler', 83, 0, null, { wk: true }), P('Jacob Bethell', 76, 55, 'spin'),
      P('Will Jacks', 70, 60, 'spin'), P('Jofra Archer', 22, 89, 'pace'), P('Adil Rashid', 25, 82, 'spin'), P('Josh Tongue', 12, 80, 'pace'),
    ],
  },
  AUS: {
    code: 'AUS', name: 'Australia', short: 'Australia',
    colors: { kit: '#ffd02a', trim: '#0d6b3a', pants: '#0d5a32', cap: '#0d5a32', crowd: ['#ffd02a', '#0d6b3a', '#ffd02a', '#ffffff'] },
    captain: { test: 'Pat Cummins', odi: 'Mitchell Marsh', t20: 'Mitchell Marsh' },
    players: [
      P('Travis Head', 86, 35, 'spin'), P('Mitchell Marsh', 80, 55, 'pace'), P('Steve Smith', 87), P('Cameron Green', 78, 66, 'pace'),
      P('Matthew Renshaw', 72), P('Cooper Connolly', 68, 60, 'spin'), P('Alex Carey', 74, 0, null, { wk: true }),
      P('Pat Cummins', 38, 90, 'pace'), P('Mitchell Starc', 30, 88, 'pace'), P('Josh Hazlewood', 12, 88, 'pace'), P('Adam Zampa', 14, 83, 'spin'),
    ],
  },
  NZ: {
    code: 'NZ', name: 'New Zealand', short: 'New Zealand',
    colors: { kit: '#14161a', trim: '#2a2d33', pants: '#0b0c0f', cap: '#0b0c0f', crowd: ['#14161a', '#ffffff', '#14161a', '#9bdcff'] },
    captain: { test: 'Tom Latham', odi: 'Mitchell Santner', t20: 'Mitchell Santner' },
    players: [
      P('Devon Conway', 82), P('Tom Latham', 80), P('Rachin Ravindra', 81, 52, 'spin'), P('Will Young', 76),
      P('Daryl Mitchell', 83, 35, 'pace'), P('Glenn Phillips', 79, 58, 'spin'), P('Tom Blundell', 72, 0, null, { wk: true }),
      P('Mitchell Santner', 55, 80, 'spin'), P('Matt Henry', 22, 86, 'pace'), P('Kyle Jamieson', 35, 82, 'pace'), P("Will O'Rourke", 8, 84, 'pace'),
    ],
  },
  SA: {
    code: 'SA', name: 'South Africa', short: 'South Africa',
    colors: { kit: '#0a6b45', trim: '#f2c230', pants: '#064a30', cap: '#064a30', crowd: ['#0a6b45', '#f2c230', '#ffffff', '#0a6b45'] },
    captain: { test: 'Temba Bavuma', odi: 'Temba Bavuma', t20: 'Aiden Markram' },
    players: [
      P('Aiden Markram', 84, 45, 'spin'), P('Ryan Rickelton', 80, 0, null, { wk: true }), P('Temba Bavuma', 80), P('Tristan Stubbs', 79),
      P('Dewald Brevis', 78, 25, 'spin'), P('David Miller', 80), P('Marco Jansen', 64, 82, 'pace'),
      P('Keshav Maharaj', 35, 82, 'spin'), P('Kagiso Rabada', 28, 92, 'pace'), P('Lungi Ngidi', 12, 82, 'pace'), P('Gerald Coetzee', 25, 80, 'pace'),
    ],
  },
  WI: {
    code: 'WI', name: 'West Indies', short: 'West Indies',
    colors: { kit: '#7a1430', trim: '#ffc230', pants: '#4e0c1e', cap: '#4e0c1e', crowd: ['#7a1430', '#ffc230', '#ffffff', '#7a1430'] },
    captain: { test: 'Roston Chase', odi: 'Shai Hope', t20: 'Shai Hope' },
    players: [
      P('Brandon King', 77), P('John Campbell', 74), P('Shai Hope', 83, 0, null, { wk: true }), P('Keacy Carty', 74),
      P('Shimron Hetmyer', 78), P('Sherfane Rutherford', 76, 30, 'pace'), P('Roston Chase', 72, 70, 'spin'),
      P('Jason Holder', 66, 78, 'pace'), P('Gudakesh Motie', 30, 78, 'spin'), P('Shamar Joseph', 18, 84, 'pace'), P('Jayden Seales', 10, 81, 'pace'),
    ],
  },
  ZIM: {
    code: 'ZIM', name: 'Zimbabwe', short: 'Zimbabwe',
    colors: { kit: '#d7262e', trim: '#f2c230', pants: '#8f1419', cap: '#8f1419', crowd: ['#d7262e', '#f2c230', '#0f7a3a', '#ffffff'] },
    captain: { test: 'Sikandar Raza', odi: 'Sikandar Raza', t20: 'Sikandar Raza' },
    players: [
      P('Brian Bennett', 75, 40, 'spin'), P('Ben Curran', 71), P('Tadiwanashe Marumani', 68), P('Brendan Taylor', 75, 0, null, { wk: true }),
      P('Sikandar Raza', 80, 72, 'spin'), P('Ryan Burl', 70, 52, 'spin'), P('Brad Evans', 52, 70, 'pace'),
      P('Wellington Masakadza', 40, 72, 'spin'), P('Graeme Cremer', 38, 72, 'spin'), P('Blessing Muzarabani', 12, 80, 'pace'), P('Richard Ngarava', 14, 77, 'pace'),
    ],
  },
};

export const TEAM_ORDER = ['IND', 'PAK', 'ENG', 'AUS', 'NZ', 'SA', 'WI', 'ZIM'];

export const GROUNDS = {
  IND: 'Narendra Modi Stadium, Ahmedabad',
  PAK: 'Gaddafi Stadium, Lahore',
  ENG: "Lord's, London",
  AUS: 'Melbourne Cricket Ground',
  NZ: 'Eden Park, Auckland',
  SA: 'Newlands, Cape Town',
  WI: 'Kensington Oval, Barbados',
  ZIM: 'Harare Sports Club',
};
