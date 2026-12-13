/**
 * The Philippine laws the public pages cite. Section numbers were checked
 * against the full text at each address on 13 December 2026. Check them again
 * when changing the wording.
 */
export const LAWS = {
  privacy: {
    name: 'Data Privacy Act of 2012',
    number: 'Republic Act No. 10173',
    url: 'https://lawphil.net/statutes/repacts/ra2012/ra_10173_2012.html',
  },
  vawc: {
    name: 'Anti-Violence Against Women and Their Children Act of 2004',
    number: 'Republic Act No. 9262',
    url: 'https://lawphil.net/statutes/repacts/ra2004/ra_9262_2004.html',
  },
  safeSpaces: {
    name: 'Safe Spaces Act',
    number: 'Republic Act No. 11313',
    url: 'https://lawphil.net/statutes/repacts/ra2019/ra_11313_2019.html',
  },
  cybercrime: {
    name: 'Cybercrime Prevention Act of 2012',
    number: 'Republic Act No. 10175',
    url: 'https://lawphil.net/statutes/repacts/ra2012/ra_10175_2012.html',
  },
  ecommerce: {
    name: 'Electronic Commerce Act of 2000',
    number: 'Republic Act No. 8792',
    url: 'https://lawphil.net/statutes/repacts/ra2000/ra_8792_2000.html',
  },
  majority: {
    name: 'law setting the age of majority at 18',
    number: 'Republic Act No. 6809',
    url: 'https://lawphil.net/statutes/repacts/ra1989/ra_6809_1989.html',
  },
} as const

export type LawId = keyof typeof LAWS

/** Sent with each sign-up, so it's known which version a person agreed to. Change it when either document changes. */
export const LEGAL_VERSION = '2026-12-13.2'
export const LEGAL_DATE = '13 December 2026'

/**
 * Who answers for people's data (Data Privacy Act, sections 16 and 21), from
 * VITE_LEGAL_NAME and VITE_LEGAL_EMAIL. The pages say so when they're missing.
 */
export const OPERATOR = {
  name: (import.meta.env.VITE_LEGAL_NAME as string | undefined)?.trim() || null,
  email: (import.meta.env.VITE_LEGAL_EMAIL as string | undefined)?.trim() || null,
}
