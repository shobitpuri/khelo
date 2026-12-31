import { GAMES } from '../../web/app/registry.js';
import { Refusal } from './accounts.js';
import { PUZZLES, readPlays } from './plays.js';

/* What somebody with an account can ask for, beyond the account itself. */

const isId = value => typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value);
const number = value => Number(value) || 0;

export function createRoutes({ allow, results, friends, boards, keeps, saves, places, notices, live }) {
  /* The names of whoever still has an account, and what guests called themselves. */
  const shownSeats = (seats, names, mine) => seats.map(({ account, name, cpu, left, place }) => ({ name: account ? names.get(account) || 'Someone' : name, cpu, left, place, me: account === mine }));

  async function history(person) {
    const rows = await results.historyOf(person.id);
    const names = await results.namesOf(rows.flatMap(({ seats }) => (seats || []).map(({ account }) => account)));
    return rows.map(({ seats, ...row }) => ({ ...row, seats: seats && shownSeats(seats, names, person.id) }));
  }

  async function keptGames(person) {
    const rows = await keeps.list(person);
    return Promise.all(rows.map(async ({ id, game, version, seats, code, saved }) => ({
      id,
      game,
      saved,
      old: !places.goesOn(game, version),
      live: code && await places.isPlayed(code, id) ? code : '',
      seats: seats.map(({ name, cpu, account }) => ({ name, cpu, me: account === person.id }))
    })));
  }

  return {
    /* What Home shows a number for, and achievements that are new. */
    async 'GET /me/news'({ person }) {
      const [kept, unread, awards] = await Promise.all([keeps.list(person), notices.unread(person), results.freshAwards(person.id)]);
      return { body: { keeps: kept.length, unread, awards } };
    },
    async 'GET /me/scores'({ person }) {
      const [numbers, awards, bests, played] = await Promise.all([results.numbersOf(person.id), results.awardsOf(person.id), results.bestsOf(person.id), history(person)]);
      return { body: { numbers, awards, bests, history: played } };
    },
    async 'GET /me/board'({ person, said }) {
      if (said.game && !Object.hasOwn(GAMES, said.game)) throw new Refusal('There is no such game.');
      return { body: await boards.board(person, said, PUZZLES) };
    },
    async 'POST /me/plays'({ person, said }) {
      await allow(`plays ${person.id}`, 200, 60);
      const awards = [];
      for (const play of readPlays(said)) awards.push(...await results.addOwn(person.id, play));
      return { body: { awards } };
    },

    'GET /me/friends': async ({ person }) => ({ body: await friends.list(person) }),
    async 'POST /me/friends'({ person, said }) {
      let asked = null;
      if (said.ask !== undefined || said.askId) {
        await allow(`friend ${person.id}`, 40, 60);
        asked = await friends.ask(person, { name: said.ask, id: said.askId });
        if (!asked.again) await notices.add([asked.id], { kind: asked.friends ? 'yes' : 'ask', by: person.id });
      }
      if (said.agree && (await friends.agree(person, number(said.agree))).length) await notices.add([number(said.agree)], { kind: 'yes', by: person.id });
      if (said.end) await friends.end(person, number(said.end));
      if (said.agree || said.end || asked) await notices.answered(person, number(said.agree || said.end || asked.id));
      live.changed([person.id, number(said.agree || said.end || (asked && asked.id))]);
      if (said.agree || (asked && asked.friends)) await results.giveAwards(person.id);
      return { body: { ...await friends.list(person), told: asked } };
    },

    'GET /me/online': async ({ person }) => ({ body: await live.online(person) }),
    'GET /me/notices': async ({ person }) => ({ body: { notices: await notices.list(person), ...await live.online(person) } }),
    async 'POST /me/notices'({ person }) {
      await notices.readAll(person);
      return { body: { unread: 0 } };
    },
    async 'POST /me/invite'({ person, said }) {
      await allow(`invite ${person.id}`, 40, 10);
      await notices.invite(person, said);
      return { body: { invited: true } };
    },

    'GET /me/keeps': async ({ person }) => ({ body: { keeps: await keptGames(person) } }),
    async 'POST /me/keeps'({ person, said }) {
      if (isId(said.leave)) await keeps.leave(person, said.leave);
      return { body: { keeps: await keptGames(person) } };
    },

    'GET /me/saves': async ({ person, said }) => ({ body: await saves.since(person, said.since) }),
    async 'POST /me/saves'({ person, said }) {
      await allow(`saves ${person.id}`, 2000, 60);
      return { body: await saves.put(person, said) };
    },

    async 'GET /me/copy'({ person }) {
      const { name, face, sees, shown, joined, id } = person;
      const [numbers, awards, bests, played, { friends: mine }, kept, { saves: saved }] = await Promise.all([results.numbersOf(id), results.awardsOf(id), results.bestsOf(id), history(person), friends.list(person), keptGames(person), saves.since(person, 0)]);
      return { body: { account: { name, face, sees, shown, joined }, numbers, awards, bests, lastGames: played, friends: mine.map(friend => friend.name), keptGames: kept, savedOnDevices: saved }, headers: { 'Content-Disposition': 'attachment; filename="khelo.json"' } };
    }
  };
}
