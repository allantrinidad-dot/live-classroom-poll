export default function QuestionProgress({ progress }) {
  if (!progress?.number) return null
  return <div className="question-progress">
    <p role="status">Question {progress.number} of {progress.total}</p>
    <progress value={progress.number} max={progress.total} aria-label="Quiz progress" />
  </div>
}
