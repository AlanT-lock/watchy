import { useState, useRef, useEffect } from 'react'
import { useFollow } from '../../hooks/useFollow'
import {
  View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet,
  ActivityIndicator, Alert, Switch, Share, Linking, Modal, Animated,
  Pressable, KeyboardAvoidingView, Platform, Keyboard, Image,
} from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAuthStore } from '../../store/authStore'
import { useProfile } from '../../hooks/useProfile'
import { supabase } from '../../lib/supabase'
import { StreamingProvider } from '../../types'
import { PlatformPickerModal } from '../../components/PlatformPickerModal'

// ─── Genre catalogue ───────────────────────────────────────────────────────────
const ALL_GENRES = [
  { id: 28,    name: 'Action'       },
  { id: 35,    name: 'Comédie'      },
  { id: 18,    name: 'Drame'        },
  { id: 27,    name: 'Horreur'      },
  { id: 878,   name: 'Sci-Fi'       },
  { id: 10749, name: 'Romance'      },
  { id: 12,    name: 'Aventure'     },
  { id: 53,    name: 'Thriller'     },
  { id: 16,    name: 'Animation'    },
  { id: 99,    name: 'Documentaire' },
  { id: 14,    name: 'Fantastique'  },
  { id: 80,    name: 'Crime'        },
  { id: 10751, name: 'Famille'      },
  { id: 9648,  name: 'Mystère'      },
  { id: 10402, name: 'Musique'      },
  { id: 10752, name: 'Guerre'       },
]

// ─── Centered modal (for compact pickers) ──────────────────────────────────────
function CenteredModal({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const scaleAnim = useRef(new Animated.Value(0.88)).current
  const opacityAnim = useRef(new Animated.Value(0)).current
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    if (visible) {
      setMounted(true)
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 1, tension: 65, friction: 11, useNativeDriver: true }),
        Animated.timing(opacityAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start()
    } else {
      Animated.parallel([
        Animated.timing(scaleAnim, { toValue: 0.88, duration: 180, useNativeDriver: true }),
        Animated.timing(opacityAnim, { toValue: 0, duration: 180, useNativeDriver: true }),
      ]).start(() => setMounted(false))
    }
  }, [visible])

  if (!mounted) return null
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.7)', opacity: opacityAnim }]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <View style={s.modalCentered} pointerEvents="box-none">
          <Animated.View style={[s.modalCard, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
            {children}
          </Animated.View>
        </View>
      </View>
    </Modal>
  )
}

// ─── Bottom sheet (for edit + platforms) ──────────────────────────────────────
function BottomSheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const slideAnim = useRef(new Animated.Value(500)).current
  const backdropAnim = useRef(new Animated.Value(0)).current
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    if (visible) {
      setMounted(true)
      Animated.parallel([
        Animated.spring(slideAnim, { toValue: 0, tension: 65, friction: 11, useNativeDriver: true }),
        Animated.timing(backdropAnim, { toValue: 1, duration: 250, useNativeDriver: true }),
      ]).start()
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, { toValue: 500, duration: 200, useNativeDriver: true }),
        Animated.timing(backdropAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start(() => setMounted(false))
    }
  }, [visible])

  if (!mounted) return null
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <Animated.View style={[s.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={{ flex: 1 }} onPress={() => { Keyboard.dismiss(); onClose() }} />
        </Animated.View>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Animated.View style={[s.sheet, { transform: [{ translateY: slideAnim }] }]}>
            <View style={s.handle} />
            {children}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  )
}

// ─── Row helpers ───────────────────────────────────────────────────────────────
function SettingRow({ icon, label, sublabel, onPress, danger, right }: {
  icon: string; label: string; sublabel?: string; onPress?: () => void; danger?: boolean; right?: React.ReactNode
}) {
  return (
    <TouchableOpacity style={s.row} onPress={onPress} activeOpacity={onPress ? 0.7 : 1} disabled={!onPress && !right}>
      <Text style={s.rowIcon}>{icon}</Text>
      <View style={s.rowContent}>
        <Text style={[s.rowLabel, danger && s.rowDanger]}>{label}</Text>
        {sublabel ? <Text style={s.rowSublabel}>{sublabel}</Text> : null}
      </View>
      {right ?? (onPress ? <Text style={s.rowArrow}>›</Text> : null)}
    </TouchableOpacity>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      <View style={s.sectionCard}>{children}</View>
    </View>
  )
}

// ─── Avatar ────────────────────────────────────────────────────────────────────
const AVATAR_COLORS = ['#6366f1', '#3b82f6', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6']
function Avatar({ username, avatarUrl, onPress }: { username: string; avatarUrl?: string | null; onPress?: () => void }) {
  const safe = username || 'U'
  const color = AVATAR_COLORS[safe.charCodeAt(0) % AVATAR_COLORS.length]
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={s.avatarWrapper}>
      {avatarUrl ? (
        <Image source={{ uri: avatarUrl }} style={s.avatar} />
      ) : (
        <View style={[s.avatar, { backgroundColor: color }]}>
          <Text style={s.avatarText}>{safe[0]?.toUpperCase()}</Text>
        </View>
      )}
      <View style={s.cameraOverlay}>
        <Text style={{ fontSize: 13 }}>📷</Text>
      </View>
    </TouchableOpacity>
  )
}

// ─── Main screen ───────────────────────────────────────────────────────────────
export default function ProfileScreen() {
  const insets = useSafeAreaInsets()
  const { user } = useAuthStore()
  const { profile, publicMedia, isLoading, updateProfile } = useProfile(user?.id ?? '')
  const { followers, following } = useFollow(user?.id ?? '')

  const [editOpen, setEditOpen] = useState(false)
  const [editUsername, setEditUsername] = useState('')
  const [editBio, setEditBio] = useState('')
  const [saving, setSaving] = useState(false)
  const [notifEpisodes, setNotifEpisodes] = useState(true)
  const [notifReco, setNotifReco] = useState(true)
  const [platformsOpen, setPlatformsOpen] = useState(false)
  const [mediaTypeOpen, setMediaTypeOpen] = useState(false)
  const [genresOpen, setGenresOpen] = useState(false)
  const [editGenres, setEditGenres] = useState<{ id: number; name: string }[]>([])
  const [savingGenres, setSavingGenres] = useState(false)
  const [savingMediaType, setSavingMediaType] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  const openGenres = () => {
    setEditGenres((profile?.favorite_genres as { id: number; name: string }[]) ?? [])
    setGenresOpen(true)
  }

  const toggleGenre = (g: { id: number; name: string }) => {
    setEditGenres((prev) =>
      prev.find((x) => x.id === g.id)
        ? prev.filter((x) => x.id !== g.id)
        : [...prev, g],
    )
  }

  const saveGenres = async () => {
    setSavingGenres(true)
    try {
      await updateProfile({ favorite_genres: editGenres })
      setGenresOpen(false)
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally {
      setSavingGenres(false)
    }
  }

  const saveMediaType = async (pref: 'movie' | 'tv' | 'both') => {
    setSavingMediaType(true)
    try {
      await updateProfile({ media_preference: pref })
      setMediaTypeOpen(false)
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally {
      setSavingMediaType(false)
    }
  }

  const handlePickPhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (status !== 'granted') {
      Alert.alert('Permission refusée', "L'accès à la galerie est nécessaire pour changer ta photo.")
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    })
    if (result.canceled) return
    const uri = result.assets[0].uri
    setUploadingPhoto(true)
    try {
      const ext = uri.split('.').pop()?.toLowerCase() ?? 'jpg'
      const fileName = `${user!.id}.${ext}`
      const response = await fetch(uri)
      const blob = await response.blob()
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, blob, { upsert: true, contentType: `image/${ext}` })
      if (uploadError) throw uploadError
      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(fileName)
      await updateProfile({ avatar_url: publicUrl })
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally {
      setUploadingPhoto(false)
    }
  }

  const openEdit = () => {
    setEditUsername(profile?.username ?? '')
    setEditBio(profile?.bio ?? '')
    setEditOpen(true)
  }

  const handleSaveProfile = async () => {
    if (!editUsername.trim()) return
    setSaving(true)
    try {
      await updateProfile({ username: editUsername.trim(), bio: editBio.trim() || undefined })
      setEditOpen(false)
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally {
      setSaving(false)
    }
  }

  const handleShareApp = () => {
    Share.share({
      message: "Je suis sur Watchy, l'app pour tracker films et séries avec tes amis 🎬 Rejoins-moi !",
    })
  }

  const handleSignOut = () => {
    Alert.alert('Se déconnecter', 'Tu es sûr de vouloir te déconnecter ?', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Se déconnecter', style: 'destructive', onPress: () => supabase.auth.signOut() },
    ])
  }

  const handleDeleteAccount = () => {
    Alert.alert(
      'Supprimer mon compte',
      'Toutes tes données seront effacées définitivement : ta bibliothèque, tes critiques, tes groupes et ton historique.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Continuer',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              '⚠️ Dernière confirmation',
              'Cette action est irréversible. Ton compte sera supprimé immédiatement.',
              [
                { text: 'Annuler', style: 'cancel' },
                {
                  text: 'Supprimer définitivement',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      const { data: { session } } = await supabase.auth.getSession()
                      const res = await fetch(
                        `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/delete-account`,
                        {
                          method: 'POST',
                          headers: {
                            Authorization: `Bearer ${session?.access_token}`,
                            'Content-Type': 'application/json',
                          },
                        },
                      )
                      if (!res.ok) {
                        const body = await res.json().catch(() => ({}))
                        throw new Error(body.error ?? 'Erreur lors de la suppression')
                      }
                      await supabase.auth.signOut()
                    } catch (e: any) {
                      Alert.alert('Erreur', e.message)
                    }
                  },
                },
              ],
            )
          },
        },
      ],
    )
  }

  const handleResetPassword = () => {
    Alert.alert(
      'Réinitialiser le mot de passe',
      `Un email sera envoyé à ${user?.email}`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Envoyer',
          onPress: async () => {
            await supabase.auth.resetPasswordForEmail(user?.email ?? '')
            Alert.alert('Email envoyé', 'Vérifie ta boîte mail.')
          },
        },
      ]
    )
  }

  if (!user) return <ActivityIndicator style={{ flex: 1 }} color="#6366f1" />
  if (isLoading && !profile) return <ActivityIndicator style={{ flex: 1 }} color="#6366f1" />

  const stats = {
    films: publicMedia.filter((m) => m.media_type === 'movie' && m.status === 'done').length,
    series: publicMedia.filter((m) => m.media_type === 'tv' && m.status === 'done').length,
    rated: publicMedia.filter((m) => m.rating != null).length,
    reviews: publicMedia.filter((m) => m.review).length,
  }

  const mediaLabel = profile?.media_preference === 'movie'
    ? '🎥 Cinéphile' : profile?.media_preference === 'tv'
    ? '📺 Sériephile' : profile?.media_preference === 'both'
    ? '🎭 Binge-Master' : 'Non défini'

  const genreLabel = profile?.favorite_genres && (profile.favorite_genres as any[]).length > 0
    ? (profile.favorite_genres as any[]).slice(0, 3).map((g: any) => g.name).join(', ')
    : 'Non défini'

  return (
    <>
      <ScrollView style={s.container} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>

        {/* Header */}
        <View style={[s.header, { paddingTop: insets.top + 12 }]}>
          {uploadingPhoto
            ? <ActivityIndicator color="#6366f1" style={s.avatarWrapper} />
            : <Avatar username={profile?.username ?? 'U'} avatarUrl={profile?.avatar_url} onPress={handlePickPhoto} />
          }
          <Text style={s.username}>@{profile?.username}</Text>
          {profile?.bio
            ? <Text style={s.bio}>{profile.bio}</Text>
            : <Text style={[s.bio, { color: '#475569', fontStyle: 'italic' }]}>Ajoute une bio ✍️</Text>
          }
          <TouchableOpacity style={s.editBtn} onPress={openEdit} activeOpacity={0.8}>
            <Text style={s.editBtnText}>✏️  Modifier le profil</Text>
          </TouchableOpacity>
        </View>

        {/* Stats */}
        <View style={s.statsRow}>
          {[
            { num: followers, label: 'Abonnés' },
            { num: following, label: 'Abonnements' },
            { num: stats.films, label: 'Films' },
            { num: stats.series, label: 'Séries' },
          ].map((stat) => (
            <View key={stat.label} style={s.statItem}>
              <Text style={s.statNum}>{stat.num}</Text>
              <Text style={s.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>

        {/* Mon profil */}
        <Section title="Mon profil">
          <SettingRow icon="🎭" label="Profil spectateur" sublabel={mediaLabel} onPress={() => setMediaTypeOpen(true)} />
          <SettingRow icon="🎬" label="Genres favoris" sublabel={genreLabel} onPress={openGenres} />
          <SettingRow
            icon="📺"
            label="Mes plateformes"
            sublabel={
              profile?.streaming_platforms && (profile.streaming_platforms as StreamingProvider[]).length > 0
                ? (profile.streaming_platforms as StreamingProvider[]).map((p) => p.provider_name).slice(0, 3).join(', ')
                : 'Aucune plateforme sélectionnée'
            }
            onPress={() => setPlatformsOpen(true)}
          />
        </Section>

        {/* Notifications */}
        <Section title="Notifications">
          <SettingRow
            icon="📺"
            label="Nouveaux épisodes"
            sublabel="Alertes quand une série sort un nouvel épisode"
            right={
              <Switch value={notifEpisodes} onValueChange={setNotifEpisodes}
                trackColor={{ false: '#334155', true: '#6366f1' }} thumbColor="#fff" />
            }
          />
          <SettingRow
            icon="💡"
            label="Recommandations"
            sublabel="Les pépites de la communauté"
            right={
              <Switch value={notifReco} onValueChange={setNotifReco}
                trackColor={{ false: '#334155', true: '#6366f1' }} thumbColor="#fff" />
            }
          />
        </Section>

        {/* Confidentialité */}
        <Section title="Confidentialité">
          <SettingRow
            icon="👁️"
            label="Profil public"
            sublabel="Visible par les membres de tes groupes"
            onPress={() => Alert.alert('Bientôt disponible', 'Cette option arrive dans la prochaine version.')}
          />
          <SettingRow
            icon="🔒"
            label="Changer le mot de passe"
            sublabel={user.email ?? ''}
            onPress={handleResetPassword}
          />
        </Section>

        {/* L'app */}
        <Section title="L'app">
          <SettingRow icon="📤" label="Partager Watchy" sublabel="Invite tes amis à nous rejoindre" onPress={handleShareApp} />
          <SettingRow
            icon="⭐"
            label="Noter l'app"
            sublabel="Tu aimes Watchy ? Dis-le sur l'App Store !"
            onPress={() => Linking.openURL('https://apps.apple.com')}
          />
          <SettingRow icon="ℹ️" label="Version" sublabel="1.0.0 (1)" />
        </Section>

        {/* Compte */}
        <Section title="Compte">
          <SettingRow icon="🚪" label="Se déconnecter" danger onPress={handleSignOut} />
          <SettingRow icon="🗑️" label="Supprimer mon compte" danger onPress={handleDeleteAccount} />
        </Section>

      </ScrollView>

      {/* ── Profil spectateur — centered modal ── */}
      <CenteredModal visible={mediaTypeOpen} onClose={() => setMediaTypeOpen(false)}>
        <Text style={s.modalTitle}>Profil spectateur</Text>
        <Text style={s.modalSub}>Comment tu te définis ?</Text>
        {([
          { key: 'movie', label: 'Cinéphile',    emoji: '🎥', desc: 'Tu préfères les films au grand écran' },
          { key: 'tv',    label: 'Sériephile',   emoji: '📺', desc: 'Tu vis pour les saisons et les cliffhangers' },
          { key: 'both',  label: 'Binge-Master', emoji: '🎭', desc: 'Films, séries — tu regardes tout !' },
        ] as { key: 'movie' | 'tv' | 'both'; label: string; emoji: string; desc: string }[]).map((opt) => {
          const selected = profile?.media_preference === opt.key
          return (
            <TouchableOpacity
              key={opt.key}
              style={[s.mediaTypeCard, selected && s.mediaTypeCardSelected]}
              onPress={() => saveMediaType(opt.key)}
              activeOpacity={0.8}
              disabled={savingMediaType}
            >
              <Text style={s.mediaTypeEmoji}>{opt.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[s.mediaTypeLabel, selected && { color: '#fff' }]}>{opt.label}</Text>
                <Text style={s.mediaTypeDesc}>{opt.desc}</Text>
              </View>
              {selected && (savingMediaType
                ? <ActivityIndicator color="#6366f1" size="small" />
                : <Text style={{ color: '#6366f1', fontSize: 20 }}>✓</Text>
              )}
            </TouchableOpacity>
          )
        })}
      </CenteredModal>

      {/* ── Genres favoris — centered modal ── */}
      <CenteredModal visible={genresOpen} onClose={() => setGenresOpen(false)}>
        <View style={s.modalHeader}>
          <Text style={s.modalTitle}>Genres favoris</Text>
          <Text style={s.modalCount}>{editGenres.length} sélectionné{editGenres.length > 1 ? 's' : ''}</Text>
        </View>
        <View style={s.genreWrap}>
          {ALL_GENRES.map((g) => {
            const selected = !!editGenres.find((x) => x.id === g.id)
            return (
              <TouchableOpacity
                key={g.id}
                style={[s.genreChip, selected && s.genreChipSelected]}
                onPress={() => toggleGenre(g)}
                activeOpacity={0.8}
              >
                <Text style={[s.genreChipText, selected && s.genreChipTextSelected]}>{g.name}</Text>
              </TouchableOpacity>
            )
          })}
        </View>
        <TouchableOpacity
          style={[s.sheetBtn, savingGenres && s.sheetBtnDisabled]}
          onPress={saveGenres}
          disabled={savingGenres}
          activeOpacity={0.85}
        >
          {savingGenres ? <ActivityIndicator color="#fff" /> : <Text style={s.sheetBtnText}>Enregistrer</Text>}
        </TouchableOpacity>
      </CenteredModal>

      <PlatformPickerModal visible={platformsOpen} onClose={() => setPlatformsOpen(false)} />

      {/* ── Modifier le profil — bottom sheet ── */}
      <BottomSheet visible={editOpen} onClose={() => setEditOpen(false)}>
        <View style={[s.sheetContent, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={s.sheetTitle}>Modifier le profil</Text>

          <Text style={s.sheetLabel}>Pseudo</Text>
          <TextInput
            style={s.input}
            value={editUsername}
            onChangeText={setEditUsername}
            placeholder="Ton pseudo"
            placeholderTextColor="#475569"
            autoCapitalize="none"
            maxLength={30}
          />

          <Text style={s.sheetLabel}>Bio</Text>
          <TextInput
            style={[s.input, s.inputBio]}
            value={editBio}
            onChangeText={setEditBio}
            placeholder="Dis quelque chose sur toi 🎬"
            placeholderTextColor="#475569"
            multiline
            maxLength={120}
          />
          <Text style={s.charCount}>{editBio.length}/120</Text>

          <TouchableOpacity
            style={[s.sheetBtn, (!editUsername.trim() || saving) && s.sheetBtnDisabled]}
            onPress={handleSaveProfile}
            disabled={!editUsername.trim() || saving}
            activeOpacity={0.85}
          >
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={s.sheetBtnText}>Enregistrer</Text>}
          </TouchableOpacity>
        </View>
      </BottomSheet>
    </>
  )
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },

  header: { alignItems: 'center', paddingHorizontal: 24, paddingBottom: 0 },
  avatarWrapper: { marginBottom: 14, position: 'relative' },
  avatar: { width: 88, height: 88, borderRadius: 44, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#fff', fontSize: 36, fontWeight: '800' },
  cameraOverlay: {
    position: 'absolute', bottom: 0, right: 0,
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: '#1e293b', borderWidth: 2, borderColor: '#0f172a',
    justifyContent: 'center', alignItems: 'center',
  },
  username: { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 6 },
  bio: { color: '#94a3b8', fontSize: 15, textAlign: 'center', lineHeight: 22, marginBottom: 14 },
  editBtn: { backgroundColor: '#1e293b', borderRadius: 20, paddingHorizontal: 20, paddingVertical: 8, borderWidth: 1, borderColor: '#334155' },
  editBtnText: { color: '#94a3b8', fontSize: 14, fontWeight: '600' },

  statsRow: { flexDirection: 'row', marginHorizontal: 16, marginTop: 16, marginBottom: 8, backgroundColor: '#1e293b', borderRadius: 20, padding: 16 },
  statItem: { flex: 1, alignItems: 'center' },
  statNum: { color: '#fff', fontSize: 22, fontWeight: '800' },
  statLabel: { color: '#64748b', fontSize: 11, marginTop: 2, textAlign: 'center' },

  section: { marginTop: 24, marginHorizontal: 16 },
  sectionTitle: { color: '#64748b', fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8, marginLeft: 4 },
  sectionCard: { backgroundColor: '#1e293b', borderRadius: 16, overflow: 'hidden' },

  row: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#0f172a' },
  rowIcon: { fontSize: 20, width: 36 },
  rowContent: { flex: 1 },
  rowLabel: { color: '#e2e8f0', fontSize: 15, fontWeight: '500' },
  rowDanger: { color: '#ef4444' },
  rowSublabel: { color: '#64748b', fontSize: 12, marginTop: 2 },
  rowArrow: { color: '#475569', fontSize: 22 },

  // Centered modal
  modalCentered: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center', paddingHorizontal: 24,
  },
  modalCard: {
    backgroundColor: '#1e293b', borderRadius: 28,
    padding: 24, width: '100%',
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 20, elevation: 12,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  modalTitle: { color: '#fff', fontSize: 20, fontWeight: '800', marginBottom: 4 },
  modalSub: { color: '#64748b', fontSize: 14, marginBottom: 16 },
  modalCount: { color: '#6366f1', fontSize: 13, fontWeight: '700' },

  // Bottom sheet
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.65)' },
  sheet: { backgroundColor: '#1e293b', borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '90%' },
  handle: { width: 40, height: 4, backgroundColor: '#334155', borderRadius: 2, alignSelf: 'center', marginTop: 12, marginBottom: 4 },
  sheetContent: { padding: 24, gap: 4 },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 },
  sheetTitle: { fontSize: 22, fontWeight: '800', color: '#fff' },
  sheetSubLabel: { color: '#64748b', fontSize: 13, marginTop: 3 },
  sheetLabel: { color: '#64748b', fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', marginTop: 10 },
  input: { backgroundColor: '#0f172a', color: '#fff', borderRadius: 12, padding: 14, fontSize: 16, borderWidth: 1, borderColor: '#334155', marginTop: 6 },
  inputBio: { height: 90, textAlignVertical: 'top' },
  charCount: { color: '#475569', fontSize: 12, textAlign: 'right', marginTop: 4 },
  sheetBtn: { backgroundColor: '#6366f1', borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 16 },
  sheetBtnDisabled: { opacity: 0.4 },
  sheetBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  closeBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: '#334155', justifyContent: 'center', alignItems: 'center',
  },
  closeBtnText: { color: '#94a3b8', fontSize: 14, fontWeight: '700' },

  // Media type cards
  mediaTypeCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: '#0f172a', borderRadius: 14, padding: 16,
    borderWidth: 2, borderColor: 'transparent', marginBottom: 10,
  },
  mediaTypeCardSelected: { borderColor: '#6366f1', backgroundColor: '#1e1b4b' },
  mediaTypeEmoji: { fontSize: 28 },
  mediaTypeLabel: { color: '#94a3b8', fontSize: 16, fontWeight: '700' },
  mediaTypeDesc: { color: '#475569', fontSize: 13, marginTop: 2 },

  // Genre chips
  genreWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16, marginTop: 12 },
  genreChip: {
    paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 20, backgroundColor: '#0f172a',
    borderWidth: 1, borderColor: '#334155',
  },
  genreChipSelected: { backgroundColor: '#1e1b4b', borderColor: '#6366f1' },
  genreChipText: { color: '#94a3b8', fontSize: 14, fontWeight: '600' },
  genreChipTextSelected: { color: '#818cf8' },
})
