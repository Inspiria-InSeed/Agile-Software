import './NoProjectAssigned.css'

type Props = {
  title?: string
  description?: string
}

export default function NoProjectAssigned({
  title = 'No project assigned yet',
  description = 'Your project and tasks will appear here when a teacher assigns your team to a project.',
}: Props) {
  return (
    <section className="npa" aria-labelledby="npa-title">
      <div className="npa-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="9" cy="7" r="4" />
          <path d="M2.5 21v-1.5A4.5 4.5 0 0 1 7 15h4a4.5 4.5 0 0 1 4.5 4.5V21" />
          <path d="M16 3.2a4 4 0 0 1 0 7.6M18.5 15.2a4.5 4.5 0 0 1 3 4.3V21" />
        </svg>
      </div>
      <h2 id="npa-title">{title}</h2>
      <p>{description}</p>
    </section>
  )
}
