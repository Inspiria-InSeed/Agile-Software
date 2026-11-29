// Confirm the official recipient before publishing. This address is from the supplied contact mockup.
export const CONTACT_EMAIL = 'inseed@inspiria.edu.in'

// One navigation list is reused by the header and footer; as const keeps the literal values narrow in TypeScript.
export const NAVIGATION = [
  { name: 'Home', path: '/' },
  { name: 'About Us', path: '/about' },
  { name: 'Contact', path: '/contact' },
] as const
