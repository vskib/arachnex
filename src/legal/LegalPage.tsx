import { useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { SiteFooter, SiteHeader } from '@/components/landing/SiteChrome'
import { LAWS, LEGAL_DATE, OPERATOR, type LawId } from './laws'
import '@/styles/landing.css'

export interface LegalSection {
  id: string
  title: string
  body: ReactNode
}

/** A law by its name and number, linked to its full text. `short` once it has been named in full. */
export function Law({ id, short = false }: { id: LawId; short?: boolean }) {
  const law = LAWS[id]
  if (short) return <a href={law.url}>{law.name.replace(/ of \d{4}$/, '')}</a>
  return (
    <a href={law.url}>
      {law.name} ({law.number})
    </a>
  )
}

export function Contact() {
  return OPERATOR.email ? (
    <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>
  ) : (
    <strong>(contact email not added yet)</strong>
  )
}

export function LegalPage({ title, intro, sections }: { title: string; intro: ReactNode; sections: LegalSection[] }) {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash])

  return (
    <div className="site">
      <SiteHeader />
      <main className="legal">
        <div className="legal-head">
          <h1>{title}</h1>
          <p>In force from {LEGAL_DATE}</p>
        </div>
        <nav aria-label="On this page" className="legal-contents">
          <ol>
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{s.title}</a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="legal-text">
          <div className="legal-intro">{intro}</div>
          {/* Numbered, because agreements get referred to by section. */}
          {sections.map((s, i) => (
            <section key={s.id} id={s.id}>
              <h2>
                {i + 1}. {s.title}
              </h2>
              {s.body}
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
