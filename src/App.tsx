
import { useState } from 'react'
import './App.css'

function App() {
  const [page, setPage] = useState('home')
  const [pseudo, setPseudo] = useState('')
  const [code, setCode] = useState('')

  return (
    <main className="app">
      <nav className="navbar">
        <h2>🌯 KEBAB CLUB <span>90</span></h2>
        <button onClick={() => setPage('login')}>Connexion</button>
      </nav>

      <section className="hero">
        <p className="tag">🔥 LE CLUB DES GOURMANDS DU 90</p>
        <h1>QUI FAIT LE<br />
          <span>MEILLEUR KEBAB</span><br />
          DE BELFORT ?
        </h1>
        <p>Goûte. Note. Classe. Recommence.</p>
        <button className="orange" onClick={() => setPage('login')}>
          REJOINDRE LE CLUB →
        </button>
      </section>

      {page === 'login' && (
        <section className="login">
          <h2>Bienvenue au club 🌯</h2>
          <input placeholder="Ton pseudo"
            value={pseudo}
            onChange={e => setPseudo(e.target.value)} />
          <input placeholder="Code secret du club"
            value={code}
            onChange={e => setCode(e.target.value)} />
          <button className="orange" onClick={() =>
            alert('Inscription à connecter prochainement !')
          }>
            REJOINDRE LE CLUB
          </button>
          <button onClick={() => setPage('home')}>Retour</button>
        </section>
      )}

      <section className="stats">
        <div><strong>90</strong><p>Territoire de Belfort</p></div>
        <div><strong>10/10</strong><p>La note parfaite</p></div>
        <div><strong>∞</strong><p>Kebabs à découvrir</p></div>
      </section>

      <footer>© 2026 KEBAB CLUB 90 — FONDÉ PAR AMA 👑</footer>
    </main>
  )
}

export default App
