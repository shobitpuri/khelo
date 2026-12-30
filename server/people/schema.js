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
  );`
];
