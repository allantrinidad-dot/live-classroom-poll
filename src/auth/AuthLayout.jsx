import { GraduationCap } from 'lucide-react'
import ThemeToggle from '../ui/ThemeToggle.jsx'

export default function AuthLayout({ children }) {
  return (
    <div className="auth-layout">
      <a className="skip-link" href="#auth-main">Skip to content</a>
      <aside className="brand-panel">
        <a className="auth-brand" href="/">
          <span className="product-mark"><GraduationCap size={23} aria-hidden="true" /></span>
          Classroom Poll
        </a>
        <div className="brand-content">
          <div className="poll-art" aria-hidden="true">
            <div className="poll-art-header"><span /><span /><span /></div>
            <div className="poll-art-bars"><span /><span /><span /><span /></div>
          </div>
          <p>Connect with your class.</p>
        </div>
      </aside>
      <main id="auth-main" className="auth-content" tabIndex={-1}>
        <ThemeToggle />
        {children}
      </main>
    </div>
  )
}
