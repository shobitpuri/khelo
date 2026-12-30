/* A database from every older version gets the new tables, and keeps what is in it. */
import { createDatabase } from '../../server/people/database.js';
import { createOwner } from '../../server/people/owner.js';
import { STEPS } from '../../server/people/schema.js';
import { pretendDatabase } from './pretend_database.mjs';

let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail)?.slice(0, 400)}`}`);
}

for (let from = 1; from <= STEPS.length; from++) {
  const pretend = await pretendDatabase(8176);
  await pretend.db.exec('create table steps (step int primary key, taken timestamptz not null default now())');
  for (let step = 0; step < from; step++) {
    await pretend.db.exec(STEPS[step]);
    await pretend.db.query('insert into steps (step) values ($1)', [step]);
  }
  await pretend.db.exec("insert into people (name, key, password) values ('Asha', 'asha', 'x'); insert into resets (person) select id from people");
  const db = createDatabase({ url: pretend.url, most: 1 });
  await db.whenReady();
  const { count } = await db.one('select count(*) as count from steps');
  const owner = createOwner({ db });
  const { people } = await owner.list({});
  const asking = await owner.asking();
  const { code } = await owner.makeCode(people[0].id);
  check(`from step ${from}: every step is there, and Asha too`, count === STEPS.length && people[0].name === 'Asha' && asking.length === 1 && !!code && (await owner.history()).length === 1, [count, people, asking]);
  await db.close();
  await pretend.close();
}

console.log(`${failed} problems`);
process.exit(failed ? 1 : 0);
