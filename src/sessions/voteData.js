export async function castVote(client, sessionId, questionId, choiceId) {
  const { error } = await client.rpc('cast_poll_vote', {
    target_session: sessionId,
    target_question: questionId,
    target_choice: choiceId,
  })
  if (error) throw error
}
