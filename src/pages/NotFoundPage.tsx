import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'

export default function NotFoundPage({ language }: { language: 'hr' | 'en' }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-24 text-center text-plum dark:text-pearl">
      <Helmet><title>404 — Ani’s Studio</title><meta name="robots" content="noindex" /></Helmet>
      <h1 className="font-heading text-3xl font-bold">404 — {language === 'hr' ? 'Stranica nije pronađena' : 'Page not found'}</h1>
      <p className="my-6">{language === 'hr' ? 'Provjerite adresu ili se vratite na naslovnicu.' : 'Check the address or return to the home page.'}</p>
      <Link className="btn btn-primary" to="/">{language === 'hr' ? 'Na naslovnicu' : 'Back home'}</Link>
    </main>
  )
}
