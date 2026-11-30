import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { NAVIGATION } from '../../constants/site'

// Connect each navigation path to its section ID.
const sections = [
  { id: 'home', path: '/' },
  { id: 'about', path: '/about' },
  { id: 'contact', path: '/contact' },
]

export default function Navbar() {

  // Stores the section currently visible on the screen.
  const [activeSection, setActiveSection] = useState('/')

  useEffect(() => {

    function handleScroll() {

      // Determine the current section based on scroll position.
      const position = window.innerHeight * 0.35

      let currentSection = '/'

      for (const section of sections) {
        const element = document.getElementById(section.id)

        if (
          element &&
          element.getBoundingClientRect().top <= position
        ) {
          currentSection = section.path
        }
      }

      // Highlight Contact when the visitor reaches the bottom.
      if (
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 5
      ) {
        currentSection = '/contact'
      }

      setActiveSection(currentSection)
    }

    // Monitor scrolling and window resizing.
    window.addEventListener('scroll', handleScroll, {
      passive: true,
    })

    window.addEventListener('resize', handleScroll)

    const frame = requestAnimationFrame(handleScroll)

    // Remove listeners when the component is destroyed.
    return () => {
      window.removeEventListener('scroll', handleScroll)
      window.removeEventListener('resize', handleScroll)
      cancelAnimationFrame(frame)
    }

  }, [])

  return (
    <header className="site-header">

      <div className="site-container nav-inner">

        {/* iNSEED branding */}
        <Link
          to="/"
          className="brand nav-brand"
          aria-label="iNSEED — Home"
        >
          <span className="brand-name">iNSEED</span>
        </Link>

        {/* Main navigation */}
        <nav
          aria-label="Main navigation"
          className="nav-links"
        >
          {NAVIGATION.map(({ name, path }) => (
            <Link
              key={path}
              to={path}
              aria-current={
                activeSection === path ? 'location' : undefined
              }
              className={`nav-link${
                activeSection === path ? ' is-active' : ''
              }`}
            >
              {name}
            </Link>
          ))}
        </nav>

      </div>

    </header>
  )
}