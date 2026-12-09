import { BarChart3, GraduationCap, MonitorUp, UsersRound } from 'lucide-react'
import useAuthSession from './auth/useAuthSession.js'
import Skeleton from './ui/Skeleton.jsx'
import ThemeToggle from './ui/ThemeToggle.jsx'

const sampleResults = [
  { option: 'A', label: 'Mars', percent: 68 },
  { option: 'B', label: 'Venus', percent: 20 },
  { option: 'C', label: 'Jupiter', percent: 12 },
]

const sessionMessages = {
  unconfigured: 'Add your separate Supabase project URL and publishable key to .env.local.',
  'signed-out': 'The Supabase client is configured. There is no active session.',
  verified: 'The current Supabase session was verified.',
  unverified: 'The current session is ineligible for host access.',
  unavailable: 'The current session could not be verified.',
}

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

export default function App() {
  const sessionStatus = useAuthSession()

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
        <section className="setup-status" aria-labelledby="setup-title">
          <h2 id="setup-title">Setup status</h2>
          {sessionStatus === 'loading'
            ? <Skeleton label="Checking Supabase session…" compact />
            : <p role="status">{sessionMessages[sessionStatus]}</p>}
        </section>
      </main>
    </>
  )
}
