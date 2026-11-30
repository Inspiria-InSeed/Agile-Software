import { useEffect } from 'react'
import { HashRouter, useLocation } from 'react-router-dom'

import Navbar from './components/layout/Navbar'
import Footer from './components/layout/Footer'

import Home from './pages/Home'
import About from './pages/About'
import Contact from './pages/Contact'


// ==================================================
// SMOOTH SCROLLING NAVIGATION
// ==================================================

function ScrollEffects() {
  const location = useLocation()

  useEffect(() => {
    document.title = 'iNSEED'

    // Respect visitors who prefer reduced animations.
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches

    const behavior = reducedMotion ? 'instant' : 'smooth'

    // Scroll to the section matching the navigation link.
    switch (location.pathname) {
      case '/about':
        document.getElementById('about')?.scrollIntoView({
          behavior,
          block: 'start',
        })
        break

      case '/contact':
        document.getElementById('contact')?.scrollIntoView({
          behavior,
          block: 'start',
        })
        break

      default:
        window.scrollTo({
          top: 0,
          behavior,
        })
    }
  }, [location])

  return null
}

// ==================================================
// REPEATING SCROLL ANIMATIONS
// ==================================================

function ScrollAnimations() {

  useEffect(() => {

    const elements = document.querySelectorAll(`
      .hero-copy,
      .hero-visual,
      .advantage-visual,
      .advantage-copy,
      .advantage-item,
      .involved-section,
      .mission-card,
      .mission-visual,
      .contact-details,
      .form-card
    `)

    const observer = new IntersectionObserver(
      (entries) => {

        entries.forEach((entry) => {

          if (entry.isIntersecting) {

            // Play animation when entering the viewport.
            entry.target.classList.add('scroll-revealed')

          } else {

            // Reset animation after leaving the viewport.
            entry.target.classList.remove('scroll-revealed')

          }

        })

      },
      {
        threshold: 0,
      }
    )

    elements.forEach((element) => {
      observer.observe(element)
    })

    return () => observer.disconnect()

  }, [])

  return null
}


// ==================================================
// MAIN WEBSITE LAYOUT
// ==================================================

export default function App() {
  return (
    <HashRouter>
  <ScrollEffects />
  <ScrollAnimations />

      <div className="app-shell">

        {/* Accessibility shortcut */}
        <a
          className="skip-link"
          href="#main-content"
          onClick={(event) => {
            event.preventDefault()
            document.getElementById('main-content')?.focus()
          }}
        >
          Skip to content
        </a>

        {/* Shared navigation */}
        <Navbar />

        <main
          id="main-content"
          tabIndex={-1}
          className="main-content"
        >

          {/* Section 01: Home */}
          <div id="home">
            <Home />
          </div>

          {/* Section 02: About Us */}
          <div id="about">
            <About />
          </div>

          {/* Section 03: Contact */}
          <div id="contact">
            <Contact />
          </div>

        </main>

        {/* Shared footer */}
        <Footer />

      </div>
    </HashRouter>
  )
}