/* Everything written in Zindagi. All our own words. Money in rupees. */

const LAKH = 100000;

export function rupees(amount) {
  const size = Math.abs(amount);
  const text = size >= LAKH ? `${+(size / LAKH).toFixed(2)} lakh` : size.toLocaleString('en-IN');
  return `${amount < 0 ? '−' : ''}₹${text}`;
}

/* name, picture, salary */
export const CAREERS = Object.fromEntries([
  ['chai', 'Chai stall owner', 'cup', 80000],
  ['auto', 'Auto driver', 'auto', 70000],
  ['dj', 'Wedding DJ', 'headphone', 90000],
  ['coach', 'Cricket coach', 'cricket', 80000],
  ['chef', 'Dhaba chef', 'curry', 80000],
  ['tailor', 'Tailor to the stars', 'sari', 70000],
  ['video', 'Video creator', 'video', 100000],
  ['guide', 'Fort tour guide', 'fort', 70000],
  ['photo', 'Wedding photographer', 'camera', 90000],
  ['actor', 'TV serial actor', 'mask', 100000]
].map(([id, name, art, salary]) => [id, { id, name, art, salary, degree: false }]));

export const DEGREES = Object.fromEntries([
  ['doctor', 'Doctor', 'stethoscope', 120000],
  ['coder', 'Software engineer', 'laptop', 110000],
  ['lawyer', 'Lawyer', 'scales', 110000],
  ['pilot', 'Pilot', 'plane', 120000],
  ['space', 'Rocket scientist', 'rocket', 110000],
  ['teacher', 'Teacher', 'apple', 90000],
  ['architect', 'Architect', 'crane', 100000],
  ['vet', 'Vet', 'paw', 90000],
  ['accounts', 'Chartered accountant', 'abacus', 100000],
  ['officer', 'District collector', 'office', 100000]
].map(([id, name, art, salary]) => [id, { id, name, art, salary, degree: true }]));

export const careerOf = id => CAREERS[id] || DEGREES[id];

/* price, then what it sells for on odd and on even */
export const HOUSES = Object.fromEntries([
  ['barsati', 'Rooftop barsati', 'hut', 1, 0.8, 1.6],
  ['chawl', 'Room with 14 neighbours', 'flats', 1, 1.2, 1.4],
  ['tree', 'Tree house in Wayanad', 'tree', 1.5, 0.6, 3],
  ['flat', '1 BHK, lift coming soon', 'office', 1.5, 1.4, 2.2],
  ['nana', 'Nana ji’s old house', 'oldhouse', 2, 2.2, 2.8],
  ['cottage', 'Cottage in Manali', 'mountain', 2.5, 2, 4],
  ['goa', 'Beach shack in Goa', 'beach', 2.5, 2.2, 3.8],
  ['boat', 'Houseboat in Alleppey', 'boat', 3, 2.4, 4.6],
  ['farm', 'Farmhouse in Punjab', 'tractor', 3, 3.2, 3.8],
  ['smart', 'Smart flat in Bengaluru', 'robot', 3.5, 3, 5],
  ['haveli', 'Haveli in Jaipur', 'fort', 4, 3.8, 5.4],
  ['sea', 'Sea view in Mumbai', 'city', 5, 4.6, 7]
].map(([id, name, art, price, odd, even]) => [id, { id, name, art, price: price * LAKH, odd: Math.round(odd * LAKH), even: Math.round(even * LAKH) }]));

/* get or pay from the bank, each from every player, give to every player, duel: the higher spin wins it */
export const PETS = [
  ['Sheru, the street’s boss', 'dog', 'He fights the neighbour’s dog for the best spot.', { duel: 50000 }],
  ['Billo, a very proud cat', 'cat', 'She knocks a vase off the table. It was not yours.', { pay: 20000 }],
  ['Mithu, a parrot', 'parrot', 'He repeats a stock tip he heard. It works.', { get: 50000 }],
  ['Turbo, a tortoise', 'turtle', 'He enters a race. Somebody has to run against him.', { duel: 50000 }],
  ['Goldie, a goldfish', 'fish', 'She forgets she has eaten. You keep buying food.', { pay: 10000 }],
  ['Chulbul, a rabbit', 'rabbit', 'The neighbours’ children pay to pet him.', { each: 10000 }],
  ['Rani, a cow', 'cow', 'Fresh milk for the whole colony.', { get: 40000 }],
  ['Gabbar, a goat', 'goat', 'He ate the neighbours’ garden. And the fence.', { give: 10000 }],
  ['Pappu, a pigeon', 'pigeon', 'He came with the balcony. He is not leaving.', { get: 20000 }],
  ['Moti, a retired police dog', 'dog', 'He finds the gold your nani hid.', { get: 60000 }]
].map(([name, art, text, does]) => ({ name, art, text, does }));

export const ACTIONS = [
  ['Diwali bonus', 'firecracker', 'And a box of soan papdi, of course.', { get: 50000 }],
  ['The soan papdi returns', 'gift', 'You pass the box on. So does everybody else.', { each: 10000 }],
  ['Traffic fine', 'light', '“But the light was orange, sir.”', { pay: 20000 }],
  ['Your reel goes viral', 'video', 'Eleven million people saw you fall off a scooter.', { get: 80000 }],
  ['Monsoon', 'rain', 'The ceiling is now a shower.', { pay: 40000 }],
  ['Cousin’s wedding', 'dance', 'Six functions, six outfits.', { pay: 50000 }],
  ['Kaun banega lakhpati', 'tv', 'You knew the answer. You also shouted it.', { spin: 10000 }],
  ['Gully cricket final', 'cricket', 'Loser fetches the ball from the scary uncle’s house.', { duel: 50000 }],
  ['Uncle’s sure-shot scheme', 'chart', '“Double in six months, beta.”', { pay: 60000 }],
  ['Mutual funds are subject to', 'chart', 'Market risks. Today the market likes you.', { get: 70000 }],
  ['Tax refund', 'rupee', 'Nobody knows why. Nobody asks.', { get: 40000 }],
  ['Income tax', 'receipt', 'They found the shoebox.', { pay: 50000 }],
  ['Phone in the bucket', 'phone', 'Rice did not help. You ate the rice.', { pay: 30000 }],
  ['Antakshari night', 'mic', 'Pick someone who can’t sing either.', { duel: 40000 }],
  ['Gold prices rise', 'ring', 'Your mother was right all along.', { get: 60000 }],
  ['Goa plan finally happens', 'beach', 'Three years in the group chat, two days in Goa.', { pay: 40000 }],
  ['Raksha bandhan', 'ribbon', 'Everybody has to pay up.', { each: 20000 }],
  ['Kite duel', 'kite', 'The best manja in the colony wins.', { duel: 50000 }],
  ['Aunty’s kitty party', 'cup', 'It was your turn to win the pot.', { get: 50000 }],
  ['Landlord aunty', 'oldhouse', 'She saw the nail in the wall.', { pay: 20000 }],
  ['You find ₹10 in an old kurta', 'rupee', 'And a lottery ticket behind it.', { get: 60000 }],
  ['Sangeet choreography', 'dance', 'You teach everybody the steps. For a fee.', { each: 20000 }],
  ['Pani puri challenge', 'plate', 'Forty-one plates. Someone thinks they can beat that.', { duel: 40000 }],
  ['Power cut', 'candle', 'The inverter picked today to retire.', { pay: 20000 }],
  ['Housefull', 'popcorn', 'You sell your extra tickets to everyone here.', { each: 10000 }],
  ['Second-hand scooter', 'scooter', '“Only driven by a doctor, on Sundays.”', { pay: 30000 }],
  ['Exam topper', 'trophy', 'The coaching centre puts your face on a bus.', { get: 50000 }],
  ['Paper cup startup', 'rocket', 'Investors cry. Happy tears.', { spin: 15000 }],
  ['Treat!', 'curry', 'Good news in the family. You know what that means.', { give: 10000 }],
  ['Train reservation', 'train', 'Waiting list 212, confirmed. A miracle.', { get: 30000 }]
].map(([name, art, text, does]) => ({ name, art, text, does }));

/* The little stories on the road, in the order of the squares: text, picture, money. */
export const STORIES = [
  ['First day in the hostel. Everyone borrows your charger.', 'phone', -10000],
  ['Maggi for dinner, thirty days in a row.', 'noodles', 20000],
  ['College fest. Your band plays, people stay.', 'guitar', 30000],
  ['You bunk a class. It was the one with the attendance.', 'sleep', -20000],
  ['Farewell party. You cry, then dance, then cry.', 'dance', -10000],
  ['You fix the boss’s phone by turning it off and on.', 'phone', 30000],
  ['Rickshaw meter “not working”.', 'auto', -10000],
  ['The office potluck. You brought chips and won.', 'plate', 20000],
  ['Weekend cricket. One window, one very loud neighbour.', 'cricket', -20000],
  ['You rent your balcony for a film shoot.', 'camera', 50000],
  ['Weekend trek. The shoes give up before you.', 'mountain', -20000],
  ['Night class. The teacher falls asleep first.', 'sleep', 10000],
  ['Midnight chai for the whole batch.', 'cup', -10000],
  ['You learn guitar. The neighbours pay you to stop.', 'guitar', 20000],
  ['Lost in the mela. You come home with a trophy.', 'trophy', 40000],
  ['You sell the old scooter. It starts for the buyer.', 'scooter', 40000],
  ['School admission. They interview the parents.', 'apple', -50000],
  ['Annual day. Your little tree has one line, and nails it.', 'tree', 20000],
  ['A trip alone. You talk to a goat for an hour.', 'goat', -20000],
  ['Family photo, take 46.', 'camera', -20000],
  ['You open a small café with an app. The app crashes.', 'laptop', -100000],
  ['Your pickle brand is in every shop.', 'jar', 300000],
  ['A film star copies your look.', 'glasses', 200000],
  ['You buy a cricket team. A very small one.', 'cricket', -100000],
  ['Your podcast has one listener. He is rich.', 'mic', 300000],
  ['Somebody else had the same idea. Yesterday.', 'chart', -100000],
  ['Fixed deposit matures. You feel very grown up.', 'rupee', 30000],
  ['You water the plants. That is the whole story.', 'tree', 10000]
].map(([text, art, money]) => ({ text, art, money }));

/* What the squares are called, and their picture. */
export const SQUARE_NAMES = {
  start: ['The start', 'flag'],
  payday: ['Payday', 'rupee'],
  action: ['Action card', 'bolt'],
  house: ['A house for sale', 'house'],
  pet: ['A new pet', 'paw'],
  baby: ['A baby', 'baby'],
  twins: ['Twins', 'bottle'],
  lucky: ['Lucky wheel', 'clover'],
  graduation: ['Graduation', 'cap'],
  wedding: ['The wedding', 'ring'],
  night: ['Night school', 'moon'],
  family: ['A family?', 'pram'],
  babies: ['The good news', 'baby'],
  risk: ['Play it safe?', 'dice'],
  retirement: ['Retirement', 'chair']
};

/* Where the road splits: two roads, and what they mean. */
export const FORKS = {
  start: [
    { road: 'college', art: 'cap', label: 'College', sub: 'Pay ₹1 lakh, earn more later' },
    { road: 'work', art: 'office', label: 'Work', sub: 'A job and a salary now' }
  ],
  night: [
    { road: 'evenings', art: 'moon', label: 'Night school', sub: 'Pay ₹1 lakh for a new career' },
    { road: 'straight', art: 'auto', label: 'Drive on', sub: 'Keep the job you have' }
  ],
  family: [
    { road: 'home', art: 'pram', label: 'Family road', sub: 'Room for children' },
    { road: 'free', art: 'palm', label: 'Free road', sub: 'Shorter, and more sleep' }
  ],
  risk: [
    { road: 'peaks', art: 'mountain', label: 'Risky road', sub: 'Win big, lose big' },
    { road: 'valley', art: 'tree', label: 'Safe road', sub: 'Slow and steady' }
  ]
};
