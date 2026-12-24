import './TeamTab.css'

export default function TeamTab() {
  return (
    <section className="tm">
      <h2>Team</h2>
      <div className="tm-empty">
        <svg viewBox="0 0 170 100" fill="none" strokeWidth="7" strokeLinecap="round" aria-hidden="true">
          <g stroke="#0647f2">
            <circle cx="35" cy="40" r="13" />
            <circle cx="136" cy="40" r="13" />
            <path d="M4 95c0-20 14-32 35-30M166 95c0-20-14-32-35-30" />
          </g>
          <g stroke="#ffc928">
            <circle cx="86" cy="23" r="19" />
            <path d="M45 97c2-54 80-54 82 0" />
          </g>
        </svg>
        <p>No team has been assigned to this project yet.</p>
        {/* TODO: open the assign team screen when its design is ready */}
        <button type="button">Assign team</button>
      </div>
    </section>
  )
}
