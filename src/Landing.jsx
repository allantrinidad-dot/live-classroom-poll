import { BarChart3, GraduationCap, MonitorUp, UsersRound } from 'lucide-react'
import { loginPath } from './auth/auth.js'
import { joinPath } from './sessions/sessionData.js'
import ThemeToggle from './ui/ThemeToggle.jsx'

const sampleResults = [
  { option: 'A', label: 'Mars', percent: 68 },
  { option: 'B', label: 'Venus', percent: 20 },
  { option: 'C', label: 'Jupiter', percent: 12 },
]

function SampleResults() {
  return (
    <figure className="results">
      <figcaption><BarChart3 size={17} aria-hidden="true" /> Example results</figcaption>
      <h2>Which planet is known as the Red Planet?</h2>
      <ul aria-label="Example vote percentages">
        {sampleResults.map(({ option, label, percent }) => (
          <li key={option} className={option === 'A' ? 'leading-result' : undefined}>
            <span className="choice-letter" aria-hidden="true">{option}</span>
            <div className="result-value">
              <div><span>{label}</span><strong>{percent}%</strong></div>
              <div className="result-track" aria-hidden="true">
                <span style={{ width: percent + '%' }} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </figure>
  )
}

export default function Landing() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar">
        <div className="brand">
          <span className="product-mark"><GraduationCap size={23} aria-hidden="true" /></span>
          <span>Classroom Poll</span>
        </div>
        <ThemeToggle />
      </header>
      <main id="main" className="page" tabIndex={-1}>
        <section className="hero" aria-labelledby="page-title">
          <div className="hero-copy">
            <h1 id="page-title">Live Classroom<br className="desktop-break" /> Poll and Quiz</h1>
            <p>Run a classroom quiz, give everyone a chance to answer, and see what the class understands while the lesson is still underway.</p>
            <div className="landing-actions">
              <a className="host-action" href={joinPath}>Join a session</a>
              <a className="host-action secondary" href={loginPath}>Host sign in</a>
            </div>
          </div>
          <SampleResults />
        </section>
        <section className="roles" aria-label="Classroom workflow">
          <article>
            <span className="role-icon host"><MonitorUp size={21} aria-hidden="true" /></span>
            <div><h2>For hosts</h2><p>Prepare questions, lead a live session, and review class results.</p></div>
          </article>
          <article>
            <span className="role-icon student"><UsersRound size={21} aria-hidden="true" /></span>
            <div><h2>For students</h2><p>Join with a class code and nickname, then vote from any device.</p></div>
          </article>
        </section>
      </main>
    </>
  )
}
