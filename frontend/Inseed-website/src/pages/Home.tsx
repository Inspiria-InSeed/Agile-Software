import {
  ArrowRight,
  ChartNoAxesCombined,
  Hammer,
  Lightbulb,
  Play,
  UsersRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import SectionLabel from '../components/ui/SectionLabel'
import PhotoComposition from '../components/ui/PhotoComposition'
import campus from '../assets/images/home-campus.webp'
import students from '../assets/images/home-students.webp'

// Each object describes one feature; the map below renders four cards from this data.
const advantages = [
  {
    title: 'Learn',
    description: 'Build real-world skills through hands-on work.',
    icon: Lightbulb,
    tone: 'yellow',
  },
  {
    title: 'Collaborate',
    description: 'Work with peers across diverse domains.',
    icon: UsersRound,
    tone: 'blue',
  },
  {
    title: 'Build',
    description: 'Turn ideas into functional solutions.',
    icon: Hammer,
    tone: 'blue',
  },
  {
    title: 'Grow',
    description: 'Showcase your work and build your profile.',
    icon: ChartNoAxesCombined,
    tone: 'yellow',
  },
] as const

// Home has three visible sections: hero, the four advantages, and the involvement call to action.
export default function Home() {
  return (
    <div className="site-container home-page">
      {/* Section 01: Hero text, navigation buttons and campus artwork. */}
      <section className="hero home-hero" aria-labelledby="home-title">
        <div className="hero-copy">
          <SectionLabel>Student innovation platform</SectionLabel>
          <h1 id="home-title" className="display-title">Ideas to<br /><span className="highlight">Impact.</span></h1>
          <p className="hero-description">A collaborative space for Inspiria students to ideate, build, manage and showcase real-world projects.</p>
          <div className="action-row">
            <Link className="button button-primary" to="/contact">Get Started <ArrowRight size={19} aria-hidden="true" /></Link>
            <Link className="button button-outline" to="/about"><Play size={16} fill="currentColor" aria-hidden="true" /> See How It Works</Link>
          </div>
        </div>
        <div className="hero-visual">
          <svg
            className="home-hero-art"
            viewBox="0 0 480 400"
            role="img"
            aria-label="Inspiria Knowledge Campus"
          >
            {/* Define the two fades; later circles refer to these gradient IDs. */}
            <defs>
              <linearGradient id="home-purple-fade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#30358B" stopOpacity="0.52" />
                <stop offset="100%" stopColor="#777AC5" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="home-yellow-fade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFD600" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#FFD600" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Blue circular arc */}
            <path
              d="M 49.17 106.28 A 200 200 0 0 1 327.72 57.17"
              fill="none"
              stroke="#30358B"
              strokeWidth="1.6"
            />
            {/* Rounded yellow background shape */}
            <path
              d="M 6 330
         L 145 102
         Q 150 94 161 91
         L 450 3
         Q 465 -2 465 13
         L 455 330
         Q 455 341 443 341
         L 14 341
         Q 0 341 6 330 Z"
              fill="#FFD600"
            />
            {/* Yellow dot precisely on the circular arc */}
            <circle
              cx="105"
              cy={221 - Math.sqrt(200 ** 2 - 108 ** 2)}
              r="13"
              fill="#FFD600"
            />
            {/* Campus building */}
            <image
              href={campus}
              x="9"
              y="40"
              width="630"
              height="356"
              preserveAspectRatio="xMinYMin meet"
            />
            {/* Translucent purple circle */}
            <circle
              cx="480"
              cy="420"
              r="164"
              fill="url(#home-purple-fade)"
            />
            {/* Faded yellow circle */}
            <circle
              cx="405"
              cy="510"
              r="100"
              fill="url(#home-yellow-fade)"
            />
          </svg>
        </div>
      </section>
      {/* Section 02: The student composition and four advantages. */}
      <section className="advantage-section" aria-labelledby="advantage-title">
        <div className="advantage-visual">
          <PhotoComposition
            src={students}
            alt="Students working together on a laptop"
            variant="home-students"
          />
        </div>
        <div className="advantage-copy">
          <SectionLabel>The iNSEED advantage</SectionLabel>
          <h2 id="advantage-title" className="section-title">More Than <span className="blue-text">Projects</span></h2>
          <p className="section-intro">A complete ecosystem to turn your ideas into real, meaningful outcomes.</p>
          {/* map repeats the same article layout for each object in advantages. Icon is the component stored in the object. */}
          <div className="advantage-grid">
            {advantages.map(({ title, description, icon: Icon, tone }) => (
              <article key={title} className="advantage-item">
                <span className={`feature-icon feature-icon-${tone}`}>
                  <Icon size={28} strokeWidth={1.7} aria-hidden="true" />
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      {/* Section 03: Invite visitors to contact iNSEED or learn more. */}
      <section className="involved-section" aria-labelledby="involved-title">
        <div>
          <SectionLabel>Be a part of iNSEED</SectionLabel>
          <h2 id="involved-title" className="section-title">Get <span className="blue-text">Involved</span></h2>
          <p>Have an idea, a skill, or a project in mind?<br className="desktop-break" /> Join iNSEED and start building with a team.</p>
        </div>
        <div className="action-row involved-actions">
          <Link className="button button-primary" to="/contact">Join iNSEED <ArrowRight size={19} aria-hidden="true" /></Link>
          <Link className="button button-outline" to="/about">Explore Opportunities</Link>
        </div>
      </section>
    </div>
  )
}
