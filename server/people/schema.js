/* The tables, step by step. A step that has shipped never changes: add a new one below it. */

export const STEPS = [
  `create table people (
    id bigint generated always as identity primary key,
    name text not null,
    key text not null unique,
    password text not null,
    recovery bytea,
    face text not null default 'peacock',
    sees text not null default 'everyone' check (sees in ('everyone', 'friends', 'me')),
    blocked boolean not null default false,
    joined timestamptz not null default now(),
    seen timestamptz not null default now()
  );
  create table sessions (
    token bytea primary key,
    id bigint generated always as identity unique,
    person bigint not null references people on delete cascade,
    device text not null default '',
    began timestamptz not null default now(),
    seen timestamptz not null default now()
  );
  create index sessions_person on sessions (person);
  create table resets (
    person bigint primary key references people on delete cascade,
    asked timestamptz not null default now(),
    code bytea,
    until timestamptz,
    tries int not null default 0
  );
  create table tries (
    key text primary key,
    count int not null,
    until timestamptz not null
  );`,

  `create table matches (
    id bigint generated always as identity primary key,
    room text not null,
    round int not null,
    game text not null,
    ended timestamptz not null default now(),
    seconds int not null,
    seats jsonb not null,
    unique (room, round)
  );
  create table plays (
    id bigint generated always as identity primary key,
    person bigint not null references people on delete cascade,
    match bigint references matches on delete set null,
    key text not null,
    game text not null,
    how text not null check (how in ('room', 'own')),
    at timestamptz not null default now(),
    seconds int not null,
    players int not null,
    accounts int not null default 1,
    level int not null default 0,
    place int not null default 0,
    result int check (result in (-1, 0, 1)),
    variant text not null default '',
    points int,
    unique (person, key)
  );
  create index plays_person on plays (person, at desc);
  create index plays_match on plays (match);
  create index plays_week on plays (at) where how = 'room';
  create index plays_puzzles on plays (game, variant, points desc) where points is not null;
  create table awards (
    person bigint not null references people on delete cascade,
    award text not null,
    at timestamptz not null default now(),
    seen boolean not null default false,
    primary key (person, award)
  );
  create table friends (
    asker bigint not null references people on delete cascade,
    friend bigint not null references people on delete cascade,
    asked timestamptz not null default now(),
    agreed timestamptz,
    primary key (asker, friend),
    check (asker <> friend)
  );
  create index friends_friend on friends (friend);`,

  `create table keeps (
    id uuid primary key,
    game text not null,
    version int not null,
    state jsonb not null,
    seats jsonb not null,
    code text,
    saved timestamptz not null default now()
  );
  create table keepers (
    keep uuid not null references keeps on delete cascade,
    person bigint not null references people on delete cascade,
    primary key (keep, person)
  );
  create index keepers_person on keepers (person);
  create table saves (
    person bigint not null references people on delete cascade,
    name text not null,
    value text,
    rev bigint not null,
    at timestamptz not null default now(),
    primary key (person, name)
  );
  create sequence revs;`,

  `create table owner_log (
    id bigint generated always as identity primary key,
    at timestamptz not null default now(),
    what text not null,
    person bigint references people on delete cascade,
    detail text not null default ''
  );
  create index owner_log_person on owner_log (person);
  alter table resets alter column asked drop not null;`,

  `alter table people add column online timestamptz,
    add column doing text not null default '',
    add column shown text not null default 'everyone' check (shown in ('everyone', 'friends', 'nobody'));
  create table notices (
    id bigint generated always as identity primary key,
    person bigint not null references people on delete cascade,
    kind text not null,
    by bigint references people on delete cascade,
    game text not null default '',
    room text not null default '',
    at timestamptz not null default now(),
    read boolean not null default false
  );
  create index notices_person on notices (person, id desc);
  insert into notices (person, kind, by, at) select friend, 'ask', asker, asked from friends where agreed is null;`
];
