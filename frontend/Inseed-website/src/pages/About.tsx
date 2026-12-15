import { ArrowRight, Eye, Play, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import SectionLabel from '../components/ui/SectionLabel'
import students from '../assets/images/about-students.webp'
import campus from '../assets/images/about-campus.webp'

// About contains the student hero, mission and vision cards, and campus artwork. The impact statistics are not rendered.
export default function About() {
  return (
    <div className="site-container about-page">
      {/* Section 01: Introductory text and student artwork. */}
      <section className="hero about-hero" aria-labelledby="about-title">
        <div className="hero-copy">
          <SectionLabel>About iNSEED</SectionLabel>
          <h1 id="about-title" className="display-title about-title">Building a<br /><span className="highlight">Student-led</span></h1>
          <p className="hero-description">iNSEED is Inspiria’s student innovation platform, a space to ideate, build, collaborate and turn ideas into real-world impact.</p>
          <div className="action-row">
            <Link className="button button-primary" to="/contact">Get Started <ArrowRight size={19} aria-hidden="true" /></Link>
            <Link className="button button-outline" to="/"><Play size={16} fill="currentColor" aria-hidden="true" /> See How It Works</Link>
          </div>
        </div>
        <div className="hero-visual">
          <svg
            className="about-student-art"
            viewBox="0 0 514 330"
            role="img"
            aria-label="Inspiria students collaborating"
          >
            {/* Define the translucent fills. SVG draws later elements in front of earlier elements. */}
            <defs>
              <linearGradient id="about-purple-fade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#30358B" stopOpacity=".65" />
                <stop offset="100%" stopColor="#777AC5" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="about-yellow-fade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFD600" stopOpacity=".35" />
                <stop offset="100%" stopColor="#FFD600" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Blue circular outline */}
            <circle
              cx="158"
              cy="154"
              r="132"
              fill="none"
              stroke="#30358B"
              strokeWidth="1.5"
            />
            {/* Yellow dot exactly on the outline */}
            <circle
              cx="56"
              cy={154 - Math.sqrt(132 ** 2 - 102 ** 2)}
              r="18"
              fill="#FFD600"
            />
            {/* Rounded yellow rectangle */}
            <rect
              x="237"
              y="0"
              width="236"
              height="327"
              rx="38"
              fill="#FFD600"
            />
            {/* Rounded blue triangle */}
            <path
              d="M 7 196
         L 187 246
         Q 197 249 188 258
         L 34 302
         Q 25 308 23 298
         L 1 205
         Q -2 193 7 196 Z"
              fill="#30358B"
            />
            {/* Student photograph */}
            <image
              href={students}
              x="24"
              y="17"
              width="480"
              height="313"
              preserveAspectRatio="xMidYMax meet"
            />
            {/* Purple translucent circle */}
            <circle
              cx="520"
              cy="300"
              r="100"
              fill="url(#about-purple-fade)"
            />
            {/* Yellow translucent circle */}
            <circle
              cx="510"
              cy="400"
              r="87"
              fill="url(#about-yellow-fade)"
            />
          </svg>
        </div>
      </section>
      {/* Section 02: Mission card, vision card, and the campus artwork. */}
      <section className="mission-section" aria-label="Our mission and vision">
        <article className="mission-card">
          <Target size={45} strokeWidth={1.5} aria-hidden="true" />
          <h2>Our Mission</h2>
          <p>Empower students to create, innovate and solve real-world problems through collaboration, technology and design.</p>
        </article>
        <article className="mission-card">
          <Eye size={45} strokeWidth={1.5} aria-hidden="true" />
          <h2>Our Vision</h2>
          <p>A thriving, student-driven ecosystem where ideas grow into impactful solutions.</p>
        </article>
        <div className="mission-visual">
          <svg
            className="about-campus-art"
            viewBox="0 0 320 250"
            role="img"
            aria-label="Inspiria Knowledge Campus entrance"
          >
            <defs>
              {/* The rectangle limits the visible part of the photo to produce the straight edges. */}
              <clipPath id="about-campus-crop">
                <rect x="10" y="0" width="310" height="250" />
              </clipPath>
            </defs>
            {/* Yellow rounded background */}
            <rect
              x="0"
              y="8"
              width="304"
              height="242"
              rx="30"
              fill="#FFD600"
            />
            {/* Campus photograph with straight edges */}
            <image
              href={campus}
              x="10"
              y="0"
              width="324"
              height="288"
              preserveAspectRatio="xMinYMin meet"
              clipPath="url(#about-campus-crop)"
            />
          </svg>
        </div>
      </section>
    </div>
  )
}
