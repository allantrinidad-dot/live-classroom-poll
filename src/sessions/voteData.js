export async function readPollQuestion(client, sessionId, signal) {
  const { data, error } = await client.rpc('get_poll_question', { target_session: sessionId }).abortSignal(signal)
  if (error) throw error
  return data
}

export async function castVote(client, sessionId, questionId, choiceId) {
  const { error } = await client.rpc('cast_poll_vote', {
    target_session: sessionId,
    target_question: questionId,
    target_choice: choiceId,
  })
  if (error) throw error
}
