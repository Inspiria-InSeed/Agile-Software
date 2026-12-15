import { useId, useState, useRef } from 'react'
import type { FormEvent } from 'react'
import { Mail, MapPin } from 'lucide-react'
import emailjs from '@emailjs/browser'
import ReCAPTCHA from 'react-google-recaptcha'

import SectionLabel from '../components/ui/SectionLabel'
import { CONTACT_EMAIL } from '../constants/site'
import { EMAILJS_CONFIG, RECAPTCHA_SITE_KEY } from '../constants/emailjs'
import campus from '../assets/images/about-campus.webp'

import './Contact.css'


// ==================================================
// CAMPUS ARTWORK
// ==================================================

// SVG coordinates keep the photograph and decorative
// shapes aligned at different screen sizes.

function ContactCampusArtwork() {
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
      <svg
        viewBox="0 0 350 190"
        aria-hidden="true"
        focusable="false"
      >
        {/* Image clipping and colour gradients */}
        <defs>
          <clipPath id={crop}>
            <rect x="36" y="15" width="314" height="173" />
          </clipPath>

          <linearGradient id={blue} x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0"
              stopColor="#30358B"
              stopOpacity=".54"
            />
            <stop
              offset="1"
              stopColor="#777AC5"
              stopOpacity="0"
            />
          </linearGradient>

          <linearGradient id={yellow} x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0"
              stopColor="#FFD600"
              stopOpacity=".39"
            />
            <stop
              offset=".85"
              stopColor="#FFD600"
              stopOpacity="0"
            />
          </linearGradient>
        </defs>

        {/* Blue circular outline */}
        <circle
          cx="91"
          cy="83"
          r="82"
          fill="none"
          stroke="#30358B"
          strokeWidth="1.8"
        />

        {/* Yellow background shape */}
        <path
          d="M 7 100 L 77 42 Q 85 35 93 47 L 170 139 Q 174 150 160 148 L 8 114 Q -4 111 7 100 Z"
          fill="#FFD600"
        />

        {/* Yellow dot */}
        <circle
          cx="29.14"
          cy="29.17"
          r="12"
          fill="#FFD600"
        />

        {/* Campus photograph */}
        <image
          href={campus}
          x="36"
          y="15"
          width="350"
          height="310.61"
          preserveAspectRatio="xMinYMin meet"
          clipPath={`url(#${crop})`}
        />

        {/* Translucent blue circle */}
        <circle
          cx="410"
          cy="133"
          r="132"
          fill={`url(#${blue})`}
        />

        {/* Translucent yellow circle */}
        <circle
          cx="350"
          cy="246"
          r="94"
          fill={`url(#${yellow})`}
        />
      </svg>
    </div>
  )
}


// ==================================================
// CONTACT PAGE
// ==================================================

export default function Contact() {

  // Stores the message displayed below the form.
  const [notice, setNotice] = useState('')

  // Tracks whether an email is currently being sent.
  const [isSending, setIsSending] = useState(false)

  // Provides access to the CAPTCHA verification token.
  const captchaRef = useRef<ReCAPTCHA>(null)


  // ==================================================
  // FORM SUBMISSION
  // ==================================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {

    // Prevent the browser from reloading the page.
    event.preventDefault()

    // Prevent repeated submissions.
    if (isSending) return

    // Access the submitted form and its values.
    const form = event.currentTarget
    const data = new FormData(form)

    // Collect and clean the visitor's information.
    const values = {
      name: String(data.get('name') ?? '').trim(),
      email: String(data.get('email') ?? '').trim(),
      subject: String(data.get('subject') ?? '').trim(),
      message: String(data.get('message') ?? '').trim(),
    }

    // Check that all required fields are completed.
    if (
      !values.name ||
      !values.email ||
      !values.subject ||
      !values.message
    ) {
      setNotice('Please complete all four fields.')
      return
    }

    // Retrieve the CAPTCHA verification token.
    const captchaToken = captchaRef.current?.getValue()

    // Prevent submission without CAPTCHA verification.
    if (!captchaToken) {
      setNotice('Please complete the CAPTCHA verification.')
      return
    }

    // Display the sending status.
    setIsSending(true)
    setNotice('Sending your message...')

    try {

      // Send the form information and CAPTCHA token
      // directly to the EmailJS service.
      await emailjs.send(
        EMAILJS_CONFIG.serviceId,
        EMAILJS_CONFIG.templateId,
        {
          name: values.name,
          email: values.email,
          title: values.subject,
          message: values.message,
          'g-recaptcha-response': captchaToken,
        },
        {
          publicKey: EMAILJS_CONFIG.publicKey,
        }
      )

      // Clear the form after a successful submission.
      form.reset()

      // Display the success message.
      setNotice('Your message has been sent successfully!')

    } catch (error) {

      // Log the error for debugging.
      console.error('EmailJS error:', error)

      // Inform the visitor that submission failed.
      setNotice('Unable to send your message. Please try again.')

    } finally {

      // Reset CAPTCHA for the next submission.
      captchaRef.current?.reset()

      // Re-enable the submit button.
      setIsSending(false)
    }
  }


  // ==================================================
  // PAGE LAYOUT
  // ==================================================

  return (
    <div className="site-container contact-page">

      {/* SECTION 01: Contact introduction */}

      <section
        className="hero contact-hero"
        aria-labelledby="contact-title"
      >
        <div className="hero-copy">

          <SectionLabel>Contact us</SectionLabel>

          <h1
            id="contact-title"
            className="display-title contact-title"
          >
            Let’s build<br />
            something <span className="highlight">together.</span>
          </h1>

          <p className="hero-description">
            Have a project in mind or a business need? Get in
            touch with us. We’d love to collaborate and bring
            your ideas to life.
          </p>

        </div>

        <div className="hero-visual">
          <ContactCampusArtwork />
        </div>

      </section>


      <section
        className="contact-grid"
        aria-label="Contact details and message form"
      >

        {/* SECTION 02: Contact information */}

        <aside
          className="contact-details"
          aria-label="Contact information"
        >

          {/* Email address */}

          <div className="contact-detail">

            <span className="feature-icon feature-icon-blue">
              <Mail
                size={26}
                strokeWidth={1.7}
                aria-hidden="true"
              />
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


          {/* Campus location */}

          <div className="contact-detail">

            <span className="feature-icon feature-icon-blue">
              <MapPin
                size={26}
                strokeWidth={1.7}
                aria-hidden="true"
              />
            </span>

            <div>
              <h2>Location</h2>

              <address>
                Inspiria Knowledge Campus,<br />
                Himachal Vihar, Matigara,<br />
                Siliguri – 734010, West Bengal
              </address>

            </div>

          </div>

        </aside>


        {/* SECTION 03: Contact form */}

        <div className="form-card">

          <h2>Send us a message</h2>

          <form
            onSubmit={handleSubmit}
            className="contact-form"
            onChange={() => {
              if (notice && !isSending) setNotice('')
            }}
          >

            <div className="form-row">

              {/* Full name */}

              <label htmlFor="contact-name">
                Full Name <span aria-hidden="true">*</span>

                <input
                  id="contact-name"
                  name="name"
                  autoComplete="name"
                  placeholder="Enter your name"
                  required
                  maxLength={100}
                />
              </label>


              {/* Email address */}

              <label htmlFor="contact-email">
                Email Address <span aria-hidden="true">*</span>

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


            {/* Subject */}

            <label htmlFor="contact-subject">
              Subject <span aria-hidden="true">*</span>

              <input
                id="contact-subject"
                name="subject"
                placeholder="What is this about?"
                required
                maxLength={120}
              />
            </label>


            {/* Message */}

            <label htmlFor="contact-message">
              Message <span aria-hidden="true">*</span>

              <textarea
                id="contact-message"
                name="message"
                rows={3}
                placeholder="Tell us about your project, idea or requirement…"
                required
                maxLength={1500}
              />
            </label>


            {/* Google reCAPTCHA spam protection */}

            <div className="captcha-container">

              <ReCAPTCHA
                ref={captchaRef}
                sitekey={RECAPTCHA_SITE_KEY}
                onErrored={() => {
                  setNotice(
                    'CAPTCHA failed to load. Please refresh the page.'
                  )
                }}
              />

            </div>


            {/* Submit button */}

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


            {/* Submission status message */}

            <p role="status" className="form-notice">
              {notice}
            </p>

          </form>

        </div>

      </section>

    </div>
  )
}