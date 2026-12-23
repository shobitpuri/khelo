import { createKit } from '../kit/kit.js';

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'rmcs-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const ROLES = [
    { key: 'raja', name: 'Raja', points: 1000, color: '#d99a00', icon: '👑', tip: 'Sit back. You get 1000 points.' },
    { key: 'mantri', name: 'Mantri', points: 800, color: '#2563e0', icon: '📜', tip: 'Find the Chor to keep your 800 points.' },
    { key: 'chor', name: 'Chor', points: 0, color: '#e03a3e', icon: '🦹', tip: 'Act innocent! If the Mantri picks wrong, you take their 800.' },
    { key: 'sipahi', name: 'Sipahi', points: 500, color: '#1e9e57', icon: '🛡️', tip: 'Keep a straight face. You get 500 points.' }
  ];
  const GAME = {
    title: 'Raja Mantri Chor Sipahi',
    logo: '<svg viewBox="0 0 40 40" width="38" height="38"><g transform="rotate(-12 14 22)"><rect x="5" y="10" width="17" height="22" rx="3" fill="#fffaf0"/><text x="13.5" y="26" font-size="12" text-anchor="middle">👑</text></g><g transform="rotate(10 26 20)"><rect x="18" y="8" width="17" height="22" rx="3" fill="#f5b800"/><text x="26.5" y="23" font-size="12" font-weight="800" text-anchor="middle" fill="#2b1d00" font-family="Baloo 2,sans-serif">?</text></g></svg>',
    lead: 'Four secret chits: Raja, Mantri, Chor and Sipahi. The Mantri has to catch the Chor.',
    min: 4,
    max: 4,
    defaultCpus: 3,
    levels: false,
    cpuLabel: 'Computer players',
    note: 'Chits are secret, so on one screen you play with three computer players. To play with family, use big picture mode: everyone sees their own chit on their phone.',
    startLabel: 'Deal the chits',
    options: [{ key: 'rounds', label: 'Rounds', sub: 'Chits dealt in the game', choices: [['5', 5], ['8', 8], ['12', 12]], value: 8 }],
    rules: `<ul>
      <li>Each round the four chits are shuffled and everyone secretly gets one: <b>Raja</b> 1000, <b>Mantri</b> 800, <b>Sipahi</b> 500 and <b>Chor</b> 0.</li>
      <li>The Raja shows their chit and calls: “Mantri, find the Chor!” The Mantri shows theirs too.</li>
      <li>The Mantri picks one of the other two players. Catch the Chor and the points stay as they are.</li>
      <li>Pick the Sipahi by mistake and the Mantri and Chor swap: the Chor gets 800 and the Mantri gets nothing.</li>
      <li>Highest total after the last round wins.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, cpuDelay });
  const { colorOf, esc, finish, game, randomInt, render, save, say, sfx, shuffle, winsText } = kit;

  const rounds = G => (G.rules && G.rules.rounds) || 8;
  const roleOf = (G, pi) => ROLES[G.roles[pi]];
  const holder = (G, key) => G.roles.findIndex(r => ROLES[r].key === key);
  const pointsText = n => `${n.toLocaleString('en-IN')} pts`;

  /* ---------- rules ---------- */

  function setupGame(G) {
    G.totals = G.players.map(() => 0);
    G.round = 0;
    G.history = [];
    deal(G);
  }

  function deal(G) {
    G.round += 1;
    G.roles = shuffle([0, 1, 2, 3]);
    G.phase = 'deal';
    G.pick = -1;
    G.caught = false;
    G.turn = holder(G, 'raja');
    say(`Round ${G.round}: the chits are dealt. Look at yours!`);
    sfx.deal();
  }

  function reveal(G) {
    G.phase = 'guess';
    const raja = holder(G, 'raja');
    const mantri = holder(G, 'mantri');
    G.turn = mantri;
    say(`${G.players[raja].name} is the Raja: "${G.players[mantri].name}, my Mantri, find the Chor!"`);
    online.event({ big: 'FIND THE CHOR!', text: `${G.players[mantri].name} is the Mantri`, color: ROLES[1].color, ids: [G.players[mantri].id] });
    sfx.card();
    render();
    save();
  }

  function suspects(G) {
    return G.players.map((p, pi) => pi).filter(pi => ['chor', 'sipahi'].includes(roleOf(G, pi).key));
  }

  function accuse(G, pi, target) {
    if (G.phase !== 'guess' || pi !== holder(G, 'mantri') || !suspects(G).includes(target)) return;
    const mantri = G.players[pi];
    const chor = holder(G, 'chor');
    G.pick = target;
    G.caught = target === chor;
    G.phase = 'result';
    const earned = G.players.map((p, k) => {
      const key = roleOf(G, k).key;
      if (key === 'mantri') return G.caught ? 800 : 0;
      if (key === 'chor') return G.caught ? 0 : 800;
      return roleOf(G, k).points;
    });
    earned.forEach((n, k) => { G.totals[k] += n; });
    G.history.push(earned);
    if (G.caught) {
      say(`${mantri.name} caught the Chor: ${G.players[chor].name}!`);
      online.event({ big: 'CAUGHT!', text: `${G.players[chor].name} was the Chor`, color: ROLES[1].color, ids: [mantri.id] });
      sfx.good();
    } else {
      say(`Wrong! ${G.players[target].name} is the Sipahi. ${G.players[chor].name} the Chor takes the Mantri's 800.`);
      online.event({ big: 'ESCAPED!', text: `${G.players[chor].name} was the Chor`, color: ROLES[2].color, ids: [G.players[chor].id] });
      sfx.bad();
    }
    if (G.round >= rounds(G)) {
      const order = G.players.map((p, k) => k).sort((a, b) => G.totals[b] - G.totals[a]);
      finish(order, winsText(G.players[order[0]].name), k => pointsText(G.totals[k]));
      return;
    }
    render();
    save();
  }

  /* ---------- the computer and the pace of the game ---------- */

  function cpuTurn(G) {
    if (G.over) return -1;
    if (G.phase === 'guess') return G.players[G.turn].cpu ? G.turn : -1;
    return G.turn;
  }

  function cpuDelay(G) {
    if (G.phase === 'deal') return 3200;
    if (G.phase === 'guess') return 2200 + randomInt(1600);
    return 4200;
  }

  function cpuPlay(G, pi) {
    if (G.phase === 'deal') reveal(G);
    else if (G.phase === 'guess') accuse(G, pi, suspects(G)[randomInt(2)]);
    else {
      deal(G);
      render();
      save();
    }
  }

  /* ---------- views ---------- */

  function shownRole(G, pi, viewer) {
    if (G.phase === 'result' || pi === viewer) return roleOf(G, pi);
    if (G.phase === 'guess' && ['raja', 'mantri'].includes(roleOf(G, pi).key)) return roleOf(G, pi);
    return null;
  }

  function seatInfo(G, pi) {
    const role = shownRole(G, pi, -1);
    return { sub: pointsText(G.totals[pi]), tag: role ? role.name : '', count: 0, on: !G.over && G.phase === 'guess' && G.turn === pi };
  }

  function renderCenter(G) {
    const me = kit.viewer();
    const chits = G.players.map((p, pi) => {
      const role = shownRole(G, pi, me);
      const suspect = G.phase === 'guess' && !role && suspects(G).includes(pi);
      const picked = G.phase === 'result' && G.pick === pi ? (G.caught ? ' caught' : ' wrong') : '';
      const earned = G.phase === 'result' ? `<em>+${G.history[G.history.length - 1][pi]}</em>` : '';
      const face = role
        ? `<span class="chit up" style="--rc:${role.color}"><i>${role.icon}</i><b>${role.name}</b>${earned}</span>`
        : `<span class="chit${suspect ? ' suspect' : ''}"><i>?</i></span>`;
      return `<div class="chitseat${picked}" style="--c:${colorOf(pi)}">${face}<small>${esc(p.name)}</small></div>`;
    }).join('');
    return `<div class="chits" data-phase="${G.phase}">${chits}</div><p class="rmround">Round ${G.round} of ${rounds(G)}</p>`;
  }

  function phoneView(pi) {
    const G = game();
    const role = roleOf(G, pi);
    const isMantri = role.key === 'mantri';
    const live = !G.over && G.phase === 'guess' && isMantri;
    const prompts = {
      deal: 'Keep your chit secret!',
      guess: isMantri ? 'Who is the Chor? Pick one' : role.key === 'chor' ? 'Act innocent…' : 'The Mantri is choosing',
      result: G.pick === pi ? (G.caught ? 'Caught!' : 'Phew, not you!') : ''
    };
    return {
      me: { name: G.players[pi].name, color: colorOf(pi), sub: pointsText(G.totals[pi]) },
      turn: live,
      status: G.msg,
      prompt: prompts[G.phase] || '',
      board: { kind: 'role', title: `Round ${G.round} · your chit`, name: `${role.icon} ${role.name}`, sub: role.tip, color: role.color },
      buttons: live ? suspects(G).map(target => ({ label: `${G.players[target].name} is the Chor`, act: { a: 'accuse', target } })) : []
    };
  }

  function phoneAct(pi, action) {
    const G = game();
    if (G && action.a === 'accuse') accuse(G, pi, action.target);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
