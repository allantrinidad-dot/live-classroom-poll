import { ArrowRight, BarChart3, DoorOpen, MonitorUp, Radio, UsersRound } from 'lucide-react'
import { joinPath, loginPath, sitePath } from './routes.js'
import Brand from './ui/Brand.jsx'
import ThemeToggle from './ui/ThemeToggle.jsx'
import './landing.css'

const sampleResults = [
  { label: 'Mars', votes: 17 },
  { label: 'Venus', votes: 5 },
  { label: 'Jupiter', votes: 3 },
]

function SampleResults() {
  return <div className="example-stage">
    <figure className="example-chart">
      <figcaption><BarChart3 size={16} aria-hidden="true" /> Example results</figcaption>
      <h2>Which planet is known as the Red Planet?</h2>
      <ul role="list" aria-label="Example vote percentages">
        {sampleResults.map(({ label, votes }, index) => (
          <li key={label}>
            <span className="example-letter" aria-hidden="true">{String.fromCharCode(65 + index)}</span>
            <div className="example-value">
              <div><span>{label}</span><strong>{votes * 4}%</strong></div>
              <div className="example-track" aria-hidden="true"><span style={{ width: votes * 4 + '%' }} /></div>
            </div>
          </li>
        ))}
      </ul>
      <p className="example-count"><UsersRound size={16} aria-hidden="true" /> 25 responses</p>
    </figure>
  </div>
}

export default function Landing() {
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="topbar landing-topbar">
      <Brand />
      <ThemeToggle />
    </header>
    <main id="main" className="page landing-page" tabIndex={-1}>
      <section className="landing-hero" aria-labelledby="page-title">
        <div className="landing-copy">
          <p className="landing-kicker"><Radio size={16} aria-hidden="true" /> Live classroom polls and quizzes</p>
          <h1 id="page-title">Make every<br className="desktop-break" /> answer <span>count.</span></h1>
          <p className="landing-intro">Ask a question, hear from the whole class, and see what everyone understands while the lesson is still underway.</p>
          <div className="landing-actions">
            <a className="host-action" href={sitePath(joinPath)}><DoorOpen size={19} aria-hidden="true" /> Join a session <ArrowRight size={17} aria-hidden="true" /></a>
            <a className="host-action secondary" href={sitePath(loginPath)}>Host sign in</a>
          </div>
        </div>
        <SampleResults />
      </section>
      <section className="landing-roles" aria-label="Classroom workflow">
        <article>
          <span className="landing-role-icon"><MonitorUp size={22} aria-hidden="true" /></span>
          <div><h2>For hosts</h2><p>Build a quiz, run a session, and present the live results.</p></div>
        </article>
        <article>
          <span className="landing-role-icon student"><UsersRound size={22} aria-hidden="true" /></span>
          <div><h2>For students</h2><p>Use a class code and nickname to answer from any device.</p></div>
        </article>
      </section>
    </main>
  </>
}
