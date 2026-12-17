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
  const [memberId, setMemberId] = useState('')
  const [kebabs, setKebabs] = useState<Kebab[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<Kebab | null>(null)
  const [kebabReviews, setKebabReviews] = useState<ReviewItem[]>([])
  const [ratings, setRatings] = useState<number[]>(Array(7).fill(5))
  const [comment, setComment] = useState('')
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')

  const average = (values: number[]) =>
    values.length
      ? values.reduce((a, b) => a + b, 0) / values.length
      : 0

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
  }, [])

  const sortedKebabs = [...kebabs].sort(
    (a, b) => average(b.ratings) - average(a.ratings)
  )

  const login = async () => {
    if (!pseudo.trim() || !code.trim() || !supabase) {
      setNotice('Remplis ton pseudo et le code secret.')
      return
    }

    const { data, error } = await supabase.rpc('login_member', {
      p_pseudo: pseudo.trim(),
      p_code: code.trim(),
    })

    if (error || !data || data.length === 0) {
      setNotice(error?.message || 'Code secret du club incorrect.')
      return
    }

    setMemberId(data[0].member_id)
    setMember(data[0].member_pseudo)
    setNotice('Bienvenue au Kebab Club 90 !')
    setPage('home')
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
    setNotice('Merci ! Ta note et ton avis ont bien été enregistrés 🌯')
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
    setNotice('Ton avis a bien été supprimé.')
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
