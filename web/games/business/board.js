export const COLORS = ['red', 'green', 'yellow', 'blue'];
export const META = {
  red:    { label: 'Red',    c: 'var(--p-red)', d: '#a51f25', on: '#ffffff' },
  green:  { label: 'Green',  c: 'var(--p-green)', d: '#0f6b39', on: '#ffffff' },
  yellow: { label: 'Yellow', c: 'var(--p-yellow)', d: '#b07f00', on: '#2b1d00' },
  blue:   { label: 'Blue',   c: 'var(--p-blue)', d: '#163f9c', on: '#ffffff' }
};
export const GROUPS = {
  brown:  { label: 'Brown',  c: 'var(--p-brown)', house: 500 },
  sky:    { label: 'Sky',    c: 'var(--p-sky)', house: 500 },
  pink:   { label: 'Pink',   c: 'var(--p-pink)', house: 1000 },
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
