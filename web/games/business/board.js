export const COLORS = ['red', 'green', 'yellow', 'blue'];
export const META = {
  red:    { label: 'Red',    c: '#e03a3e', d: '#a51f25', on: '#ffffff' },
  green:  { label: 'Green',  c: '#1e9e57', d: '#0f6b39', on: '#ffffff' },
  yellow: { label: 'Yellow', c: '#f5b800', d: '#b07f00', on: '#2b1d00' },
  blue:   { label: 'Blue',   c: '#2563e0', d: '#163f9c', on: '#ffffff' }
};
export const GROUPS = {
  brown:  { label: 'Brown',  c: '#8d5a3b', house: 500 },
  sky:    { label: 'Sky',    c: '#3fa7dd', house: 500 },
  pink:   { label: 'Pink',   c: '#d6467f', house: 1000 },
  orange: { label: 'Orange', c: '#ec7f1f', house: 1000 },
  red:    { label: 'Red',    c: '#d63a2f', house: 1500 },
  yellow: { label: 'Gold',   c: '#e0a800', house: 1500 },
  green:  { label: 'Green',  c: '#2b8a3e', house: 2000 },
  navy:   { label: 'Navy',   c: '#2a3f9d', house: 2000 }
};
export const SQUARES = [
  { t: 'start', name: 'Start' },
  { t: 'city', name: 'Patna', g: 'brown', price: 1000 },
  { t: 'treasure', name: 'Treasure' },
  { t: 'city', name: 'Ranchi', g: 'brown', price: 1200 },
  { t: 'tax', name: 'Income tax', amount: 1500 },
  { t: 'transport', name: 'Railway', price: 2000 },
  { t: 'city', name: 'Bhopal', g: 'sky', price: 1400 },
  { t: 'city', name: 'Indore', g: 'sky', price: 1400 },
  { t: 'city', name: 'Nagpur', g: 'sky', price: 1600 },
  { t: 'jail', name: 'Jail' },
  { t: 'city', name: 'Lucknow', g: 'pink', price: 1800 },
  { t: 'utility', name: 'Power', price: 1500 },
  { t: 'city', name: 'Kanpur', g: 'pink', price: 1800 },
  { t: 'city', name: 'Shimla', g: 'pink', price: 2000 },
  { t: 'chance', name: 'Chance' },
  { t: 'city', name: 'Goa', g: 'orange', price: 2200 },
  { t: 'city', name: 'Kochi', g: 'orange', price: 2200 },
  { t: 'city', name: 'Mysuru', g: 'orange', price: 2400 },
  { t: 'rest', name: 'Rest house' },
  { t: 'city', name: 'Pune', g: 'red', price: 2600 },
  { t: 'treasure', name: 'Treasure' },
  { t: 'city', name: 'Surat', g: 'red', price: 2600 },
  { t: 'city', name: 'Nashik', g: 'red', price: 2800 },
  { t: 'transport', name: 'Airport', price: 2000 },
  { t: 'city', name: 'Jaipur', g: 'yellow', price: 3000 },
  { t: 'city', name: 'Chennai', g: 'yellow', price: 3000 },
  { t: 'city', name: 'Kolkata', g: 'yellow', price: 3200 },
  { t: 'club', name: 'Club' },
  { t: 'city', name: 'Thane', g: 'green', price: 3400 },
  { t: 'chance', name: 'Chance' },
  { t: 'city', name: 'Noida', g: 'green', price: 3400 },
  { t: 'city', name: 'Gurgaon', g: 'green', price: 3600 },
  { t: 'utility', name: 'Water', price: 1500 },
  { t: 'city', name: 'Delhi', g: 'navy', price: 4000 },
  { t: 'tax', name: 'Wealth tax', amount: 1000 },
  { t: 'city', name: 'Mumbai', g: 'navy', price: 4500 }
];
export const CHANCE = [
  { text: 'Advance to Start. Collect ₹1,500.', move: 0 },
  { text: 'Go to jail. Go straight there without passing Start.', jail: true },
  { text: 'Get out of jail free. Keep this card until you need it.', free: true },
  { text: 'Take the train. Advance to the Railway.', move: 5 },
  { text: 'Big city dreams. Advance to Mumbai.', move: 35 },
  { text: 'Wrong turn. Go back 3 squares.', back: 3 },
  { text: 'Speeding fine. Pay ₹300.', pay: 300 },
  { text: 'Your shares paid a dividend. Collect ₹1,000.', get: 1000 },
  { text: 'Property repairs. Pay ₹250 for each house and ₹1,000 for each hotel.', repairs: [250, 1000] },
  { text: 'Business trip. Advance to Gurgaon.', move: 31 },
  { text: 'You won a quiz show. Collect ₹2,000.', get: 2000 },
  { text: 'You were elected club chairman. Pay each player ₹250.', payEach: 250 }
];
export const TREASURE = [
  { text: 'Festival bonus. Collect ₹1,000.', get: 1000 },
  { text: 'Doctor\u2019s fees. Pay ₹500.', pay: 500 },
  { text: 'Tax refund. Collect ₹200.', get: 200 },
  { text: 'It\u2019s your birthday. Collect ₹200 from every player.', getEach: 200 },
  { text: 'You sold your old scooter. Collect ₹500.', get: 500 },
  { text: 'School fees are due. Pay ₹1,500.', pay: 1500 },
  { text: 'Get out of jail free. Keep this card until you need it.', free: true },
  { text: 'Go to jail. Go straight there without passing Start.', jail: true },
  { text: 'Advance to Start. Collect ₹1,500.', move: 0 },
  { text: 'You won the lottery. Collect ₹2,500.', get: 2500 },
  { text: 'Home repairs. Pay ₹400 for each house and ₹1,150 for each hotel.', repairs: [400, 1150] },
  { text: 'Your insurance policy matured. Collect ₹1,000.', get: 1000 }
];
export const DECKS = { chance: CHANCE, treasure: TREASURE };
export const MULT = [1, 5, 14, 30, 38, 46];
export const START_CASH = 15000;
export const SALARY = 1500;
export const FINE = 500;
export const CLUB_FEE = 200;
export const JAIL = 9;

export const ICONS = {
  start: '<svg viewBox="0 0 40 40"><path d="M34 20H8M16 11l-9 9 9 9" stroke="#c92a2a" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  jail: '<svg viewBox="0 0 40 40"><rect x="6" y="6" width="28" height="28" rx="4" fill="#f5b800"/><path d="M13 6v28M20 6v28M27 6v28" stroke="#2b1d12" stroke-width="3"/><rect x="6" y="6" width="28" height="28" rx="4" fill="none" stroke="#2b1d12" stroke-width="3"/></svg>',
  rest: '<svg viewBox="0 0 40 40"><path d="M5 30V12M5 24h30v6M35 24v-4a5 5 0 0 0-5-5H18v9" stroke="#2563e0" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="11" cy="18" r="4" fill="#2563e0"/></svg>',
  club: '<svg viewBox="0 0 40 40"><path d="M10 7h20l-10 14zM20 21v11M13 33h14" stroke="#7b3fa0" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 10h16l-8 10z" fill="#e599f7"/></svg>',
  chance: '<svg viewBox="0 0 40 40"><rect x="7" y="4" width="26" height="32" rx="5" fill="#7b3fa0"/><path d="M15 15a5 5 0 1 1 6 5c-1 .5-1 1.5-1 3" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round"/><circle cx="20" cy="29" r="2" fill="#fff"/></svg>',
  treasure: '<svg viewBox="0 0 40 40"><path d="M5 17a8 8 0 0 1 8-8h14a8 8 0 0 1 8 8z" fill="#0b7285"/><rect x="5" y="17" width="30" height="16" rx="2" fill="#15aabf"/><rect x="17" y="14" width="6" height="8" rx="1.5" fill="#f5b800"/></svg>',
  tax: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="#2b8a3e"/><path d="M14 12h12M14 17h12M14 12c7 0 7 10 0 10l9 7" stroke="#fff" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  transport5: '<svg viewBox="0 0 40 40"><rect x="9" y="5" width="22" height="24" rx="5" fill="#2b1d12"/><rect x="12" y="9" width="16" height="8" rx="2" fill="#a5d8ff"/><circle cx="14" cy="23" r="2" fill="#f5b800"/><circle cx="26" cy="23" r="2" fill="#f5b800"/><path d="M13 30l-4 6M27 30l4 6" stroke="#2b1d12" stroke-width="3" stroke-linecap="round"/></svg>',
  transport23: '<svg viewBox="0 0 40 40"><path d="M20 4c2 0 3 2 3 5v7l12 7v4l-12-3v7l4 3v3l-7-2-7 2v-3l4-3v-7L5 27v-4l12-7V9c0-3 1-5 3-5z" fill="#2563e0"/></svg>',
  utility11: '<svg viewBox="0 0 40 40"><path d="M23 3L9 23h10l-3 14 15-21H21z" fill="#f5b800" stroke="#b07f00" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  utility32: '<svg viewBox="0 0 40 40"><path d="M20 4c6 9 11 15 11 21a11 11 0 0 1-22 0c0-6 5-12 11-21z" fill="#1c7ed6"/><path d="M15 25a5 5 0 0 0 5 5" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg>'
};


export const fmt = n => '₹' + Math.round(n).toLocaleString('en-IN');

export function gridPos(i) {
  if (i <= 9) return [10, 10 - i];
  if (i <= 18) return [10 - (i - 9), 1];
  if (i <= 27) return [1, 1 + (i - 18)];
  return [1 + (i - 27), 10];
}

export function sideOf(i) {
  if (i % 9 === 0) return 'corner';
  if (i < 9) return 'bottom';
  if (i < 18) return 'left';
  if (i < 27) return 'top';
  return 'right';
}

export function iconFor(i) {
  const sq = SQUARES[i];
  return ICONS[sq.t + i] || ICONS[sq.t] || '';
}
