// Settings route keeps account management isolated inside the persistent application shell.
import AppShell from '../components/layout/AppShell'
import SectionErrorBoundary from '../components/common/SectionErrorBoundary'
import SettingsAccounts from '../features/settings-accounts/SettingsAccounts'

export default function SettingsPage() {
  return <AppShell><SectionErrorBoundary section="Settings page"><SettingsAccounts /></SectionErrorBoundary></AppShell>
}
