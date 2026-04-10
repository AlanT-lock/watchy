# Swipe Mode (Tinder Films) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter un mode "Tinder de films" sur la page d'accueil, accessible via un bouton, permettant de swiper des films/séries pour les ajouter à la watchlist, les rejeter, ou les noter comme déjà vus.

**Architecture:** Le mode swipe remplace temporairement le contenu de la home (navbar cachée). Il est implémenté avec `react-native-gesture-handler` (PanGestureHandler) et `react-native-reanimated` — déjà installés via Expo. Un hook `useSwipeFeed` agrège TMDB Discover + recs IA en cache + TMDB Trending, filtre les films déjà en bibliothèque et les rejets non expirés.

**Tech Stack:** Expo (React Native), react-native-gesture-handler, react-native-reanimated, Supabase, TMDB API, React Query

---

## Comportement des actions

| Action | Résultat | Stockage |
|--------|----------|----------|
| Swipe droite / bouton ✅ | À voir | `user_media` status `'watchlist'` |
| Swipe gauche / bouton ❌ | Pas intéressé 90j | `user_media` status `'rejected'`, `rejected_until = now + 90j` |
| Étoiles 1–5 | Déjà vu + noté | `user_media` status `'done'`, `rating = n` |
| Bouton ↩ (undo) | Annule la dernière action | Supprime le row `user_media` inséré |

## Alimentation du feed

- **~60% TMDB Discover** : `/discover/movie` + `/discover/tv` avec genres favoris de l'utilisateur + `/movie/{id}/recommendations` pour les 3-4 films les mieux notés de la bibliothèque
- **~30% Recs IA** : cache SecureStore `ai_reco_v1_{userId}` (pas de nouvel appel edge function)
- **~10% TMDB Trending** : `/trending/all/week` pour la fraîcheur
- **Filtrage** : exclut tout `user_media` existant (tous statuts) + exclut `rejected` dont `rejected_until > now`
- **Volume** : ~50-70 cartes par session. Rechargement quand < 10 cartes restantes.

## Signaux IA

- `status: 'rejected'` → signal négatif dans le prompt Claude (genres/films refusés explicitement)
- Rejets répétés sur un genre → réduction du poids de ce genre dans le fingerprint
- `rejected_until` expirés → ignorés (goûts évolutifs)
- Aucun calcul supplémentaire côté client — l'edge function lit déjà `user_media`

---

## Fichiers créés / modifiés

| Fichier | Action | Responsabilité |
|---------|--------|----------------|
| `supabase/migrations/011_swipe_rejected.sql` | Créer | Colonne `rejected_until` + statut `'rejected'` |
| `hooks/useSwipeFeed.ts` | Créer | Feed agrégé TMDB + IA, filtrage, pagination |
| `components/swipe/SwipeCard.tsx` | Créer | Carte poster + titre + genres + étoiles + overlays |
| `components/swipe/SwipeDeck.tsx` | Créer | Stack de cartes, PanGestureHandler, undo |
| `app/(tabs)/index.tsx` | Modifier | État `swipeMode`, bouton entrée, cache navbar |

---

## Contraintes

- Zéro nouvelle dépendance npm
- Le mode swipe ne modifie pas la navbar globale (`_layout.tsx`) — c'est géré localement dans `index.tsx`
- Le bouton "Mode Swipe" est dans le header de la home, aligné à droite du titre
- 1 seul undo (annule uniquement la dernière carte)
- Les films rejetés restent dans `user_media` avec `status: 'rejected'` — ils n'apparaissent plus dans les recommandations IA tant que `rejected_until` n'est pas expiré
