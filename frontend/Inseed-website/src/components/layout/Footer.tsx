import { Link } from 'react-router-dom'
import { NAVIGATION } from '../../constants/site'

// The shared footer displays the logo, current year, and the same navigation destinations as the header.
export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-container footer-inner">
        <Link
  to="/"
  className="brand footer-brand"
  aria-label="iNSEED — Home"
>
  <span className="brand-name">iNSEED</span>
</Link>
        <p className="footer-copy">© {new Date().getFullYear()} iNSEED. All rights reserved.</p>
        {/* Render one link for every entry in the shared navigation list. */}
        <nav aria-label="Footer navigation" className="footer-links">
          {NAVIGATION.map(({ name, path }) => (
            <Link key={path} to={path}>
              {name}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  )
}
