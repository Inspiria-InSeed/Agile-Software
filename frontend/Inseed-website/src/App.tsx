import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Navbar from './components/layout/Navbar'
import Footer from './components/layout/Footer'
import Home from './pages/Home'
import About from './pages/About'
import Contact from './pages/Contact'

// This helper runs whenever the route changes. It updates the browser tab title and scrolls to the top.
function RouteEffects() {
  const { pathname } = useLocation()
  useEffect(() => {
    // Map each URL path to its page title.
    const names: Record<string, string> = {
      '/': 'Home',
      '/about': 'About Us',
      '/contact': 'Contact',
    }
    document.title = `${names[pathname] ?? 'Home'} | iNSEED by Inspiria`
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])
  return null
}

// HashRouter uses the URL after #, so navigation can work on static GitHub Pages hosting.
export default function App() {
  return (
    <HashRouter>
      <RouteEffects />
      <div className="app-shell">
        {/* Keyboard users can skip navigation and focus the main page content. */}
        <a
          className="skip-link"
          href="#main-content"
          onClick={(event) => {
            event.preventDefault()
            document.getElementById('main-content')?.focus()
          }}
        >Skip to content</a>
        <Navbar />
        <main id="main-content" tabIndex={-1} className="main-content">
          {/* Choose the page matching the current hash route. The wildcard redirects unknown routes to Home. */}
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </HashRouter>
  )
}
