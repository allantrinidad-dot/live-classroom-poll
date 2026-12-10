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
  const { id } = await row(db, 'select public.save_quiz_question($1, $2, $3, $4) as id',
    [quiz, prompt, ['A', 'B'], 0])
  const choice = (await db.query('select id from public.answer_choices where question_id = $1 order by position', [id])).rows
  assert.equal((await row(db, 'select position from public.questions where id = $1', [id])).position, position)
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
      await assert.rejects(host.query('update public.answer_choices set is_correct = false where id = $1',
        [first.choice]), { code: '42501' })
      await assert.rejects(host.query('select public.set_poll_question($1, $2)', [session.id, foreign.id]), { code: '42501' })
      await assert.rejects(other.query('select public.set_poll_question($1, $2)', [session.id, first.id]), { code: '42501' })
    })

    await t.test('quiz authoring validates atomic edits, isolation, ordering, and history-safe copies', async () => {
      const draft = (await row(host, "insert into public.quizzes (title, description) values ('Draft', 'Notes') returning id")).id
      const save = (db, quizId, prompt, choices, answer, question = null) => row(db,
        'select public.save_quiz_question($1, $2, $3, $4, $5) as id', [quizId, prompt, choices, answer, question])
      const reorder = (db, quizId, previous, next) => db.query('select public.reorder_quiz_questions($1, $2, $3)',
        [quizId, previous, next])
      for (const [prompt, labels, answer] of [
        ['\t ', ['A', 'B'], 0], ['Prompt', ['A'], 0], ['Prompt', ['A', null], 0],
        ['Prompt', ['A', '  '], 0], ['Prompt', ['A', ' a '], 0],
        ['Prompt', ['A', 'B', 'C', 'D', 'E', 'F', 'G'], 0],
        ['Prompt', ['A', 'B'], null], ['Prompt', ['A', 'B'], 2],
      ]) {
        await assert.rejects(save(host, draft, prompt, labels, answer), { code: '22023' })
      }
      assert.equal((await host.query('select id from public.questions where quiz_id = $1', [draft])).rowCount, 0)
      await assert.rejects(save(other, draft, 'Private edit', ['A', 'B'], 0), { code: '42501' })
      await assert.rejects(save(student, draft, 'Private edit', ['A', 'B'], 0), { code: '42501' })
      await assert.rejects(host.query("insert into public.questions (quiz_id, prompt, position) values ($1, 'Invalid', 0)",
        [draft]), { code: '42501' })
      await assert.rejects(save(host, quiz, 'Frozen edit', ['A', 'B'], 0, first.id), { code: '55000' })
      await assert.rejects(host.query('select public.delete_quiz_question($1, $2)', [quiz, first.id]), { code: '55000' })
      assert.equal((await host.query("update public.quizzes set title = 'Rewrite history' where id = $1", [quiz])).rowCount, 0)
      assert.equal((await host.query('delete from public.quizzes where id = $1', [quiz])).rowCount, 0)

      const a = (await save(host, draft, ' Draft A ', [' A ', ' B '], 1)).id
      const b = (await save(host, draft, 'Draft B', ['One', 'Two', 'Three', 'Four', 'Five', 'Six'], 5)).id
      await assert.rejects(save(host, draft, 'Wrong question', ['A', 'B'], 0, first.id), { code: 'P0002' })
      await assert.rejects(save(host, draft, 'Incomplete edit', ['A'], 0, a), { code: '22023' })
      assert.equal((await row(host, 'select prompt from public.questions where id = $1', [a])).prompt, 'Draft A')
      await save(host, draft, 'Edited A', ['Yes', 'No'], 0, a)
      await assert.rejects(reorder(host, draft, [a, b], [b, b]), { code: '22023' })
      await reorder(host, draft, [a, b], [b, a])
      await assert.rejects(reorder(host, draft, [a, b], [b, a]), { code: '40001' })
      await assert.rejects(reorder(other, draft, [b, a], [a, b]), { code: '42501' })
      const fresh = await open()
      await identity(fresh, hostId)
      const persisted = await fresh.query('select id from public.questions where quiz_id = $1 order by position', [draft])
      assert.deepEqual(persisted.rows.map(r => r.id), [b, a])
      await assert.rejects(other.query('select public.duplicate_host_quiz($1)', [quiz]), { code: '42501' })
      const copy = (await row(host, 'select public.duplicate_host_quiz($1) as id', [quiz])).id
      assert.equal((await row(host, 'select frozen_at from public.quizzes where id = $1', [copy])).frozen_at, null)
      const contents = (await host.query(`select q.prompt, c.label, c.is_correct
        from public.questions q join public.answer_choices c on c.question_id = q.id
        where q.quiz_id = $1 order by q.position, c.position`, [copy])).rows
      assert.deepEqual(contents.map(r => r.is_correct), [true, false, true, false])
      assert.equal((await host.query('select id from public.sessions where quiz_id = $1', [copy])).rowCount, 0)
      assert.equal((await row(host, 'select id from public.sessions where quiz_id = $1', [quiz])).id, session.id)
      assert.equal((await student.query('select id from public.quizzes where id = $1', [copy])).rowCount, 0)
      assert.equal((await other.query('select id from public.answer_choices where question_id = $1', [a])).rowCount, 0)
      await host.query('select public.delete_quiz_question($1, $2)', [draft, b])
      assert.equal((await host.query('select id from public.questions where id = $1', [b])).rowCount, 0)
      assert.equal((await host.query('delete from public.quizzes where id = $1', [draft])).rowCount, 1)
      assert.equal((await host.query('delete from public.quizzes where id = $1', [copy])).rowCount, 1)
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
      await host.query('select public.begin_poll_session($1)', [session.id])
      await host.query('select public.advance_poll_question($1, $2)', [session.id, 0])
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
      await other.query('select public.begin_poll_session($1)', [anotherSession.id])
      await other.query('select public.advance_poll_question($1, $2)', [anotherSession.id, 0])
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

    await t.test('session lobbies enforce code and identity boundaries through concurrent joins and reconnection', async () => {
      const parallelHost = await open()
      await identity(parallelHost, hostId)
      const [lobby, secondLobby] = await Promise.all([
        row(host, 'select * from public.start_poll_session($1)', [quiz]),
        row(parallelHost, 'select * from public.start_poll_session($1)', [quiz]),
      ])
      assert.match(lobby.join_code, /^[2-9A-HJ-NP-Z]{6}$/)
      assert.notEqual(lobby.join_code, secondLobby.join_code)
      await assert.rejects(row(other, 'select * from public.start_poll_session($1)', [quiz]), { code: '42501' })
      const hostSnapshot = (db, id) => row(db, 'select public.get_host_lobby($1) as lobby', [id])
      const studentSnapshot = (db, id) => row(db, 'select public.get_student_lobby($1) as lobby', [id])
      assert.equal((await hostSnapshot(other, lobby.id)).lobby, null)
      assert.equal((await studentSnapshot(student, lobby.id)).lobby, null)
      await assert.rejects(student.query('select public.begin_poll_session($1)', [lobby.id]), { code: '42501' })
      await assert.rejects(other.query('select public.close_poll_session($1)', [lobby.id]), { code: '42501' })

      const secondTab = await open()
      await identity(secondTab, studentId)
      const waitForJoin = await seeBlock(admin, secondTab, student)
      await student.query('begin')
      let competingJoin
      let joined
      try {
        joined = (await join(student, lobby.join_code, 'Same browser')).joined
        competingJoin = join(secondTab, lobby.join_code, 'Changed nickname')
        await waitForJoin()
        await student.query('commit')
        assert.deepEqual((await competingJoin).joined, joined)
      } finally {
        await student.query('rollback')
        await competingJoin
      }
      const [peerJoin] = await Promise.all([
        join(peer, lobby.join_code, 'Another student'),
        join(secondTab, lobby.join_code, 'Same browser again'),
      ])
      assert.notEqual(peerJoin.joined.participant_id, joined.participant_id)

      await host.query('select public.begin_poll_session($1)', [lobby.id])
      const { lobby: roster } = await hostSnapshot(host, lobby.id)
      assert(roster.opened_at)
      assert.deepEqual(roster.participants.map(p => p.nickname), ['Same browser', 'Another student'])
      assert(roster.participants.every(p => !('auth_user_id' in p)))
      assert.deepEqual(Object.keys((await studentSnapshot(secondTab, lobby.id)).lobby).sort(),
        ['expires_at', 'nickname', 'opened_at', 'participant_id', 'poll', 'status', 'version'])
      assert.equal((await studentSnapshot(secondTab, lobby.id)).lobby.participant_id, joined.participant_id)
      await assert.rejects(submit(student, lobby.id, first.id, first.choice), { code: '55000' })

      const setTopic = (db, kind) => db.query("select set_config('realtime.topic', $1, false)",
        ['poll:' + lobby.id + ':' + kind])
      const events = db => db.query('select event, payload from realtime.messages where topic = realtime.topic()')
      await setTopic(host, 'roster')
      await setTopic(student, 'roster')
      assert.deepEqual((await events(host)).rows, [
        { event: 'roster_changed', payload: {} }, { event: 'roster_changed', payload: {} },
      ])
      assert.equal((await events(student)).rowCount, 0)
      await setTopic(student, 'lobby')
      assert.deepEqual((await events(student)).rows, [{ event: 'lobby_changed', payload: {} }])

      await host.query('select public.close_poll_session($1)', [lobby.id])
      assert.equal((await join(peer, lobby.join_code, 'Closed')).joined, null)
      await assert.rejects(host.query('select public.begin_poll_session($1)', [lobby.id]), { code: '55000' })
      assert.equal((await studentSnapshot(secondTab, lobby.id)).lobby.status, 'closed')
      const resumedHost = await open()
      await identity(resumedHost, hostId)
      assert.equal((await hostSnapshot(resumedHost, lobby.id)).lobby.participants.length, 2)
      assert.equal((await hostSnapshot(resumedHost, lobby.id)).lobby.status, 'closed')
    })

    await t.test('distinct students can vote concurrently and only see their own submitted status', async () => {
      const active = await row(host, 'select * from public.start_poll_session($1)', [quiz])
      await Promise.all([join(student, active.join_code, 'First ballot'), join(peer, active.join_code, 'Second ballot')])
      await assert.rejects(submit(student, active.id, first.id, first.choice), { code: '55000' })
      await host.query('select public.begin_poll_session($1)', [active.id])
      await host.query('select public.advance_poll_question($1, $2)', [active.id, 0])
      await assert.rejects(submit(student, active.id, first.id, second.choice), { code: '22023' })
      assert.deepEqual((await results(host, active.id)).rows.map(r => r.vote_count), ['0', '0', '0', '0'])

      const ballots = await Promise.all([submit(student, active.id, first.id, first.choice),
        submit(peer, active.id, first.id, first.alternative)])
      assert.notEqual(ballots[0].vote, ballots[1].vote)
      const restored = await open()
      await identity(restored, studentId)
      const { snapshot } = await questionView(restored, active.id)
      assert.deepEqual(Object.keys(snapshot).sort(), ['expires_at', 'has_voted', 'progress', 'question', 'status', 'version'])
      assert(snapshot.has_voted)
      assert.equal(snapshot.question.id, first.id)
      assert(snapshot.question.choices.every(choice => Object.keys(choice).sort().join() === 'id,label'))
      await assert.rejects(results(restored, active.id), { code: '42501' })
      await assert.rejects(submit(restored, active.id, first.id, first.alternative), { code: '23505' })
      assert.deepEqual((await results(host, active.id)).rows.map(r => r.vote_count), ['1', '1', '0', '0'])

      await host.query('select public.advance_poll_question($1, $2)', [active.id, 1])
      assert.equal((await questionView(restored, active.id)).snapshot.has_voted, false)
      await assert.rejects(submit(restored, active.id, first.id, first.choice), { code: '55000' })
      await host.query('select public.close_poll_session($1)', [active.id])
      assert.equal((await questionView(restored, active.id)).snapshot.question, null)
    })

    await t.test('live advancement follows saved order, rejects stale hosts, and protects student snapshots', async () => {
      const ordered = await row(host, "insert into public.quizzes (title) values ('Ordered live fixture') returning id")
      const opener = await makeQuestion(host, ordered.id, 0, 'Open first')
      const removed = await makeQuestion(host, ordered.id, 1, 'Remove this')
      const finale = await makeQuestion(host, ordered.id, 2, 'Open second')
      await host.query('select public.delete_quiz_question($1, $2)', [ordered.id, removed.id])

      const active = await row(host, 'select * from public.start_poll_session($1)', [ordered.id])
      const advance = (db, version) => db.query('select public.advance_poll_question($1, $2)', [active.id, version])
      await assert.rejects(advance(host, 0), { code: '55000' })
      await assert.rejects(advance(other, 0), { code: '42501' })
      await join(student, active.join_code, 'Live participant')
      await assert.rejects(advance(student, 0), { code: '42501' })
      await host.query('select public.begin_poll_session($1)', [active.id])
      await advance(host, 0)
      const firstView = (await row(student, 'select public.get_student_lobby($1) as lobby', [active.id])).lobby
      assert.deepEqual(firstView.poll.progress, { number: 1, total: 2 })
      assert.equal(firstView.poll.question.id, opener.id)
      assert(firstView.poll.question.choices.every(choice => Object.keys(choice).sort().join() === 'id,label'))
      await submit(student, active.id, opener.id, opener.choice)

      const otherHostTab = await open()
      await identity(otherHostTab, hostId)
      const waitForTurn = await seeBlock(admin, otherHostTab, host)
      await host.query('begin')
      let competingAdvance
      try {
        await advance(host, 1)
        competingAdvance = advance(otherHostTab, 1).then(() => 'advanced', error => error.code)
        await waitForTurn()
        await host.query('commit')
        assert.equal(await competingAdvance, '40001')
      } finally {
        await host.query('rollback')
        await competingAdvance
      }

      const nextView = (await questionView(student, active.id)).snapshot
      assert.deepEqual(nextView.progress, { number: 2, total: 2 })
      assert.equal(nextView.question.id, finale.id)
      assert.equal(nextView.has_voted, false)
      assert.equal(nextView.version, 2)
      await assert.rejects(submit(student, active.id, opener.id, opener.choice), { code: '55000' })
      await assert.rejects(advance(host, 2), { code: 'PT409' })
      assert.equal((await row(host, "select has_function_privilege(current_user, 'public.set_poll_question(uuid, uuid)', 'EXECUTE') as allowed")).allowed, false)
      assert.equal((await questionView(outsider, active.id)).snapshot, null)

      const topic = 'poll:' + active.id + ':question'
      await student.query("select set_config('realtime.topic', $1, false)", [topic])
      await outsider.query("select set_config('realtime.topic', $1, false)", [topic])
      const events = "select payload from realtime.messages where topic = realtime.topic() order by (payload->>'version')::int"
      assert.deepEqual((await student.query(events)).rows.map(event => event.payload), [{ version: 1 }, { version: 2 }])
      assert.equal((await outsider.query(events)).rowCount, 0)

      await host.query('select public.close_poll_session($1)', [active.id])
      const completed = (await row(student, 'select public.get_student_lobby($1) as lobby', [active.id])).lobby
      assert.equal(completed.status, 'closed')
      assert.equal(completed.version, 3)
      assert.equal(completed.poll.question, null)
      assert.deepEqual((await results(host, active.id)).rows.map(result => result.vote_count), ['1', '0', '0', '0'])
    })

    await t.test('private results aggregate votes and completed history is owner-scoped', async () => {
      const active = await row(host, 'select * from public.start_poll_session($1)', [quiz])
      const snapshot = async (db, id = active.id) =>
        (await row(db, 'select public.get_host_results($1) as results', [id])).results
      const history = (db, ended = null, id = null) => db.query(
        'select *, ended_at::text as cursor_at from public.list_host_session_history($1, $2)', [ended, id])
      await Promise.all([join(student, active.join_code, 'First'), join(peer, active.join_code, 'Second')])
      let view = await snapshot(host)
      assert.equal(view.participant_count, 2)
      assert.equal(view.submitted_votes, 0)
      assert.deepEqual(view.questions.map(q => q.id), [first.id, second.id])
      assert.deepEqual(view.questions[0].choices.map(choice => choice.votes), [0, 0])
      for (const denied of [student, other, anonymous]) {
        await assert.rejects(snapshot(denied), { code: '42501' })
      }
      await assert.rejects(history(student), { code: '42501' })
      await assert.rejects(history(anonymous), { code: '42501' })
      assert(!((await history(host)).rows.some(entry => entry.id === active.id)))

      await host.query('select public.begin_poll_session($1)', [active.id])
      await host.query('select public.advance_poll_question($1, 0)', [active.id])
      await Promise.all([submit(student, active.id, first.id, first.choice),
        submit(peer, active.id, first.id, first.alternative)])
      view = await snapshot(host)
      assert.equal(view.active_question_id, first.id)
      assert.equal(view.submitted_votes, 2)
      assert.deepEqual(view.questions[0].choices.map(choice => choice.votes), [1, 1])
      assert(view.questions[0].choices.every(choice => Object.keys(choice).sort().join() === 'id,label,votes'))
      assert.equal(view.questions[1].submitted_votes, 0)

      await host.query('select public.close_poll_session($1)', [active.id])
      const newHostConnection = await open()
      await identity(newHostConnection, hostId)
      const saved = await snapshot(newHostConnection)
      assert.equal(saved.status, 'closed')
      assert.equal(saved.active_question_id, null)
      assert.deepEqual(saved.questions, view.questions)
      const page = (await history(newHostConnection)).rows
      assert.equal(page[0].id, active.id)
      assert.equal(page[0].participant_count, '2')
      assert.equal(page[0].quiz_title, view.quiz_title)
      assert.equal(page[0].status, 'closed')
      assert(!((await history(host, page[0].cursor_at, active.id)).rows.some(entry => entry.id === active.id)))
      assert(!((await history(other)).rows.some(entry => entry.id === active.id)))
      assert(!page.some(entry => entry.id === anotherSession.id))
      const expired = await row(host, 'select * from public.start_poll_session($1)', [quiz])
      await admin.query("update public.sessions set created_at = now() - interval '2 hours', expires_at = now() - interval '1 hour' where id = $1",
        [expired.id])
      assert((await history(host)).rows.some(entry => entry.id === expired.id && entry.status === 'expired'))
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
      await assert.rejects(host.query('select public.advance_poll_question($1, $2)', [session.id, 2]), { code: '55000' })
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
