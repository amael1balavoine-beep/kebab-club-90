import { useEffect, useState } from 'react'
import './App.css'
import { supabase } from './supabase'

type Kebab = {
  id: string
  name: string
  city: string
  description: string
  ratings: number[]
  reviewCount: number
}

const criteria = [
  'Qualité de la viande',
  'Qualité du pain',
  'Garniture et légumes',
  'Qualité des sauces',
  'Qualité des frites',
  'Rapport qualité-prix',
  'Propreté de l’établissement',
]

function App() {
  const [page, setPage] = useState('home')
  const [pseudo, setPseudo] = useState('')
  const [code, setCode] = useState('')
  const [member, setMember] = useState('')
  const [kebabs, setKebabs] = useState<Kebab[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<Kebab | null>(null)
  const [ratings, setRatings] = useState<number[]>(Array(7).fill(5))
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')

  const average = (values: number[]) =>
    values.length
      ? values.reduce((a, b) => a + b, 0) / values.length
      : 0

  const loadKebabs = async (keepSelectedId?: string) => {
    setLoading(true)

    if (!supabase) {
      setNotice('Configuration Supabase manquante sur Vercel.')
      setLoading(false)
      return
    }

    const { data: kebabsData, error: kebabsError } = await supabase
      .from('kebabs')
      .select('id, name, city, description')
      .eq('is_active', true)
      .order('name', { ascending: true })

    if (kebabsError) {
      setNotice('Erreur de connexion à la base de données.')
      setLoading(false)
      return
    }

    const { data: reviewsData } = await supabase
      .from('reviews')
      .select('id, kebab_id, ratings(criterion_id, score)')
      .eq('status', 'published')

    const formatted: Kebab[] = (kebabsData ?? []).map(k => {
      const kebabReviews = (reviewsData ?? []).filter(
        r => r.kebab_id === k.id
      )

      const avgByCriterion = Array.from({ length: 7 }, (_, i) => {
        const criterionId = i + 1
        const scores = kebabReviews
          .flatMap((r: any) => r.ratings ?? [])
          .filter((rt: any) => rt.criterion_id === criterionId)
          .map((rt: any) => Number(rt.score))

        return scores.length ? average(scores) : null
      })

      const hasRatings = avgByCriterion.some(v => v !== null)

      return {
        id: k.id,
        name: k.name,
        city: k.city,
        description: k.description || 'Découvrez cet établissement.',
        ratings: hasRatings
          ? avgByCriterion.map(v => v ?? 0)
          : [],
        reviewCount: kebabReviews.length,
      }
    })

    setKebabs(formatted)

    if (keepSelectedId) {
      const updatedSelected = formatted.find(k => k.id === keepSelectedId)
      if (updatedSelected) setSelected(updatedSelected)
    }

    setLoading(false)
  }

  useEffect(() => {
    loadKebabs()
  }, [])

  const sortedKebabs = [...kebabs].sort(
    (a, b) => average(b.ratings) - average(a.ratings)
  )

  const login = () => {
    if (!pseudo.trim() || !code.trim()) {
      setNotice('Remplis ton pseudo et le code secret.')
      return
    }

    setMember(pseudo.trim())
    setNotice('Bienvenue au Kebab Club 90 !')
    setPage('home')
  }

  const submitRating = async () => {
    if (!selected || !member || !supabase) return

    setSaving(true)

    try {
      // 1. Créer l'avis dans la table reviews
      const { data: reviewData, error: reviewError } = await supabase
        .from('reviews')
        .insert({
          kebab_id: selected.id,
          status: 'published',
        })
        .select('id')
        .single()

      if (reviewError || !reviewData) {
        setNotice(`Erreur lors de l'enregistrement de l'avis : ${reviewError?.message || 'inconnue'}`)
        setSaving(false)
        return
      }

      // 2. Créer les 7 notes dans la table ratings
      const ratingRows = ratings.map((score, index) => ({
        review_id: reviewData.id,
        criterion_id: index + 1,
        score,
      }))

      const { error: ratingsError } = await supabase
        .from('ratings')
        .insert(ratingRows)

      if (ratingsError) {
        setNotice(`Avis créé mais erreur sur les notes : ${ratingsError.message}`)
        setSaving(false)
        return
      }

      // 3. Recharger les vraies moyennes depuis Supabase
      await loadKebabs(selected.id)

      setNotice('Merci ! Ta note a bien été enregistrée dans le classement 🌯')
      setPage('detail')
    } catch {
      setNotice('Une erreur inattendue est survenue.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="app">
      <nav className="navbar">
        <h2 onClick={() => setPage('home')}>
          🌯 KEBAB CLUB <span>90</span>
        </h2>

        <div>
          {member && <span>👤 {member} </span>}
          <button onClick={() => setPage(member ? 'home' : 'login')}>
            {member ? 'Accueil' : 'Connexion'}
          </button>
        </div>
      </nav>

      {notice && (
        <div className="notice">
          {notice}
          <button onClick={() => setNotice('')}>×</button>
        </div>
      )}

      {page === 'home' && (
        <>
          <section className="hero">
            <p className="tag">🔥 LE CLUB DES GOURMANDS DU 90</p>
            <h1>
              QUI FAIT LE<br />
              <span>MEILLEUR KEBAB</span><br />
              DE BELFORT ?
            </h1>
            <p>Goûte. Note. Classe. Recommence.</p>

            <button
              className="orange"
              onClick={() => setPage(member ? 'ranking' : 'login')}
            >
              REJOINDRE LE CLUB →
            </button>
          </section>

          <section className="stats">
            <div>
              <strong>90</strong>
              <p>Territoire de Belfort</p>
            </div>
            <div>
              <strong>{kebabs.length}</strong>
              <p>Établissements</p>
            </div>
            <div>
              <strong>7</strong>
              <p>Critères de notation</p>
            </div>
          </section>

          <section className="ranking-section">
            <p className="tag">LE PALMARÈS DU 90</p>
            <h2>🏆 Le classement général</h2>
            <p>Les meilleurs kebabs du Territoire de Belfort.</p>

            <button className="orange" onClick={() => setPage('ranking')}>
              VOIR LE CLASSEMENT →
            </button>
          </section>

          <section className="criteria-section">
            <h2>Nos 7 critères de notation</h2>
            <div className="criteria-grid">
              {criteria.map((criterion, index) => (
                <div className="criterion" key={criterion}>
                  <strong>{['🥩', '🥖', '🥗', '🥫', '🍟', '💰', '🧼'][index]}</strong>
                  <p>{criterion}</p>
                  <span>/10</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {page === 'login' && (
        <section className="login">
          <h2>Bienvenue au club 🌯</h2>
          <p>Rejoins les passionnés de kebabs du 90.</p>

          <input
            placeholder="Ton pseudo"
            value={pseudo}
            onChange={e => setPseudo(e.target.value)}
          />

          <input
            type="password"
            placeholder="Code secret du club"
            value={code}
            onChange={e => setCode(e.target.value)}
          />

          <button className="orange" onClick={login}>
            REJOINDRE LE CLUB
          </button>

          <button onClick={() => setPage('home')}>Retour</button>
        </section>
      )}

      {page === 'ranking' && (
        <section className="ranking-section">
          <p className="tag">KEBAB CLUB 90</p>
          <h2>🏆 Classement des kebabs</h2>

          <input
            className="search-input"
            placeholder="Rechercher un kebab ou une ville..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          {loading ? (
            <div className="empty">
              <p>Chargement du classement...</p>
            </div>
          ) : sortedKebabs.filter(k =>
            `${k.name} ${k.city}`.toLowerCase().includes(search.toLowerCase())
          ).length === 0 ? (
            <div className="empty">
              <h3>🌯 Le classement arrive !</h3>
              <p>
                Les établissements du Territoire de Belfort
                apparaîtront ici.
              </p>
            </div>
          ) : (
            <div className="kebab-list">
              {sortedKebabs
                .filter(k =>
                  `${k.name} ${k.city}`.toLowerCase().includes(search.toLowerCase())
                )
                .map((kebab, index) => (
                  <article className="kebab-card" key={kebab.id}>
                    <span className="rank">#{index + 1}</span>
                    <h3>{kebab.name}</h3>
                    <p>📍 {kebab.city}</p>
                    <strong>
                      {kebab.ratings.length
                        ? `${average(kebab.ratings).toFixed(1)}/10 (${kebab.reviewCount} avis)`
                        : 'Pas encore noté'}
                    </strong>
                    <button
                      onClick={() => {
                        setSelected(kebab)
                        setPage('detail')
                      }}
                    >
                      Voir la fiche →
                    </button>
                  </article>
                ))}
            </div>
          )}

          <button onClick={() => setPage('home')}>← Accueil</button>
        </section>
      )}

      {page === 'detail' && selected && (
        <section className="ranking-section">
          <p className="tag">FICHE ÉTABLISSEMENT</p>
          <h2>{selected.name}</h2>
          <p>📍 {selected.city}</p>
          <p>{selected.description}</p>

          <h3>Note générale</h3>
          <strong>
            {selected.ratings.length
              ? `${average(selected.ratings).toFixed(1)}/10 (${selected.reviewCount} avis)`
              : 'Pas encore de note'}
          </strong>

          <h3>Les 7 critères</h3>
          {criteria.map((criterion, index) => (
            <p key={criterion}>
              {criterion} : {selected.ratings.length ? `${selected.ratings[index].toFixed(1)}/10` : 'Non noté'}
            </p>
          ))}

          <button
            className="orange"
            onClick={() => {
              if (!member) {
                setNotice('Connecte-toi pour noter cet établissement.')
                setPage('login')
                return
              }
              setRatings(Array(7).fill(5))
              setPage('rate')
            }}
          >
            NOTER CET ÉTABLISSEMENT
          </button>

          <button onClick={() => setPage('ranking')}>
            ← Retour au classement
          </button>
        </section>
      )}

      {page === 'rate' && selected && (
        <section className="login">
          <h2>Donner une note 🌯</h2>
          <p>{selected.name}</p>

          {criteria.map((criterion, index) => (
            <label key={criterion}>
              {criterion}
              <select
                value={ratings[index]}
                onChange={e => {
                  const updated = [...ratings]
                  updated[index] = Number(e.target.value)
                  setRatings(updated)
                }}
              >
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(value => (
                  <option value={value} key={value}>
                    {value}/10
                  </option>
                ))}
              </select>
            </label>
          ))}

          <h3>Note finale : {average(ratings).toFixed(1)}/10</h3>

          <button className="orange" onClick={submitRating} disabled={saving}>
            {saving ? 'ENREGISTREMENT...' : 'PUBLIER MA NOTE'}
          </button>
          <button onClick={() => setPage('detail')} disabled={saving}>
            Annuler
          </button>
        </section>
      )}

      <footer>
        © 2026 KEBAB CLUB 90 — FONDÉ PAR AMA 👑
      </footer>
    </main>
  )
}

export default App
