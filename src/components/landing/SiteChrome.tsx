import { Link } from 'react-router'
import { Logo } from '@/components/brand/Logo'
import { useAuth } from '@/hooks/useAuth'

/** Header and footer of the public pages: landing, user agreement, privacy policy. */
export function SiteHeader() {
  const { user } = useAuth()
  return (
    <header className="site-header">
      <Link to="/" aria-label="ARACHNEX home">
        <Logo size={28} />
      </Link>
      <nav aria-label="Account">
        {user ? (
          <Link to="/">Open the app</Link>
        ) : (
          <>
            <Link to="/login">Sign in</Link>
            <Link to="/register" className="site-header-join">
              Create an account
            </Link>
          </>
        )}
      </nav>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div>
        <Logo size={28} />
        <p>Stay connected. Stay close.</p>
      </div>
      <nav aria-label="Legal and help">
        <Link to="/terms">User agreement</Link>
        <Link to="/privacy">Privacy policy</Link>
        <Link to="/invite">Enter an invitation code</Link>
      </nav>
    </footer>
  )
}
