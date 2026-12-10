import Brand from '../ui/Brand.jsx'
import ThemeToggle from '../ui/ThemeToggle.jsx'

export default function AuthLayout({ children, variant = 'host' }) {
  const student = variant === 'student'

  return (
    <div className={'auth-layout' + (student ? ' student-layout' : '')}>
      <a className="skip-link" href="#auth-main">Skip to content</a>
      <header className="brand-panel">
        <Brand className="auth-brand" />
        {student && <ThemeToggle />}
        {!student && <div className="brand-content">
          <div className="poll-art" aria-hidden="true">
            <div className="poll-art-header"><span /><span /><span /></div>
            <div className="poll-art-bars"><span /><span /><span /><span /></div>
          </div>
          <p>Bring the whole class into the lesson.</p>
        </div>}
      </header>
      <main id="auth-main" className="auth-content" tabIndex={-1}>
        {!student && <ThemeToggle />}
        {children}
      </main>
    </div>
  )
}
