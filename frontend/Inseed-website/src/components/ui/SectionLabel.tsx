import type { ReactNode } from 'react'

// children is the text or React content placed between the opening and closing component tags. CSS adds the yellow line.
export default function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="section-label">
    {children}
  </p>
}
