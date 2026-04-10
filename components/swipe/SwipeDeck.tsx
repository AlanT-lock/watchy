import { useRef, useState, useCallback, useEffect } from 'react'
import {
  View, Text, Animated, PanResponder, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuthStore } from '../../store/authStore'
import { useSwipeFeed, SwipeItem } from '../../hooks/useSwipeFeed'
import { SwipeCard } from './SwipeCard'

const SWIPE_THRESHOLD = 100  // px to trigger a swipe

interface LastAction {
  tmdbId:    number
  mediaType: 'movie' | 'tv'
}

interface Props {
  onClose: () => void
}

export function SwipeDeck({ onClose }: Props) {
  const insets      = useSafeAreaInsets()
  const { user }    = useAuthStore()
  const queryClient = useQueryClient()
  const { items, isLoading } = useSwipeFeed()

  const [index, setIndex]               = useState(0)
  const [lastAction, setLastAction]     = useState<LastAction | null>(null)
  const [overlayState, setOverlayState] = useState<'none' | 'yes' | 'no'>('none')
  const [saving, setSaving]             = useState(false)
  const savingRef                        = useRef(false)

  // Animated position for the top card
  const position = useRef(new Animated.ValueXY()).current

  // Reset card position + overlay when index changes
  useEffect(() => {
    position.setValue({ x: 0, y: 0 })
    setOverlayState('none')
  }, [index])

  const current = items[index]
  const next    = items[index + 1]
  const after   = items[index + 2]

  // ── Save to Supabase and advance ─────────────────────────────────────────────
  const saveAndAdvance = useCallback(async (
    item: SwipeItem,
    action: 'right' | 'left' | 'star',
    rating?: number,
  ) => {
    if (!user || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      if (action === 'right') {
        const { error } = await supabase.from('user_media').upsert({
          user_id:     user.id,
          tmdb_id:     item.tmdbId,
          media_type:  item.mediaType,
          status:      'to_watch',
          title:       item.title,
          poster_path: item.posterPath,
          updated_at:  new Date().toISOString(),
        }, { onConflict: 'user_id,tmdb_id' })
        if (error) throw error
      } else if (action === 'left') {
        const rejectedUntil = new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString()
        const { error } = await supabase.from('user_media').upsert({
          user_id:        user.id,
          tmdb_id:        item.tmdbId,
          media_type:     item.mediaType,
          status:         'rejected',
          rejected_until: rejectedUntil,
          title:          item.title,
          poster_path:    item.posterPath,
          updated_at:     new Date().toISOString(),
        }, { onConflict: 'user_id,tmdb_id' })
        if (error) throw error
      } else {
        const { error } = await supabase.from('user_media').upsert({
          user_id:     user.id,
          tmdb_id:     item.tmdbId,
          media_type:  item.mediaType,
          status:      'done',
          rating,
          title:       item.title,
          poster_path: item.posterPath,
          updated_at:  new Date().toISOString(),
        }, { onConflict: 'user_id,tmdb_id' })
        if (error) throw error
      }
      setLastAction({ tmdbId: item.tmdbId, mediaType: item.mediaType })
      queryClient.invalidateQueries({ queryKey: ['library', user.id] })
      setIndex((i) => i + 1)
    } catch (e) {
      console.error('[SwipeDeck] save error', e)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }, [user, queryClient])

  // ── Undo last action ─────────────────────────────────────────────────────────
  const handleUndo = useCallback(async () => {
    if (!lastAction || !user) return
    try {
      const { error } = await supabase.from('user_media')
        .delete()
        .eq('user_id', user.id)
        .eq('tmdb_id', lastAction.tmdbId)
      if (error) {
        console.error('[SwipeDeck] undo error', error)
        return
      }
      queryClient.invalidateQueries({ queryKey: ['library', user.id] })
      setIndex((i) => Math.max(0, i - 1))
      setLastAction(null)
    } catch (e) {
      console.error('[SwipeDeck] undo error', e)
    }
  }, [lastAction, user, queryClient])

  // ── Refs to avoid stale closures in PanResponder ─────────────────────────────
  const currentRef    = useRef<SwipeItem | undefined>(undefined)
  const swipeRightRef = useRef<(() => void) | undefined>(undefined)
  const swipeLeftRef  = useRef<(() => void) | undefined>(undefined)

  useEffect(() => { currentRef.current = current }, [current])

  useEffect(() => {
    swipeRightRef.current = () => {
      if (currentRef.current) saveAndAdvance(currentRef.current, 'right')
    }
    swipeLeftRef.current = () => {
      if (currentRef.current) saveAndAdvance(currentRef.current, 'left')
    }
  }, [saveAndAdvance])

  // ── PanResponder ─────────────────────────────────────────────────────────────
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderMove: (_, g) => {
        position.setValue({ x: g.dx, y: g.dy * 0.15 })
        const next: 'yes' | 'no' | 'none' = g.dx > 40 ? 'yes' : g.dx < -40 ? 'no' : 'none'
        setOverlayState((prev) => (prev === next ? prev : next))
      },
      onPanResponderRelease: (_, g) => {
        if (g.dx > SWIPE_THRESHOLD) {
          Animated.spring(position, {
            toValue: { x: 600, y: 0 }, useNativeDriver: true,
          }).start(() => { swipeRightRef.current?.() })
        } else if (g.dx < -SWIPE_THRESHOLD) {
          Animated.spring(position, {
            toValue: { x: -600, y: 0 }, useNativeDriver: true,
          }).start(() => { swipeLeftRef.current?.() })
        } else {
          Animated.spring(position, {
            toValue: { x: 0, y: 0 }, useNativeDriver: true,
          }).start()
          setOverlayState('none')
        }
      },
    })
  ).current

  // ── Animated rotation ─────────────────────────────────────────────────────────
  const rotate = position.x.interpolate({
    inputRange: [-300, 0, 300],
    outputRange: ['-20deg', '0deg', '20deg'],
    extrapolate: 'clamp',
  })
  const cardStyle = {
    transform: [
      { translateX: position.x },
      { translateY: position.y },
      { rotate },
    ],
  }

  // ── Loading state ─────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.topbar}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn} hitSlop={8}>
            <Text style={styles.backBtnText}>‹</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.center}>
          <ActivityIndicator color="#6366f1" size="large" />
          <Text style={styles.loadingText}>Chargement...</Text>
        </View>
      </View>
    )
  }

  // ── Empty / done state ────────────────────────────────────────────────────────
  if (!current) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.topbar}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn} hitSlop={8}>
            <Text style={styles.backBtnText}>‹</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.center}>
          <Text style={styles.doneEmoji}>🎉</Text>
          <Text style={styles.doneTitle}>C'est tout pour l'instant !</Text>
          <Text style={styles.doneText}>Reviens demain pour plus de découvertes</Text>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.85}>
            <Text style={styles.closeBtnText}>Retour à l'accueil</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  const remaining = items.length - index

  // ── Main render ───────────────────────────────────────────────────────────────
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* Top bar */}
      <View style={styles.topbar}>
        <TouchableOpacity onPress={onClose} style={styles.backBtn} hitSlop={8}>
          <Text style={styles.backBtnText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.counter}>{remaining} à découvrir</Text>
        {lastAction ? (
          <TouchableOpacity onPress={handleUndo} style={styles.undoBtn} hitSlop={8}>
            <Text style={styles.undoBtnText}>↩ Annuler</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.undoBtnPlaceholder} />
        )}
      </View>

      {/* Card stack */}
      <View style={styles.deckArea}>
        {/* Back card 2 (deepest) */}
        {after && (
          <View style={[styles.cardWrap, styles.cardBack2]} pointerEvents="none">
            <SwipeCard item={after} overlayState="none" onStar={() => {}} />
          </View>
        )}

        {/* Back card 1 */}
        {next && (
          <View style={[styles.cardWrap, styles.cardBack1]} pointerEvents="none">
            <SwipeCard item={next} overlayState="none" onStar={() => {}} />
          </View>
        )}

        {/* Top card — gesture attached */}
        <Animated.View style={[styles.cardWrap, cardStyle]} {...panResponder.panHandlers}>
          <SwipeCard
            item={current}
            overlayState={overlayState}
            onStar={(rating) => saveAndAdvance(current, 'star', rating)}
          />
        </Animated.View>
      </View>

      {/* Action buttons */}
      <View style={[styles.actionRow, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity
          style={[styles.actionBtn, styles.actionNope]}
          onPress={() => {
            setOverlayState('no')
            Animated.spring(position, { toValue: { x: -600, y: 0 }, useNativeDriver: true })
              .start(() => { swipeLeftRef.current?.() })
          }}
          disabled={saving}
          activeOpacity={0.8}
        >
          <Text style={styles.actionBtnText}>❌</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, styles.actionWatch]}
          onPress={() => {
            setOverlayState('yes')
            Animated.spring(position, { toValue: { x: 600, y: 0 }, useNativeDriver: true })
              .start(() => { swipeRightRef.current?.() })
          }}
          disabled={saving}
          activeOpacity={0.8}
        >
          <Text style={styles.actionBtnText}>✅</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#070d1a' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },

  topbar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 10,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#1e293b',
    alignItems: 'center', justifyContent: 'center',
  },
  backBtnText: { color: '#94a3b8', fontSize: 26, fontWeight: '300', lineHeight: 30, marginTop: -2 },
  counter:     { color: '#475569', fontSize: 13, fontWeight: '600' },

  undoBtn:            { backgroundColor: 'rgba(99,102,241,0.15)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  undoBtnText:        { color: '#818cf8', fontSize: 13, fontWeight: '700' },
  undoBtnPlaceholder: { width: 70 },

  deckArea: {
    flex: 1,
    marginHorizontal: 16,
    marginBottom: 8,
    position: 'relative',
  },
  cardWrap: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    borderRadius: 24,
  },
  cardBack1: { transform: [{ scale: 0.95 }, { translateY: 10 }] },
  cardBack2: { transform: [{ scale: 0.90 }, { translateY: 20 }] },

  actionRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 32,
    paddingHorizontal: 32, paddingTop: 8,
  },
  actionBtn:   { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  actionNope:  { backgroundColor: 'rgba(239,68,68,0.15)', borderWidth: 2, borderColor: 'rgba(239,68,68,0.4)' },
  actionWatch: { backgroundColor: 'rgba(16,185,129,0.15)', borderWidth: 2, borderColor: 'rgba(16,185,129,0.4)' },
  actionBtnText: { fontSize: 26 },

  loadingText:  { color: '#475569', marginTop: 16, fontSize: 15 },
  doneEmoji:    { fontSize: 56, marginBottom: 16 },
  doneTitle:    { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 8 },
  doneText:     { color: '#64748b', fontSize: 15, textAlign: 'center', marginBottom: 32 },
  closeBtn:     { backgroundColor: '#6366f1', borderRadius: 16, paddingHorizontal: 28, paddingVertical: 14 },
  closeBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
})
