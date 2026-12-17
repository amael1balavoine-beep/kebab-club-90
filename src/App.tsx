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

type ReviewItem = {
  review_id: string
  pseudo: string
  comment: string | null
  avg_score: number
  created_at: string
  scores?: number[]
}

type SuggestionItem = {
  id: string
  name: string
  city: string
  description: string | null
  suggested_by: string
  created_at: string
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
  const [member, setMember] = useState(() => localStorage.getItem('kebab90_member_pseudo') || '')
  const [memberId, setMemberId] = useState(() => localStorage.getItem('kebab90_member_id') || '')
  const [kebabs, setKebabs] = useState<Kebab[]>([])
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([])
  const [sugName, setSugName] = useState('')
  const [sugCity, setSugCity] = useState('')
  const [sugDesc, setSugDesc] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<Kebab | null>(null)
  const [kebabReviews, setKebabReviews] = useState<ReviewItem[]>([])
  const [ratings, setRatings] = useState<number[]>(Array(7).fill(5))
  const [comment, setComment] = useState('')
  const [search, setSearch] = useState('')
  const [cityFilter, setCityFilter] = useState<'all' | 'Belfort' | 'Bavilliers'>('all')
  const [notice, setNotice] = useState('')

  const isAdmin = member.trim().toLowerCase() === 'ama'

  const average = (values: number[]) =>
    values.length
      ? values.reduce((a, b) => a + b, 0) / values.length
      : 0

  const getRankBadge = (index: number) => {
    if (index === 0) return '🥇 #1'
    if (index === 1) return '🥈 #2'
    if (index === 2) return '🥉 #3'
    return `#${index + 1}`
  }

  const getScoreColor = (score: number) => {
    if (score >= 7.5) return '#27ae60'
    if (score >= 5) return '#e67e22'
    return '#c0392b'
  }

  const getHighlights = (kebabRatings: number[]) => {
    if (!kebabRatings.length) return null

    let bestIndex = 0
    let worstIndex = 0

    for (let i = 1; i < kebabRatings.length; i++) {
      if (kebabRatings[i] > kebabRatings[bestIndex]) bestIndex = i
      if (kebabRatings[i] < kebabRatings[worstIndex]) worstIndex = i
    }

    return {
      bestLabel: criteria[bestIndex],
      bestScore: kebabRatings[bestIndex].toFixed(1),
      worstLabel: criteria[worstIndex],
      worstScore: kebabRatings[worstIndex].toFixed(1),
    }
  }

  const loadSuggestions = async () => {
    if (!supabase) return
    const { data, error } = await supabase
      .from('kebab_suggestions')
      .select('*')
      .order('created_at', { ascending: false })
    if (!error && data) {
      setSuggestions(data as SuggestionItem[])
    }
  }

  const loadKebabReviews = async (kebabId: string) => {
    if (!supabase) return
    const { data, error } = await supabase.rpc('get_kebab_reviews', {
      p_kebab_id: kebabId,
    })
    if (!error && data) {
      setKebabReviews(data as ReviewItem[])
    } else {
      setKebabReviews([])
    }
  }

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
      const reviews = (reviewsData ?? []).filter(
        r => r.kebab_id === k.id
      )

      const avgByCriterion = Array.from({ length: 7 }, (_, i) => {
        const criterionId = i + 1
        const scores = reviews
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
        reviewCount: reviews.length,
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
    loadSuggestions()
  }, [])

  const sortedKebabs = [...kebabs].sort(
    (a, b) => average(b.ratings) - average(a.ratings)
  )

  const filteredKebabs = sortedKebabs.filter(k => {
    const matchesSearch = `${k.name} ${k.city}`
      .toLowerCase()
      .includes(search.toLowerCase())
    const matchesCity =
      cityFilter === 'all' ||
      k.city.trim().toLowerCase() === cityFilter.toLowerCase()
    return matchesSearch && matchesCity
  })

  const login = async () => {
    const cleanPseudo = pseudo.trim()
    if (!cleanPseudo || !code.trim() || !supabase) {
      setNotice('Remplis ton pseudo et le code secret.')
      return
    }

    const storageKey = `kebab90_token_${cleanPseudo.toLowerCase()}`
    const existingToken = localStorage.getItem(storageKey)

    const { data, error } = await supabase.rpc('login_member', {
      p_pseudo: cleanPseudo,
      p_code: code.trim(),
      p_device_token: existingToken,
    })

    if (error || !data || data.length === 0) {
      setNotice(error?.message || 'Connexion impossible.')
      return
    }

    if (data[0].device_token) {
      localStorage.setItem(storageKey, data[0].device_token)
    }

    localStorage.setItem('kebab90_member_id', data[0].member_id)
    localStorage.setItem('kebab90_member_pseudo', data[0].member_pseudo)

    setMemberId(data[0].member_id)
    setMember(data[0].member_pseudo)
    setNotice('Bienvenue au Kebab Club 90 !')
    setPage('home')
  }

  const logout = () => {
    localStorage.removeItem('kebab90_member_id')
    localStorage.removeItem('kebab90_member_pseudo')
    setMember('')
    setMemberId('')
    setPseudo('')
    setCode('')
    setNotice('Tu as bien été déconnecté.')
    setPage('home')
  }

  const submitSuggestion = async () => {
    if (!supabase) return
    if (!member) {
      setNotice('Connecte-toi pour proposer un établissement.')
      setPage('login')
      return
    }
    if (!sugName.trim() || !sugCity.trim()) {
      setNotice('Indique au moins le nom du kebab et la ville.')
      return
    }

    setSaving(true)
    const { error } = await supabase.from('kebab_suggestions').insert({
      name: sugName.trim(),
      city: sugCity.trim(),
      description: sugDesc.trim() || null,
      suggested_by: member,
    })

    if (error) {
      setNotice(`Erreur : ${error.message}`)
      setSaving(false)
      return
    }

    setSugName('')
    setSugCity('')
    setSugDesc('')
    await loadSuggestions()
    setNotice('Merci ! Ta suggestion est maintenant visible par tout le club 💡')
    setSaving(false)
  }

  const deleteSuggestion = async (id: string) => {
    if (!supabase) return
    const { error } = await supabase.from('kebab_suggestions').delete().eq('id', id)
    if (error) {
      setNotice(`Erreur lors de la suppression : ${error.message}`)
      return
    }
    await loadSuggestions()
    setNotice('Suggestion supprimée.')
  }

  const openRatingForm = async (existingReview?: ReviewItem) => {
    if (!member || !memberId || !selected || !supabase) {
      setNotice('Connecte-toi pour noter cet établissement.')
      setPage('login')
      return
    }

    if (existingReview) {
      const { data: myReviewData } = await supabase
        .from('reviews')
        .select('id, comment, ratings(criterion_id, score)')
        .eq('id', existingReview.review_id)
        .single()

      if (myReviewData) {
        const loadedScores = Array.from({ length: 7 }, (_, i) => {
          const found = ((myReviewData as any).ratings ?? []).find(
            (rt: any) => rt.criterion_id === i + 1
          )
          return found ? Number(found.score) : 5
        })
        setRatings(loadedScores)
        setComment(myReviewData.comment || '')
        setPage('rate')
        return
      }
    }

    setRatings(Array(7).fill(5))
    setComment('')
    setPage('rate')
  }

  const submitRating = async () => {
    if (!selected || !memberId || !supabase) return

    setSaving(true)

    const { error } = await supabase.rpc('submit_kebab_review', {
      p_member_id: memberId,
      p_kebab_id: selected.id,
      p_scores: ratings,
      p_comment: comment.trim() || null,
    })

    if (error) {
      setNotice(`Erreur lors de l'enregistrement : ${error.message}`)
      setSaving(false)
      return
    }

    await loadKebabs(selected.id)
    await loadKebabReviews(selected.id)
    setComment('')
    setNotice('Merci ! Ton avis a bien été enregistré 🌯')
    setPage('detail')
    setSaving(false)
  }

  const deleteReview = async (reviewId: string) => {
    if (!selected || !memberId || !supabase) return

    const { error } = await supabase.rpc('delete_kebab_review', {
      p_review_id: reviewId,
      p_member_id: memberId,
    })

    if (error) {
      setNotice(`Erreur lors de la suppression : ${error.message}`)
      return
    }

    await loadKebabs(selected.id)
    await loadKebabReviews(selected.id)
    setNotice('L’avis a bien été supprimé.')
  }

  const selectedHighlights = selected ? getHighlights(selected.ratings) : null

  return (
    <main className="app">
      <nav className="navbar">
        <h2 onClick={() => setPage('home')}>
          🌯 KEBAB CLUB <span>90</span>
        </h2>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button onClick={() => setPage('home')}>🏠 Accueil</button>
          <button onClick={() => setPage('suggestions')}>
            💡 Suggestions ({suggestions.length})
          </button>
          {member ? (
            <>
              <span>
                {isAdmin ? '👑' : '👤'} {member}
              </span>
              <button onClick={logout}>Déconnexion</button>
            </>
          ) : (
            <button onClick={() => setPage('login')}>Connexion</button>
          )}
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

      {page === 'suggestions' && (
        <section className="ranking-section">
          <p className="tag">BOÎTE À IDÉES DU 90</p>
          <h2>💡 Suggestions d'établissements</h2>
          <p>Un kebab manque à l'appel ? Propose-le ici pour tout le club !</p>

          <div className="login" style={{ marginBottom: '24px' }}>
            <input
              placeholder="Nom du kebab (ex: Le Sultan)"
              value={sugName}
              onChange={e => setSugName(e.target.value)}
            />
            <input
              placeholder="Ville (ex: Offemont, Valdoie, Belfort...)"
              value={sugCity}
              onChange={e => setSugCity(e.target.value)}
            />
            <textarea
              placeholder="Adresse ou petite description (facultatif)"
              value={sugDesc}
              onChange={e => setSugDesc(e.target.value)}
              rows={3}
              style={{ width: '100%', padding: '10px', borderRadius: '8px' }}
            />
            <button className="orange" onClick={submitSuggestion} disabled={saving}>
              {saving ? 'ENVOI...' : 'PROPOSER CET ÉTABLISSEMENT'}
            </button>
          </div>

          <h3>Propositions de la communauté ({suggestions.length})</h3>
          {suggestions.length === 0 ? (
            <p>Aucune suggestion pour le moment. Sois le premier à proposer un kebab !</p>
          ) : (
            <div className="kebab-list">
              {suggestions.map(sug => {
                const isAuthor =
                  member &&
                  sug.suggested_by.trim().toLowerCase() === member.trim().toLowerCase()
                return (
                  <article className="kebab-card" key={sug.id}>
                    <h3>{sug.name}</h3>
                    <p>📍 {sug.city}</p>
                    {sug.description && <p>{sug.description}</p>}
                    <p style={{ opacity: 0.7, fontSize: '0.85rem' }}>
                      Proposé par 👤 {sug.suggested_by} le{' '}
                      {new Date(sug.created_at).toLocaleDateString('fr-FR')}
                    </p>
                    {(isAuthor || isAdmin) && (
                      <button
                        onClick={() => deleteSuggestion(sug.id)}
                        style={{ marginTop: '8px', background: '#c0392b', color: 'white' }}
                      >
                        🗑️ Supprimer
                      </button>
                    )}
                  </article>
                )
              })}
            </div>
          )}

          <button onClick={() => setPage('home')}>← Accueil</button>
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

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
            {(['all', 'Belfort', 'Bavilliers'] as const).map(city => (
              <button
                key={city}
                className={cityFilter === city ? 'orange' : undefined}
                onClick={() => setCityFilter(city)}
              >
                {city === 'all' ? 'Toutes les villes' : `📍 ${city}`}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="empty">
              <p>Chargement du classement...</p>
            </div>
          ) : filteredKebabs.length === 0 ? (
            <div className="empty">
              <h3>🌯 Aucun établissement trouvé</h3>
              <p>
                Essaie un autre mot-clé ou change de filtre de ville.
              </p>
            </div>
          ) : (
            <div className="kebab-list">
              {filteredKebabs.map((kebab, index) => (
                <article className="kebab-card" key={kebab.id}>
                  <span className="rank">{getRankBadge(index)}</span>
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
                      loadKebabReviews(kebab.id)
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

          {selectedHighlights && (
            <div style={{ marginTop: '12px' }}>
              <p>
                <strong>💪 Point fort :</strong> {selectedHighlights.bestLabel} ({selectedHighlights.bestScore}/10)
              </p>
              <p>
                <strong>⚠️ Point faible :</strong> {selectedHighlights.worstLabel} ({selectedHighlights.worstScore}/10)
              </p>
            </div>
          )}

          <h3>Les 7 critères</h3>
          <div style={{ display: 'grid', gap: '10px', marginBottom: '16px' }}>
            {criteria.map((criterion, index) => {
              const hasScore = selected.ratings.length > 0
              const score = hasScore ? selected.ratings[index] : 0
              const widthPercent = Math.max(0, Math.min(100, (score / 10) * 100))

              return (
                <div key={criterion}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span>{criterion}</span>
                    <strong>{hasScore ? `${score.toFixed(1)}/10` : 'Non noté'}</strong>
                  </div>
                  <div
                    style={{
                      width: '100%',
                      height: '10px',
                      borderRadius: '999px',
                      background: 'rgba(255, 255, 255, 0.14)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${hasScore ? widthPercent : 0}%`,
                        height: '100%',
                        borderRadius: '999px',
                        background: getScoreColor(score),
                        transition: 'width 0.25s ease',
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <button
            className="orange"
            onClick={() => openRatingForm()}
          >
            NOTER CET ÉTABLISSEMENT
          </button>

          <h3>Avis des membres ({kebabReviews.length})</h3>
          {kebabReviews.length === 0 ? (
            <p>Aucun avis pour le moment. Sois le premier à commenter !</p>
          ) : (
            <div className="kebab-list">
              {kebabReviews.map(rev => {
                const isAuthor =
                  member &&
                  rev.pseudo.trim().toLowerCase() === member.trim().toLowerCase()
                return (
                  <article className="kebab-card" key={rev.review_id}>
                    <strong>
                      👤 {rev.pseudo} — {rev.avg_score}/10
                    </strong>
                    <p style={{ opacity: 0.7, fontSize: '0.85rem' }}>
                      {new Date(rev.created_at).toLocaleDateString('fr-FR')}
                    </p>
                    {rev.comment && <p>« {rev.comment} »</p>}
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                      {isAuthor && (
                        <button
                          onClick={() => openRatingForm(rev)}
                          style={{ background: '#e67e22', color: 'white' }}
                        >
                          ✏️ Modifier mon avis
                        </button>
                      )}
                      {(isAuthor || isAdmin) && (
                        <button
                          onClick={() => deleteReview(rev.review_id)}
                          style={{ background: '#c0392b', color: 'white' }}
                        >
                          {isAdmin && !isAuthor
                            ? '🗑️ Supprimer (Admin)'
                            : '🗑️ Supprimer mon avis'}
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          <button onClick={() => setPage('ranking')}>
            ← Retour au classement
          </button>
        </section>
      )}

      {page === 'rate' && selected && (
        <section className="login">
          <h2>Donner ou modifier une note 🌯</h2>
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

          <textarea
            placeholder="Ton commentaire (facultatif) : viande, accueil, sauce..."
            value={comment}
            onChange={e => setComment(e.target.value)}
            rows={4}
            style={{ width: '100%', padding: '10px', borderRadius: '8px' }}
          />

          <h3>Note finale : {average(ratings).toFixed(1)}/10</h3>

          <button className="orange" onClick={submitRating} disabled={saving}>
            {saving ? 'ENREGISTREMENT...' : 'ENREGISTRER MA NOTE'}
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
