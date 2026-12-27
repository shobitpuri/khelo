/* What is written under the flaps, with its stars. Written for Khelo. */

const list = rows => rows.trim().split('\n').map(row => ({ stars: Number(row.trim()[0]), text: row.trim().slice(2) }));

export const FORTUNES = list(`
  5 You find a ₹500 note in an old pocket.
  5 Someone brings you mangoes. The good ones.
  5 You will win the next game. Tell nobody.
  5 A holiday is coming, and it is longer than you think.
  5 Somebody is about to give you very good news.
  5 One day you will be famous for something you do for fun.
  4 A friend you miss will call you this week.
  4 The last piece of cake will be yours.
  4 You get a window seat, with a view.
  4 Your next cup of chai will be perfect.
  4 A stranger will tell you that you look nice.
  4 Your team wins, in the last over.
  4 Something you lost comes back to you.
  4 You are going to laugh until your stomach hurts.
  3 You will be asked for advice. Say "it depends".
  3 Someone in this family is planning a surprise.
  3 You will get exactly what you order, only later.
  3 A long queue will suddenly become short for you.
  3 You will learn a new word and use it all day.
  3 An auntie will ask what you are doing with your life. Smile.
  3 A bird has its eye on your snack.
  3 Your next idea is better than it sounds.
  2 You will wave back at someone who was waving at somebody else.
  2 There will be coriander, whether you like it or not.
  2 You walk into a room and forget why.
  2 Somebody will finish your charger's battery and your patience.
  2 It will rain on the one day you wash the car.
  2 You will say "five minutes" and take forty.
  2 One sock will go on a journey without you.
  1 The biscuit falls into your tea. All of it.
  1 The phone is at 1%, and the charger is in the other room.
  1 You will be the one who does the dishes.
  1 Your ice cream looks at the floor with love.
  1 The remote is lost, and you were the last to have it.
`);

export const ANSWERS = list(`
  5 Yes. A hundred times yes.
  5 Yes, and sooner than you think.
  5 The stars, the moon and the neighbours all say yes.
  4 Yes, if you stop thinking about it.
  4 Looks good. Wear something nice.
  4 Yes, but take a snack with you.
  4 Of course. Was that really the question?
  4 Yes, right after a nap.
  3 Maybe. Ask again after chai.
  3 Toss a coin. You will know while it is in the air.
  3 Half yes, half no, fully interesting.
  3 It depends on who is asking.
  3 Your grandmother already knows the answer.
  3 Not today. Tomorrow looks better.
  2 The paper pretends it did not hear that.
  2 Only on a Sunday.
  2 Hmm. Don't tell anyone you asked.
  2 Sleep on it. Then sleep a little more.
  1 No. But nicely.
  1 No, and you knew that already.
  1 Not even with extra cheese.
  1 No, no and, to be sure, no.
`);

export const DARES = list(`
  3 Sing a song using only the word "potato".
  3 Tell a joke. If nobody laughs, tell another.
  3 Sell the nearest object as if it cost a crore.
  3 Dance for ten seconds without any music.
  3 Do your best impression of someone here. They must guess who.
  3 Speak like a news reader until your next turn.
  3 Say the alphabet backwards, as far as you can.
  3 Act out a film with no words until someone guesses it.
  3 Make up a two-line poem about the person on your left.
  3 Commentate the last minute of this game like a cricket final.
  2 Balance a book on your head and walk to the door and back.
  2 Say "red lorry, yellow lorry" five times, fast.
  2 Stand on one leg until everyone has counted to twenty.
  2 Keep a straight face for thirty seconds while others try to break it.
  2 Laugh like a film villain.
  2 Draw a cat with your eyes closed, and show everyone.
  2 Name ten fruits in ten seconds.
  2 Whisper everything you say until your next turn.
  2 Pat your head and rub your stomach for fifteen seconds.
  2 Do five squats, and count them in a silly voice.
  2 Say kaccha papad, pakka papad five times, fast.
  2 Tell everyone about your most embarrassing haircut.
  1 Say something kind about everyone who is playing.
  1 Do your happiest dance move once.
  1 Make the sound of three animals. No repeats.
  1 Give someone here a high five, even if it is through a screen.
  1 Tell everyone what you wanted to be when you were little.
  1 Show your best slow-motion run.
  1 Clap a rhythm. Everyone has to copy it.
  1 Smile with all your teeth for ten seconds.
`);
