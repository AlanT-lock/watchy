import { useState, useEffect, useRef } from 'react'
import {
  Modal, View, Text, TouchableOpacity, Image, FlatList,
  Animated, Pressable, ActivityIndicator, StyleSheet, Alert,
} from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../store/authStore'
import { useProfile } from '../hooks/useProfile'
import { tmdb } from '../lib/tmdb'
import { StreamingProvider } from '../types'

const FRENCH_PROVIDER_IDS = [8, 119, 337, 350, 531, 56, 283, 1899, 190, 11]

interface Props {
  visible: boolean
  onClose: () => void
}

export function PlatformPickerModal({ visible, onClose }: Props) {
  const { user } = useAuthStore()
  const { profile, updateProfile } = useProfile(user?.id ?? '')
  const queryClient = useQueryClient()

  const scaleAnim = useRef(new Animated.Value(0.88)).current
  const opacityAnim = useRef(new Animated.Value(0)).current
  const [mounted, setMounted] = useState(false)

  const [allProviders, setAllProviders] = useState<StreamingProvider[]>([])
  const [selected, setSelected] = useState<StreamingProvider[]>([])
  const [saving, setSaving] = useState(false)

  // Animation
  useEffect(() => {
    if (visible) {
      setMounted(true)
      setSelected((profile?.streaming_platforms as StreamingProvider[]) ?? [])
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 1, tension: 65, friction: 11, useNativeDriver: true }),
        Animated.timing(opacityAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start()
      if (allProviders.length === 0) loadProviders()
    } else {
      Animated.parallel([
        Animated.timing(scaleAnim, { toValue: 0.88, duration: 180, useNativeDriver: true }),
        Animated.timing(opacityAnim, { toValue: 0, duration: 180, useNativeDriver: true }),
      ]).start(() => setMounted(false))
    }
  }, [visible])

  // Sync selection when profile loads (first open)
  useEffect(() => {
    if (profile?.streaming_platforms && !visible) {
      setSelected(profile.streaming_platforms as StreamingProvider[])
    }
  }, [profile?.streaming_platforms])

  const loadProviders = async () => {
    try {
      const [movies, tv] = await Promise.all([
        tmdb.getAvailableProviders('movie'),
        tmdb.getAvailableProviders('tv'),
      ])
      const map = new Map<number, StreamingProvider>()
      ;[...movies.results, ...tv.results].forEach((p) => {
        if (!map.has(p.provider_id)) {
          map.set(p.provider_id, {
            provider_id: p.provider_id,
            provider_name: p.provider_name,
            logo_path: p.logo_path,
          })
        }
      })
      setAllProviders(
        FRENCH_PROVIDER_IDS.map((id) => map.get(id)).filter(Boolean) as StreamingProvider[]
      )
    } catch {}
  }

  const toggle = (p: StreamingProvider) => {
    setSelected((prev) =>
      prev.find((x) => x.provider_id === p.provider_id)
        ? prev.filter((x) => x.provider_id !== p.provider_id)
        : [...prev, p]
    )
  }

  const save = async () => {
    setSaving(true)
    try {
      await updateProfile({ streaming_platforms: selected })
      // Les queryKeys de useRecommendations incluent providerIds — React Query
      // va automatiquement refetch avec les nouveaux providerIds. On force aussi
      // une invalidation explicite pour ignorer staleTime.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['reco_for_you'] }),
        queryClient.invalidateQueries({ queryKey: ['reco_trending'] }),
        queryClient.invalidateQueries({ queryKey: ['reco_similar'] }),
      ])
      onClose()
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally {
      setSaving(false)
    }
  }

  if (!mounted) return null

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.7)', opacity: opacityAnim }]}
        >
          <Pressable style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <View style={s.centered} pointerEvents="box-none">
          <Animated.View style={[s.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
            {/* Header */}
            <View style={s.header}>
              <View>
                <Text style={s.title}>Mes plateformes</Text>
                <Text style={s.sub}>
                  {selected.length} sélectionnée{selected.length > 1 ? 's' : ''}
                </Text>
              </View>
              <TouchableOpacity onPress={onClose} style={s.closeBtn}>
                <Text style={s.closeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Grid */}
            {allProviders.length === 0 ? (
              <ActivityIndicator color="#6366f1" style={{ marginVertical: 24 }} />
            ) : (
              <FlatList
                data={allProviders}
                keyExtractor={(p) => String(p.provider_id)}
                numColumns={5}
                scrollEnabled={false}
                columnWrapperStyle={s.gridRow}
                renderItem={({ item }) => {
                  const isSelected = !!selected.find((x) => x.provider_id === item.provider_id)
                  return (
                    <TouchableOpacity
                      style={[s.providerCard, isSelected && s.providerCardSelected]}
                      onPress={() => toggle(item)}
                      activeOpacity={0.8}
                    >
                      <Image
                        source={{ uri: tmdb.getProviderLogoUrl(item.logo_path) }}
                        style={s.providerLogo}
                      />
                      {isSelected && (
                        <View style={s.checkBadge}>
                          <Text style={s.checkText}>✓</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  )
                }}
              />
            )}

            {/* Save */}
            <TouchableOpacity
              style={[s.saveBtn, saving && { opacity: 0.6 }]}
              onPress={save}
              disabled={saving}
              activeOpacity={0.85}
            >
              {saving
                ? <ActivityIndicator color="#fff" />
                : <Text style={s.saveBtnText}>Enregistrer</Text>
              }
            </TouchableOpacity>
          </Animated.View>
        </View>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  centered: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center', paddingHorizontal: 24,
  },
  card: {
    backgroundColor: '#1e293b', borderRadius: 28,
    padding: 22, width: '100%',
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4, shadowRadius: 20, elevation: 12,
  },
  header: {
    flexDirection: 'row', alignItems: 'flex-start',
    justifyContent: 'space-between', marginBottom: 18,
  },
  title: { color: '#fff', fontSize: 20, fontWeight: '800' },
  sub: { color: '#6366f1', fontSize: 13, fontWeight: '600', marginTop: 3 },
  closeBtn: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: '#334155', justifyContent: 'center', alignItems: 'center',
  },
  closeBtnText: { color: '#94a3b8', fontSize: 13, fontWeight: '700' },

  gridRow: { gap: 8, marginBottom: 8 },
  providerCard: {
    flex: 1, aspectRatio: 1, borderRadius: 12,
    backgroundColor: '#0f172a', overflow: 'hidden',
    borderWidth: 2, borderColor: 'transparent',
    justifyContent: 'center', alignItems: 'center',
  },
  providerCardSelected: { borderColor: '#6366f1', backgroundColor: '#1e1b4b' },
  providerLogo: { width: '80%', height: '80%', borderRadius: 8 },
  checkBadge: {
    position: 'absolute', top: 3, right: 3,
    width: 14, height: 14, borderRadius: 7,
    backgroundColor: '#6366f1', justifyContent: 'center', alignItems: 'center',
  },
  checkText: { color: '#fff', fontSize: 8, fontWeight: '900' },

  saveBtn: {
    backgroundColor: '#6366f1', borderRadius: 14,
    paddingVertical: 15, alignItems: 'center', marginTop: 16,
  },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
})
