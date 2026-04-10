# AI Recommendations Algorithm — Design Spec

## Goal

Remplacer le système de recommandations IA actuel (prompt basique) par un algorithme personnalisé de haute précision, basé sur un fingerprint de goût calculé, un système anti-répétition et une diversification dynamique par seed aléatoire.

## Architecture

Le traitement se fait entièrement côté **Supabase Edge Function** (`ai-recommendations`). Le client React Native conserve la même interface (`useAIForYou`, `useAISimilar`). Deux nouvelles tables Supabase sont introduites. Le hook `useLibrary` est étendu pour stocker réalisateur et casting au moment de l'ajout.

**Tech Stack :** Deno (Edge Function), Supabase PostgreSQL, Claude Haiku (`claude-haiku-4-5-20251001`), TMDB API, React Query v5.

---

## Section 1 — Couche données

### 1.1 Migration `user_media`

Ajout de deux colonnes lors de l'ajout d'un film :

```sql
ALTER TABLE user_media ADD COLUMN IF NOT EXISTS director text;
ALTER TABLE user_media ADD COLUMN IF NOT EXISTS cast jsonb; -- tableau des 3 premiers acteurs: ["Actor 1", "Actor 2", "Actor 3"]
```

Ces champs sont peuplés via l'endpoint TMDB :
- Films : `GET /movie/{id}/credits` → `crew` filtré sur `job === "Director"` + `cast[0..2]`
- Séries : `GET /tv/{id}/credits` → `crew` filtré sur `job === "Creator"` ou premier `department === "Directing"` + `cast[0..2]`

### 1.2 Nouvelle table `ai_recommendations_shown`

Trace les films déjà proposés à chaque utilisateur pour éviter la répétition.

```sql
CREATE TABLE ai_recommendations_shown (
  user_id    uuid REFERENCES auth.users NOT NULL,
  tmdb_id    integer NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('movie', 'tv')),
  shown_at   timestamptz DEFAULT now(),
  PRIMARY KEY (user_id, tmdb_id, media_type)
);

-- RLS : chaque utilisateur ne voit que ses propres entrées
ALTER TABLE ai_recommendations_shown ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own_shown" ON ai_recommendations_shown
  FOR ALL USING (auth.uid() = user_id);

-- Index pour les requêtes par user_id + date
CREATE INDEX ON ai_recommendations_shown (user_id, shown_at DESC);
```

**Fenêtre d'exclusion :** 90 jours. Un film montré il y a plus de 90 jours redevient éligible.

---

## Section 2 — Algorithme de fingerprint

Calculé dans l'edge function à partir de la bibliothèque complète de l'utilisateur.

### 2.1 Score de genres

```typescript
// temporal_weight : films ajoutés dans les 30 derniers jours = ×2
function genreScores(library: LibraryEntry[]): Record<string, number> {
  const now = Date.now()
  const scores: Record<string, number> = {}
  
  for (const entry of library) {
    if (!entry.rating || !entry.genres) continue
    const ageMs = now - new Date(entry.updated_at).getTime()
    const temporalWeight = ageMs < 30 * 24 * 3600 * 1000 ? 2.0 : 1.0
    
    for (const genre of entry.genres) {
      scores[genre.name] = (scores[genre.name] ?? 0) + entry.rating * temporalWeight
    }
  }
  
  // Normalise en pourcentages
  const total = Object.values(scores).reduce((a, b) => a + b, 0)
  return Object.fromEntries(
    Object.entries(scores)
      .map(([g, s]) => [g, Math.round((s / total) * 100)])
      .sort((a, b) => (b[1] as number) - (a[1] as number))
      .slice(0, 6) // top 6 genres
  )
}
```

### 2.2 Réalisateurs affins

Réalisateurs avec ≥ 2 films dans la bibliothèque ET moyenne de notes ≥ 4.0.

```typescript
function topDirectors(library: LibraryEntry[]): string[] {
  const map: Record<string, { total: number; count: number }> = {}
  for (const e of library) {
    if (!e.director || !e.rating) continue
    map[e.director] ??= { total: 0, count: 0 }
    map[e.director].total += e.rating
    map[e.director].count += 1
  }
  return Object.entries(map)
    .filter(([, v]) => v.count >= 2 && v.total / v.count >= 4.0)
    .sort((a, b) => b[1].total / b[1].count - a[1].total / a[1].count)
    .map(([name]) => name)
    .slice(0, 5)
}
```

### 2.3 Acteurs affins

Acteurs apparaissant dans ≥ 3 films avec moyenne de notes ≥ 4.0.

```typescript
function topActors(library: LibraryEntry[]): string[] {
  const map: Record<string, { total: number; count: number }> = {}
  for (const e of library) {
    if (!e.cast || !e.rating) continue
    for (const actor of (e.cast as string[])) {
      map[actor] ??= { total: 0, count: 0 }
      map[actor].total += e.rating
      map[actor].count += 1
    }
  }
  return Object.entries(map)
    .filter(([, v]) => v.count >= 3 && v.total / v.count >= 4.0)
    .sort((a, b) => b[1].count - a[1].count)
    .map(([name]) => name)
    .slice(0, 6)
}
```

### 2.4 Préférence d'époque

Répartition par décennie, pondérée par note.

```typescript
function eraDistribution(library: LibraryEntry[]): Record<string, number> {
  const map: Record<string, number> = {}
  for (const e of library) {
    if (!e.year || !e.rating) continue
    const decade = `${Math.floor(parseInt(e.year) / 10) * 10}s`
    map[decade] = (map[decade] ?? 0) + e.rating
  }
  const total = Object.values(map).reduce((a, b) => a + b, 0)
  return Object.fromEntries(
    Object.entries(map)
      .map(([d, s]) => [d, Math.round((s / total) * 100)])
      .sort((a, b) => (b[1] as number) - (a[1] as number))
  )
}
```

### 2.5 Calibration de notation

```typescript
function ratingProfile(library: LibraryEntry[]): { avg: number; label: string } {
  const rated = library.filter((e) => e.rating)
  const avg = rated.reduce((s, e) => s + e.rating!, 0) / (rated.length || 1)
  const label = avg < 2.8 ? 'très exigeant' : avg < 3.5 ? 'exigeant' : avg < 4.2 ? 'équilibré' : 'enthousiaste'
  return { avg: Math.round(avg * 10) / 10, label }
}
```

### 2.6 Signal d'humeur récente

Les 5 films les plus récemment ajoutés (< 30 jours) sont extraits séparément pour détecter le mood du moment.

---

## Section 3 — Anti-répétition & diversité

### 3.1 Exclusion des films déjà montrés

Au début de l'edge function, query des films montrés dans les 90 derniers jours :

```typescript
const { data: shownData } = await supabase
  .from('ai_recommendations_shown')
  .select('tmdb_id, media_type')
  .eq('user_id', user.id)
  .gte('shown_at', new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString())

const shownIds = new Set(shownData?.map((r) => `${r.media_type}-${r.tmdb_id}`) ?? [])
```

### 3.2 Seed de diversité

Entier aléatoire 0-9999 généré à chaque appel, déterminant un angle de diversité transmis à Claude :

| Plage | Angle |
|-------|-------|
| 0–1999 | Priorité cinéma non-anglophone (Europe, Asie, Amérique Latine) |
| 2000–3999 | Priorité films/séries avant 1990 |
| 4000–5999 | Priorité pépites méconnues (< 50 000 votes TMDB) |
| 6000–7999 | Priorité réalisateurs affins avec leurs œuvres moins connues |
| 8000–9999 | Mix équilibré — représenter chaque genre dominant |

### 3.3 Stockage des résultats affichés

Après filtrage et sélection des 12 films finaux, insert dans `ai_recommendations_shown` :

```typescript
await supabase.from('ai_recommendations_shown').upsert(
  finalResults.map((f) => ({
    user_id:    user.id,
    tmdb_id:    f.id,
    media_type: f.media_type,
  }))
)
```

`upsert` avec `{ onConflict: 'user_id,tmdb_id,media_type', ignoreDuplicates: true }` — `shown_at` n'est pas mis à jour sur conflit pour conserver la date originale.

---

## Section 4 — Flow complet de l'edge function

```
1.  Auth check (JWT)
2.  Fetch en parallèle :
      - user_media (biblio complète : director, cast, genres, rating, updated_at)
      - profiles (platforms, favorite_genres, media_preference)
      - ai_recommendations_shown (90 derniers jours)
3.  Calcul du fingerprint :
      genreScores, topDirectors, topActors, eraDistribution, ratingProfile, recentMood
4.  Génération du seed aléatoire → angle de diversité
5.  Construction du prompt enrichi (voir Section 5)
6.  Appel Claude Haiku → 18 suggestions JSON
7.  TMDB search (titre + année) pour chaque suggestion en parallèle
8.  Filtre plateforme : getProviderIds() × 18 en parallèle, ne garde que les films disponibles en FR
9.  Déduplication + retrait biblio + retrait shown (shownIds)
10. Sélection des 12 premiers résultats
11. Upsert dans ai_recommendations_shown
12. Retourne { results: EnrichedFilm[] }
```

---

## Section 5 — Structure du prompt Claude

```
Tu es un expert en recommandations cinématographiques.
Réponds UNIQUEMENT avec un tableau JSON valide.
Format : [{"title":"...","year":2019,"mediaType":"movie"},...]

PROFIL DE GOÛT CALCULÉ :
- Genres dominants : Action (35%), Thriller (28%), SF (20%), Drame (17%)
- Réalisateurs préférés : Christopher Nolan (4.8★), Denis Villeneuve (4.5★)
- Acteurs récurrents : Tom Hanks, Joaquin Phoenix, Cate Blanchett
- Époque préférée : 2010s (42%), 2000s (31%), 1990s (18%), classiques (9%)
- Profil de notation : exigeant (moyenne 3.2/5) — vise des films de qualité reconnue
- Humeur récente (30 derniers jours) : Dune 2, Arrival, Interstellar → fort signal SF/espace

ANGLE DE DIVERSITÉ (seed 4821) :
→ Cette fois, privilégie les pépites méconnues (moins de 50 000 votes TMDB)

EXCLUSIONS — films déjà proposés (ne pas répéter) :
[liste des titres montrés dans les 90 derniers jours]

DÉJÀ VU — à ne pas recommander :
[titres de la bibliothèque]

RÈGLES :
1. Analyse les patterns du profil : genres, époques, ton émotionnel, ambiances récurrentes
2. Respecte l'angle de diversité pour ce seed
3. Note minimale TMDB implicite calibrée sur le profil de notation
4. Propose 18 résultats (certains seront filtrés par disponibilité plateforme)
5. Respecte la préférence film/série (movie / tv / both)

Retourne UNIQUEMENT le JSON, rien d'autre.
```

---

## Section 6 — Triggers de refresh (React Query)

- **`staleTime: 24h`** — pas de recalcul si les données ont moins de 24h
- **`useLibrary`** — invalide `['ai_for_you']` après `addEntry`, `updateEntry` (changement de rating), `deleteEntry`
- **Pull-to-refresh** — déjà en place sur l'accueil, invalide aussi `ai_for_you`
- **Bouton "Rafraîchir"** — optionnel sur la section "✦ Sélection pour toi", appelle `queryClient.invalidateQueries(['ai_for_you'])`

---

## Types à mettre à jour dans l'edge function

Le type `LibraryEntry` dans `ai-recommendations/index.ts` doit être étendu :

```typescript
interface LibraryEntry {
  tmdb_id: number
  title: string | null
  media_type: 'movie' | 'tv'
  status: 'to_watch' | 'watching' | 'done'
  rating: number | null
  genres: { id: number; name: string }[] | null
  director: string | null        // nouveau
  cast: string[] | null          // nouveau — top 3 acteurs
  updated_at: string             // nouveau — pour temporal_weight
  year: string | null            // nouveau — pour eraDistribution
}
```

Le select Supabase doit inclure ces champs : `select('tmdb_id, title, media_type, status, rating, genres, director, cast, updated_at, year')`.

---

## Fichiers à créer / modifier

| Action | Fichier |
|--------|---------|
| Créer | `supabase/migrations/009_ai_recommendations_shown.sql` |
| Créer | `supabase/migrations/010_add_director_cast_to_user_media.sql` |
| Modifier | `hooks/useLibrary.ts` — fetch et stocke director/cast sur addEntry |
| Modifier | `supabase/functions/ai-recommendations/index.ts` — fingerprint + anti-répétition + nouveau prompt |
| Modifier | `hooks/useLibrary.ts` — invalide `['ai_for_you']` dans les mutations add/update/delete |

---

## Cas limites

- **Bibliothèque vide ou < 5 films notés :** fingerprint incomplet → prompt simplifié basé uniquement sur `favorite_genres` du profil
- **Tous les films filtrés par plateforme :** retourner quand même jusqu'à 5 films sans filtre (mode dégradé)
- **`ai_recommendations_shown` pleine (> 200 films exclus) :** la fenêtre 90 jours s'auto-régule ; pas d'action requise
- **Erreur TMDB sur credits :** `director` et `cast` restent `null`, l'algorithme les ignore pour ce film
