import { placesStartingWith } from '../shared/places.js';

const NAMES = 'Aarav Aditi Akash Amit Ananya Anjali Arjun Asha Bhavna Bharat Bobby Chandni Chetan Chirag Deepak Deepika Divya Dev Ekta Esha Eshan Faisal Farah Fatima Gauri Gaurav Geeta Hari Harsh Heena Indira Ishaan Isha Jatin Jaya Jyoti Kabir Kavya Karan Lata Lakshmi Lalit Manav Meera Mohan Naina Neha Nikhil Om Omkar Pooja Priya Rahul Raj Ravi Riya Rohan Sachin Sana Sita Tanvi Tara Tarun Uday Uma Usha Varun Vidya Vikram Waqar Wasim Yash Yamini Zara Zoya Zubin Alice Ben Charlie Daniel Emma Fiona George Hannah Ivan Jack Kate Liam Mia Noah Olivia Peter Quentin Quincy Rachel Sam Tom Ursula Victor William Xavier Ximena Yusuf Zack'.split(' ');

const ANIMALS = 'Alligator Ant Antelope Ape Armadillo Baboon Badger Bat Bear Beaver Bee Bison Buffalo Butterfly Camel Cat Cheetah Chicken Chimpanzee Cobra Cow Crab Crocodile Crow Deer Dingo Dog Dolphin Donkey Dove Duck Eagle Eel Elephant Emu Falcon Ferret Flamingo Fox Frog Gazelle Gecko Giraffe Goat Goose Gorilla Hamster Hare Hawk Hedgehog Hippo Horse Hyena Ibex Iguana Impala Jackal Jaguar Jellyfish Kangaroo Kingfisher Koala Kiwi Langur Leopard Lion Lizard Llama Lobster Mongoose Monkey Moose Mouse Mule Newt Nightingale Octopus Ostrich Otter Owl Ox Panda Panther Parrot Peacock Pelican Penguin Pig Pigeon Porcupine Python Quail Quokka Rabbit Raccoon Rat Rhino Robin Salmon Seal Shark Sheep Snake Sparrow Squirrel Swan Tiger Tortoise Toucan Turtle Urial Uakari Vulture Viper Walrus Whale Wolf Wombat Woodpecker Xerus Yak Yellowjacket Zebra'.split(' ');

const THINGS = 'Apron Axe Ball Basket Bed Bell Book Bottle Bucket Candle Chair Clock Comb Cup Desk Diary Door Drum Earring Egg Envelope Eraser Fan Flute Fork Frame Glass Glove Guitar Hammer Hat Helmet Ice tray Ink Iron Jacket Jar Jug Kettle Key Kite Knife Ladder Lamp Lock Mat Mirror Mug Nail Napkin Needle Net Oven Oar Pan Pen Pencil Pillow Plate Quilt Quiver Radio Ring Rope Ruler Saucer Scissors Shoe Spoon Table Tap Torch Towel Umbrella Utensil Vase Violin Vest Wallet Watch Whistle Window Xylophone X-ray Yarn Yo-yo Zip Zipper'.split(' ');

const FOODS = 'Aloo paratha,Apple,Banana,Biryani,Bread,Burger,Cake,Chapati,Cheese,Chole,Dal,Dosa,Dhokla,Egg curry,Eclair,Falooda,Fries,Gajar halwa,Grapes,Gulab jamun,Halwa,Honey,Idli,Ice cream,Jalebi,Jam,Kachori,Kheer,Khichdi,Laddoo,Lassi,Mango,Momos,Naan,Noodles,Omelette,Orange,Pakora,Paneer,Pizza,Poha,Quiche,Rasgulla,Rice,Rajma,Samosa,Sandwich,Tea,Toast,Upma,Uttapam,Vada,Vada pav,Waffle,Watermelon,Xacuti,Yogurt,Zarda'.split(',');

const TAKES = { name: NAMES, animal: ANIMALS, thing: THINGS, food: FOODS };

export const CATEGORIES = [
  { key: 'name', label: 'Name' },
  { key: 'place', label: 'Place' },
  { key: 'animal', label: 'Animal' },
  { key: 'thing', label: 'Thing' },
  { key: 'food', label: 'Food' }
];

export function answersFor(category, letter) {
  if (category === 'place') return placesStartingWith(letter);
  const first = letter.toLowerCase();
  return (TAKES[category] || []).filter(word => word[0].toLowerCase() === first);
}

export function isKnown(category, letter, text) {
  const clean = text.trim().toLowerCase();
  return answersFor(category, letter).some(word => word.toLowerCase() === clean);
}
