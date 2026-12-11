import { readdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : '@electric-sql/pglite');
const db = new PGlite();
try {
  await db.exec(`
    create schema auth;
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid
    $$;
    grant usage on schema auth to authenticated;
    create publication supabase_realtime;
  `);
  const migrationDir = new URL('../migrations/', import.meta.url);
  // The embedded PostgreSQL build has no pg_cron worker. Call both jobs directly below.
  for (const name of (await readdir(migrationDir)).filter(name => name.endsWith('.sql') && !name.endsWith('_cron.sql')).sort()) {
    await db.exec(await readFile(new URL(name, migrationDir), 'utf8'));
  }
  const a = '10000000-0000-0000-0000-000000000001';
  const b = '10000000-0000-0000-0000-000000000002';
  const c = '10000000-0000-0000-0000-000000000003';
  const one = async (sql, values) => (await db.query(sql, values)).rows[0];
  const rpc = async (sql, values) => (await one(sql, values)).result;
  await db.query('insert into auth.users values ($1), ($2), ($3)', [a,b,c]);
  await db.query(`insert into profiles(id,alias,age_confirmed_at) values
    ($1,'Someone A',now()),($2,'Someone B',now()),($3,'Someone C',null)`, [a,b,c]);
  const assume = async id => {
    await db.exec('set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  };
  await assume(a);
  assert.deepEqual((await db.query('select id from profiles')).rows, [{id:a}]);
  await assert.rejects(db.query("update profiles set alias='Unsafe'"), /permission denied/);
  await db.exec('reset role');
  console.log('PASS profile RLS');
  const join = (id, interests = '{music}') => rpc("select find_match($1,'cafe',$2::text[]) result", [id, interests]);
  await assert.rejects(join(c), /age-required/);
  assert.deepEqual(await join(a), {status:'waiting'});
  const match = await join(b);
  assert.equal(match.status,'matched');
  assert.equal((await join(a)).roomId, match.roomId);
  await assume(a);
  assert.deepEqual((await db.query('select user_id from room_members')).rows, [{user_id:a}]);
  assert.equal((await db.query('select a_alias from rooms')).rows[0].a_alias,'Someone A');
  await assert.rejects(join(a), /permission denied/);
  await db.exec('reset role');
  await assume(c);
  assert.equal((await db.query('select id from rooms')).rows.length,0);
  await db.exec('reset role');
  console.log('PASS authenticated matching, room recovery and member isolation');
  const send = (id, text) => rpc('select send_message($1,$2,$3) result', [id, match.roomId, text]);
  await assert.rejects(send(c,'outsider'),/not-member/);
  assert.equal((await send(a,'hello')).sender,'a');
  assert.equal((await send(b,'hi')).sender,'b');
  await send(a,'same');
  await send(a,'same');
  await assert.rejects(send(a,'same'),/spam/);
  await send(a,'next');
  await send(a,'again');
  await assert.rejects(send(a,'one too many'),/rate-limited/);
  await assume(c);
  assert.equal((await db.query('select id from messages')).rows.length,0);
  await db.exec('reset role');
  console.log('PASS bidirectional send, membership and atomic send limits');
  const report = () => rpc("select report_peer($1,$2,'reporter-hash','reported-hash','spam',null) result", [a,match.roomId]);
  await report();
  await report();
  assert.equal((await one('select count(*)::int total from report_snapshots')).total,1);
  const snapshot = await one('select messages, extract(day from expire_at-created_at)::int days from report_snapshots');
  assert.equal(snapshot.messages.at(-1).text,'again');
  assert.equal(snapshot.days,7);
  await db.exec("update recent_pairs set until = now()-interval '1 second'");
  await rpc('select block_peer($1,$2) result',[a,match.roomId]);
  await assert.rejects(send(b,'left?'),/peer-left/);
  assert.deepEqual(await join(b),{status:'waiting'});
  assert.deepEqual(await join(a),{status:'waiting'});
  assert.equal((await one('select count(*)::int total from rooms')).total,0);
  console.log('PASS moderation snapshot deduplication, block and room deletion');
  await db.query('update profiles set age_confirmed_at = now() where id = $1',[c]);
  const beach = id => rpc("select find_match($1,'beach',array['tech']) result",[id]);
  await beach(a);
  const fresh = await beach(c);
  await db.query("update room_members set last_active = now()-interval '3 minutes 1 second' where user_id=$1 and room_id=$2", [a,fresh.roomId]);
  await rpc('select sweep() result');
  assert.equal((await one('select a_afk from rooms where id=$1',[fresh.roomId])).a_afk,true);
  await rpc('select heartbeat($1,$2,true) result',[a,fresh.roomId]);
  assert.equal((await one('select a_afk from rooms where id=$1',[fresh.roomId])).a_afk,false);
  await db.query("update room_members set last_seen = now()-interval '61 seconds' where user_id=$1 and room_id=$2",[a,fresh.roomId]);
  await rpc('select expire_partner($1,$2) result',[c,fresh.roomId]);
  assert.equal((await one('select a_exit_reason from rooms where id=$1',[fresh.roomId])).a_exit_reason,'disconnected');
  await db.query("update room_members set last_active = now()-interval '10 minutes 1 second' where user_id=$1 and room_id=$2", [c,fresh.roomId]);
  await rpc('select sweep() result');
  assert.equal(await one('select id from rooms where id=$1',[fresh.roomId]),undefined);
  await db.exec("update report_snapshots set expire_at=now()-interval '1 second'");
  await rpc('select purge() result');
  assert.equal((await one('select count(*)::int total from report_snapshots')).total,0);
  console.log('PASS disconnect, idle state, room cleanup and report expiry');
  await db.exec("update recent_pairs set until=now()-interval '1 second'");
  await beach(a);
  const cardsRoom = await beach(c);
  const reserve = id => rpc('select reserve_icebreaker_ai($1,$2) result',[id,cardsRoom.roomId]);
  assert.equal(await reserve(a),true);
  assert.equal(await reserve(c),false);
  const cards = JSON.stringify([{id:'one',text:'Favourite book?',source:'mock'},{id:'more',text:'More',source:'more'}]);
  await rpc('select set_icebreaker($1,$2,$3,null) result',[a,cardsRoom.roomId,cards]);
  await assume(c);
  assert.equal((await one('select icebreaker from rooms where id=$1',[cardsRoom.roomId])).icebreaker[0].id,'one');
  await assert.rejects(db.query('select pool from room_icebreaker_pools'),/permission denied/);
  await db.exec('reset role');
  const pick = (id,text) => rpc('select send_icebreaker($1,$2,$3,$4) result',[c,cardsRoom.roomId,id,text]);
  await assert.rejects(pick('more','More'),/invalid-card/);
  await assert.rejects(pick('one','Changed'),/invalid-card/);
  assert.equal((await pick('one','Favourite book?')).kind,'deck');
  assert.equal((await one('select icebreaker from rooms where id=$1',[cardsRoom.roomId])).icebreaker,null);
  await assert.rejects(pick('one','Favourite book?'),/invalid-card/);
  console.log('PASS shared icebreaker, AI cooldown, and single atomic card use');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
