// Teams route composes the shared shell with the independently isolated global teams feature.
import AppShell from '../components/layout/AppShell'
import SectionErrorBoundary from '../components/common/SectionErrorBoundary'
import GlobalTeams from '../features/global-teams/GlobalTeams'

export default function TeamsPage() {
  return <AppShell><SectionErrorBoundary section="Teams page"><GlobalTeams /></SectionErrorBoundary></AppShell>
}
