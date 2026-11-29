import { Link, NavLink } from 'react-router-dom'
import logo from '../../assets/logos/inseed-logo.png'
import { NAVIGATION } from '../../constants/site'

// The shared header uses the same navigation data on every page. NavLink provides the active state for the yellow underline.
export default function Navbar() {
  return (
    <header className="site-header">
      <div className="site-container nav-inner">
        {/* Clicking the brand returns to Home. */}
        <Link to="/" className="brand nav-brand" aria-label="iNSEED by Inspiria — Home">
          <img src={logo} alt="" className="brand-symbol" />
          <span className="brand-wordmark">
            <span className="brand-name">iNSEED</span>
            <span className="brand-byline">BY <span>INSPIRIA</span></span>
          </span>
        </Link>
        {/* Map over the shared navigation list to create links. end makes Home match only the root route. */}
        <nav aria-label="Main navigation" className="nav-links">
          {NAVIGATION.map(({ name, path }) => (
            <NavLink
              key={path}
              to={path}
              end={path === '/'}
              className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
            >
              {name}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  )
}
