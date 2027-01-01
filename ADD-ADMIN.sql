-- Run in Supabase > SQL Editor. Change the two values below there, not in this file.
-- Running it again with the same email resets that password.
create extension if not exists pgcrypto;

insert into "Staff" (id, name, email, "passwordHash", role, active, "updatedAt")
values (
  gen_random_uuid()::text,
  'Admin',
  lower('YOUR_GMAIL@gmail.com'),
  crypt('YOUR_PASSWORD', gen_salt('bf', 10)),
  'OWNER', true, now()
)
on conflict (email) do update
set "passwordHash" = excluded."passwordHash", role = 'OWNER', active = true, "updatedAt" = now();
