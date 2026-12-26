// Shared organization configuration keeps institutional addresses consistent across features and mock APIs.
export const INSTITUTIONAL_EMAIL_DOMAIN =
  import.meta.env.VITE_INSTITUTIONAL_EMAIL_DOMAIN?.trim() || 'inspiria.edu.in'
