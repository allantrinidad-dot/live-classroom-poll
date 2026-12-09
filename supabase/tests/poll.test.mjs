import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import test from 'node:test'
import pg from 'pg'

const { Client } = pg
const localUrl = process.env.POLL_TEST_DATABASE_URL
if (!localUrl) throw new Error('Set POLL_TEST_DATABASE_URL to a disposable local PostgreSQL server.')

const server = new URL(localUrl)
if (!['postgres:', 'postgresql:'].includes(server.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(server.hostname) || server.search) {
  throw new Error('Use a local PostgreSQL connection URL without query parameters.')
}

async function connect(url) {
  const client = new Client({
    connectionString: url.href, connectionTimeoutMillis: 5000, statement_timeout: 15000,
  })
  await client.connect()
  return client
}

async function identity(client, id, role = 'authenticated') {
  await client.query(role === 'anon' ? 'set role anon' : 'set role authenticated')
  await client.query('select set_config($1, $2, false)', ['request.jwt.claim.sub', id ?? ''])
}

async function row(db, sql, args) {
  const result = await db.query(sql, args)
  assert.equal(result.rowCount, 1)
  return result.rows[0]
}

async function seeBlock(db, waiter, blocker) {
  const [{ pid: waiting }, { pid: blocking }] = await Promise.all([
    row(waiter, 'select pg_backend_pid() as pid'),
    row(blocker, 'select pg_backend_pid() as pid'),
  ])
  return async () => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const { blocked } = await row(db, 'select $2 = any(pg_blocking_pids($1)) as blocked', [waiting, blocking])
      if (blocked) return
      await delay(20)
    }
    assert.fail('The second database transaction did not wait for the first.')
  }
}

const submit = (db, session, question, option) =>
  row(db, 'select public.cast_poll_vote($1, $2, $3) as vote', [session, question, option])
const questionView = (db, session) =>
  row(db, 'select public.get_poll_question($1) as snapshot', [session])
const join = (db, code, nickname) => row(db, 'select public.join_poll_session($1, $2) as joined', [code, nickname])
const results = (db, session) => db.query('select * from public.get_poll_results($1)', [session])

async function makeQuestion(db, quiz, position, prompt) {
  const { id } = await row(db, 'insert into public.questions (quiz_id, prompt, position) values ($1, $2, $3) returning id',
    [quiz, prompt, position])
  const choice = (await db.query(`insert into public.answer_choices (question_id, label, position, is_correct)
    values ($1, 'A', 0, true), ($1, 'B', 1, false) returning id`, [id])).rows
  return { id, choice: choice[0].id, alternative: choice[1].id }
}

test('Classroom Poll database on independent PostgreSQL connections', { timeout: 80000 }, async t => {
  const control = await connect(server)
  const databaseName = 'poll_test_' + randomUUID().replaceAll('-', '')
  const databaseUrl = new URL(server)
  databaseUrl.pathname = '/' + databaseName
  const clients = []
  let created = false

  async function open() {
    const db = await connect(databaseUrl)
    clients.push(db)
    return db
  }

  try {
    await control.query('create database ' + databaseName)
    created = true
    const admin = await open()
    const migrations = new URL('../migrations/', import.meta.url)
    const files = (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()
    assert(files.length >= 3)

    await t.test('migrations reject a database containing the Kanban schema and enable RLS on all seven tables', async () => {
      await admin.query(await readFile(new URL('./supabase-stubs.sql', import.meta.url), 'utf8'))
      await admin.query('create table public.boards (id integer)')
      const schema = await readFile(new URL(files[0], migrations), 'utf8')
      await assert.rejects(admin.query(schema), { code: 'P0001' })
      await admin.query('rollback')
      assert.equal((await row(admin, "select to_regclass('public.host_profiles') as profile")).profile, null)
      await admin.query('drop table public.boards')
      for (const name of files) await admin.query(await readFile(new URL(name, migrations), 'utf8'))
      const { protected_tables: count } = await row(admin, `select count(*)::int as protected_tables from pg_class
        where relnamespace = 'public'::regnamespace and relrowsecurity and relname in
        ('host_profiles', 'quizzes', 'questions', 'answer_choices', 'sessions', 'participants', 'votes')`)
      assert.equal(count, 7)
    })

    const [hostId, otherId, studentId, peerId, outsiderId, unverifiedId] = Array.from({ length: 6 }, () => randomUUID())
    await admin.query(`insert into auth.users values
      ($1, now(), false), ($2, now(), false), ($3, null, true), ($4, null, true), ($5, null, true), ($6, null, false)`,
    [hostId, otherId, studentId, peerId, outsiderId, unverifiedId])
    const [host, other, student, peer, outsider, unverified, anonymous] = await Promise.all(Array.from({ length: 7 }, open))
    await Promise.all([[host, hostId], [other, otherId], [student, studentId], [peer, peerId], [outsider, outsiderId],
      [unverified, unverifiedId], [anonymous, null, 'anon']].map(args => identity(...args)))

    let quiz, foreignQuiz, first, second, foreign, session, anotherSession
    await t.test('verified hosts own their drafts and quiz content freezes at launch', async () => {
      await assert.rejects(student.query("select public.save_host_profile('Wrong role')"), { code: '42501' })
      await assert.rejects(unverified.query("select public.save_host_profile('No confirmation')"), { code: '42501' })
      await host.query("select public.save_host_profile('Classroom host')")
      await other.query("select public.save_host_profile('Other host')")
      assert.equal((await host.query('select id from public.host_profiles')).rowCount, 1)
      quiz = (await row(host, "insert into public.quizzes (title) values ('Quiz A') returning id")).id
      foreignQuiz = (await row(other, "insert into public.quizzes (title) values ('Quiz B') returning id")).id
      await assert.rejects(host.query('select public.start_poll_session($1)', [quiz]), { code: '22023' })
      first = await makeQuestion(host, quiz, 0, 'First question')
      second = await makeQuestion(host, quiz, 1, 'Second question')
      foreign = await makeQuestion(other, foreignQuiz, 0, 'Private question')
      assert.equal((await other.query('update public.quizzes set title = $2 where id = $1', [quiz, 'Other title'])).rowCount, 0)
      await assert.rejects(other.query('insert into public.questions (quiz_id, prompt, position) values ($1, $2, 2)',
        [quiz, 'Unowned']), { code: '42501' })
      await assert.rejects(anonymous.query('select * from public.quizzes'), { code: '42501' })

      session = await row(host, 'select * from public.start_poll_session($1)', [quiz])
      anotherSession = await row(other, 'select * from public.start_poll_session($1)', [foreignQuiz])
      assert.match(session.join_code, /^[2-9A-HJ-NP-Z]{6}$/)
      assert.notEqual(session.join_code, anotherSession.join_code)
      await assert.rejects(admin.query('insert into public.sessions (quiz_id, join_code) values ($1, $2)',
        [quiz, session.join_code]), { code: '23505' })
      assert.equal((await host.query('update public.answer_choices set is_correct = false where id = $1',
        [first.choice])).rowCount, 0)
      await assert.rejects(host.query('select public.set_poll_question($1, $2)', [session.id, foreign.id]), { code: '22023' })
      await assert.rejects(other.query('select public.set_poll_question($1, $2)', [session.id, first.id]), { code: '42501' })
    })

    await t.test('nickname-only joins bind to Auth and reveal only the open question', async () => {
      const normalized = ' ' + session.join_code.toLowerCase() + ' '
      const { joined } = await join(student, normalized, ' Student A ')
      assert.equal(joined.session_id, session.id)
      assert.deepEqual((await join(student, session.join_code, 'New name')).joined, joined)
      assert.equal((await row(admin, 'select nickname from public.participants where id = $1',
        [joined.participant_id])).nickname, 'Student A')
      const unusedCode = ['222222', '333333', '444444']
        .find(code => code !== session.join_code && code !== anotherSession.join_code)
      for (let attempt = 0; attempt < 12; attempt += 1) {
        assert.equal((await join(outsider, unusedCode, 'Outsider')).joined, null)
      }
      assert.equal((await join(outsider, session.join_code, 'Outsider')).joined, null)
      await assert.rejects(join(host, session.join_code, 'Host'), { code: '42501' })
      await assert.rejects(join(anonymous, session.join_code, 'No auth'), { code: '42501' })
      assert.equal((await questionView(student, session.id)).snapshot.question, null)
      assert.equal((await questionView(student, anotherSession.id)).snapshot, null)
      assert.equal((await questionView(outsider, session.id)).snapshot, null)
      assert.equal((await student.query('select * from public.sessions')).rowCount, 0)
      await assert.rejects(submit(student, session.id, first.id, first.choice), { code: '55000' })
      await host.query('select public.set_poll_question($1, $2)', [session.id, first.id])
      const { snapshot } = await questionView(student, session.id)
      assert.equal(snapshot.version, 1)
      assert.deepEqual(snapshot.question, {
        id: first.id, prompt: 'First question', choices: [{ id: first.choice, label: 'A' }, { id: first.alternative, label: 'B' }],
      })
      assert.equal((await student.query('select * from public.answer_choices')).rowCount, 0)
      assert.equal((await other.query('select id from public.answer_choices where id = $1', [first.choice])).rowCount, 0)
      await assert.rejects(submit(student, session.id, second.id, second.choice), { code: '55000' })
      await assert.rejects(submit(student, session.id, first.id, second.choice), { code: '22023' })
      await assert.rejects(submit(outsider, session.id, first.id, first.choice), { code: '42501' })
      await assert.rejects(results(student, session.id), { code: '42501' })
      await assert.rejects(results(other, session.id), { code: '42501' })
      await assert.rejects(host.query('delete from public.votes'), { code: '42501' })
      await assert.rejects(student.query('update public.votes set choice_id = $1', [first.alternative]), { code: '42501' })
      await assert.rejects(student.query('insert into public.votes default values'), { code: '42501' })
      await assert.rejects(student.query('select * from public.participants'), { code: '42501' })
      assert.equal((await join(peer, anotherSession.join_code, 'Student B')).joined.session_id, anotherSession.id)
      await other.query('select public.set_poll_question($1, $2)', [anotherSession.id, foreign.id])
      await admin.query("update public.sessions set created_at = now() - interval '2 hours', expires_at = now() - interval '1 hour' where id = $1",
        [anotherSession.id])
      assert.equal((await join(peer, anotherSession.join_code, 'Student B')).joined, null)
      assert.equal((await questionView(peer, anotherSession.id)).snapshot.question, null)
      await assert.rejects(submit(peer, anotherSession.id, foreign.id, foreign.choice), { code: '55000' })
      assert.equal((await join(peer, session.join_code, 'Student B')).joined.session_id, session.id)
    })

    await t.test('simultaneous duplicate votes serialize and exactly one committed vote persists', async () => {
      const sameStudent = await open()
      await identity(sameStudent, studentId)
      const waitForVoteLock = await seeBlock(admin, sameStudent, student)
      await student.query('begin')
      let duplicate
      try {
        await submit(student, session.id, first.id, first.choice)
        duplicate = submit(sameStudent, session.id, first.id, first.alternative)
          .then(() => 'accepted', error => error.code)
        await waitForVoteLock()
        await student.query('commit')
        assert.equal(await duplicate, '23505')
      } finally {
        await student.query('rollback')
        await duplicate
      }
      const readBack = await open()
      await identity(readBack, hostId)
      assert.deepEqual((await results(readBack, session.id)).rows.map(r => r.vote_count), ['1', '0', '0', '0'])
      assert.equal((await questionView(student, session.id)).snapshot.has_voted, true)
      const persisted = await row(admin, 'select participant_id, quiz_id from public.votes where session_id = $1', [session.id])
      await assert.rejects(admin.query(`insert into public.votes
        (session_id, quiz_id, participant_id, question_id, choice_id) values ($1, $2, $3, $4, $5)`,
      [session.id, persisted.quiz_id, persisted.participant_id, second.id, foreign.choice]), { code: '23503' })
    })

    await t.test('private Realtime authorization and notification payloads are scoped', async () => {
      const questionTopic = 'poll:' + session.id + ':question'
      const resultsTopic = 'poll:' + session.id + ':results'
      async function receives(db, topic) {
        await db.query("select set_config('realtime.topic', $1, false)", [topic])
        return db.query('select * from realtime.messages where topic = realtime.topic()')
      }
      assert.deepEqual((await receives(student, questionTopic)).rows.map(r => [r.event, r.payload, r.private]),
        [['question_changed', { version: 1 }, true]])
      assert.equal((await receives(student, resultsTopic)).rowCount, 0)
      assert.equal((await receives(outsider, questionTopic)).rowCount, 0)
      assert.equal((await receives(other, resultsTopic)).rowCount, 0)
      assert.equal((await receives(anonymous, questionTopic)).rowCount, 0)
      assert.equal((await receives(host, 'poll:bad-id:question')).rowCount, 0)
      await assert.rejects(student.query("insert into realtime.messages (topic) values ('fake')"), { code: '42501' })
      assert.deepEqual((await receives(host, resultsTopic)).rows.map(r => [r.event, r.payload, r.private]),
        [['results_changed', {}, true]])
    })

    await t.test('a concurrent close wins over a waiting vote and results remain private and durable', async () => {
      const waitForClose = await seeBlock(admin, peer, host)
      await host.query('begin')
      let delayedVote
      try {
        await host.query('select public.close_poll_session($1)', [session.id])
        delayedVote = submit(peer, session.id, first.id, first.choice).then(() => 'accepted', error => error.code)
        await waitForClose()
        await host.query('commit')
        assert.equal(await delayedVote, '55000')
      } finally {
        await host.query('rollback')
        await delayedVote
      }

      assert.equal((await questionView(student, session.id)).snapshot.status, 'closed')
      assert.equal((await questionView(student, session.id)).snapshot.question, null)
      assert.equal((await join(peer, session.join_code, 'Already joined')).joined, null)
      await assert.rejects(submit(student, session.id, first.id, first.choice), { code: '55000' })
      await assert.rejects(host.query('select public.set_poll_question($1, $2)', [session.id, second.id]), { code: '55000' })
      await admin.query('delete from auth.users where id = $1', [studentId])
      const freshHost = await open()
      await identity(freshHost, hostId)
      assert.deepEqual((await results(freshHost, session.id)).rows.map(r => r.vote_count), ['1', '0', '0', '0'])
    })
  } finally {
    try {
      await Promise.all(clients.map(client => client.end()))
      if (created) await control.query('drop database ' + databaseName + ' with (force)')
    } finally {
      await control.end()
    }
  }
})
