import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import { Mail, MapPin } from 'lucide-react'
import SectionLabel from '../components/ui/SectionLabel'
import { CONTACT_EMAIL } from '../constants/site'
import emailjs from '@emailjs/browser'
import { EMAILJS_CONFIG } from '../constants/emailjs'
import campus from '../assets/images/about-campus.webp'
import './Contact.css'

// The reference deliberately shows the upper facade, not the entire walkway.
// A fixed SVG coordinate system keeps the dot exactly on the orbit at every size.
function ContactCampusArtwork() {
  // Create unique IDs for the crop and gradient definitions so the SVG references point to this instance.
  const id = useId()
  const crop = `${id}-crop`
  const blue = `${id}-blue`
  const yellow = `${id}-yellow`

  return (
    <div
      className="contact-campus-art"
      role="img"
      aria-label="Inspiria Knowledge Campus entrance"
    >
      <svg viewBox="0 0 350 190" aria-hidden="true" focusable="false">
        {/* The clipping rectangle and fades are referenced by ID in the shapes below. */}
        <defs>
          <clipPath id={crop}>
            <rect x="36" y="15" width="314" height="173" />
          </clipPath>
          <linearGradient id={blue} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#30358B" stopOpacity=".54" />
            <stop offset="1" stopColor="#777AC5" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={yellow} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFD600" stopOpacity=".39" />
            <stop offset=".85" stopColor="#FFD600" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle cx="91" cy="83" r="82" fill="none" stroke="#30358B" strokeWidth="1.8" />
        <path d="M 7 100 L 77 42 Q 85 35 93 47 L 170 139 Q 174 150 160 148 L 8 114 Q -4 111 7 100 Z" fill="#FFD600" />
        <circle cx="29.14" cy="29.17" r="12" fill="#FFD600" />
        <image
          href={campus}
          x="36"
          y="15"
          width="350"
          height="310.61"
          preserveAspectRatio="xMinYMin meet"
          clipPath={`url(#${crop})`}
        />
        <circle cx="410" cy="133" r="132" fill={`url(#${blue})`} />
        <circle cx="350" cy="246" r="94" fill={`url(#${yellow})`} />
      </svg>
    </div>
  )
}

// The page stores a short status message in React state. Form values are read on submission, rather than stored in state.
export default function Contact() {
  const [notice, setNotice] = useState('')
  const [isSending, setIsSending] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (isSending) return

    const form = event.currentTarget
    const data = new FormData(form)

    const values = {
      name: String(data.get('name') ?? '').trim(),
      email: String(data.get('email') ?? '').trim(),
      subject: String(data.get('subject') ?? '').trim(),
      message: String(data.get('message') ?? '').trim(),
    }

    // Validate the form fields.
    if (!values.name || !values.email || !values.subject || !values.message) {
      setNotice('Please complete all four fields.')
      return
    }

    setIsSending(true)
    setNotice('Sending your message...')

    try {
      // Send the email directly through EmailJS.
      await emailjs.send(
        EMAILJS_CONFIG.serviceId,
        EMAILJS_CONFIG.templateId,
        {
          name: values.name,
          email: values.email,
          title: values.subject,
          message: values.message,
        },
        {
          publicKey: EMAILJS_CONFIG.publicKey,
        }
      )

      form.reset()
      setNotice('Your message has been sent successfully!')
    } catch (error) {
      console.error('EmailJS error:', error)
      setNotice('Unable to send your message. Please try again.')
    } finally {
      setIsSending(false)
    }
  }

  return (
    <div className="site-container contact-page">
      {/* Section 01: Contact introduction and campus artwork. */}
      <section className="hero contact-hero" aria-labelledby="contact-title">
        <div className="hero-copy">
          <SectionLabel>Contact us</SectionLabel>
          <h1 id="contact-title" className="display-title contact-title">Let’s build<br />something <span className="highlight">together.</span></h1>
          <p className="hero-description">Have a project in mind or a business need? Get in touch with us. We’d love to collaborate and bring your ideas to life.</p>
        </div>
        <div className="hero-visual">
          <ContactCampusArtwork />
        </div>
      </section>
      <section className="contact-grid" aria-label="Contact details and message form">
        {/* Section 02: The public Gmail address and campus location. */}
        <aside className="contact-details" aria-label="Contact information">
          <div className="contact-detail">
            <span className="feature-icon feature-icon-blue">
              <Mail size={26} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <div>
              <h2>Email</h2>
              <a
                className="contact-email"
                href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(CONTACT_EMAIL)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {CONTACT_EMAIL}
              </a>
            </div>
          </div>
          <div className="contact-detail">
            <span className="feature-icon feature-icon-blue">
              <MapPin size={26} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <div>
              <h2>Location</h2>
              <address>Inspiria Knowledge Campus,<br />Himachal Vihar, Matigara,<br />Siliguri – 734010, West Bengal</address>
            </div>
          </div>
        </aside>
        {/* Section 03: Collect visitor information and send the message directly through EmailJS. */}
        <div className="form-card">
          <h2>Send us a message</h2>
          {/* onSubmit connects the form to handleSubmit. Editing a field clears the previous notice. */}
          <form
            onSubmit={handleSubmit}
            className="contact-form"
            onChange={() => {
              if (notice) setNotice('')
            }}
          >
            <div className="form-row">
              <label htmlFor="contact-name">Full Name <span aria-hidden="true">*</span>
                <input
                  id="contact-name"
                  name="name"
                  autoComplete="name"
                  placeholder="Enter your name"
                  required
                  maxLength={100}
                />
              </label>
              <label htmlFor="contact-email">Email Address <span aria-hidden="true">*</span>
                <input
                  id="contact-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your email"
                  required
                  maxLength={254}
                />
              </label>
            </div>
            <label htmlFor="contact-subject">Subject <span aria-hidden="true">*</span>
              <input
                id="contact-subject"
                name="subject"
                placeholder="What is this about?"
                required
                maxLength={120}
              />
            </label>
            <label htmlFor="contact-message">Message <span aria-hidden="true">*</span>
              <textarea
                id="contact-message"
                name="message"
                rows={3}
                placeholder="Tell us about your project, idea or requirement…"
                required
                maxLength={1500}
              />
            </label>
            {/* Disable the submit button while EmailJS sends the message. */}
<div className="form-actions">
  <p className="form-help">
    Your message will be sent directly to the iNSEED team.
  </p>

  <button
    className="button button-primary"
    type="submit"
    disabled={isSending}
  >
    {isSending ? 'Sending...' : 'Send Message'}
  </button>
</div>
            <p role="status" className="form-notice">
              {notice}
            </p>
          </form>
        </div>
      </section>
    </div>
  )
}
