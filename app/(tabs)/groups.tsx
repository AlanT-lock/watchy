import { useState, useRef, useEffect } from 'react'
import {
  View, Text, FlatList, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, Alert, KeyboardAvoidingView, Platform, Animated,
  Pressable, ActivityIndicator, Keyboard, Share, Image, Modal,
} from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useGroups } from '../../hooks/useGroups'
import { useDiscover, DiscoverProfile } from '../../hooks/useDiscover'
import { useSocialFeed, ActivityItem } from '../../hooks/useSocialFeed'
import { useFollow } from '../../hooks/useFollow'
import { useProfile } from '../../hooks/useProfile'
import { useAuthStore } from '../../store/authStore'
import { GroupCard } from '../../components/groups/GroupCard'
import { tmdb } from '../../lib/tmdb'
import { Group } from '../../types'

type SocialTab  = 'personnes' | 'groupes'
type ModalType  = 'create' | 'join' | null

const AVATAR_COLORS = ['#6366f1', '#3b82f6', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6']

// ─── Centered modal ──────────────────────────────────────────────────────────
function CenteredModal({ visible, onClose, children }: {
  visible: boolean; onClose: () => void; children: React.ReactNode
}) {
  const scaleAnim   = useRef(new Animated.Value(0.85)).current
  const opacityAnim = useRef(new Animated.Value(0)).current
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    if (visible) {
      setMounted(true)
      Animated.parallel([
        Animated.spring(scaleAnim,   { toValue: 1,    tension: 80, friction: 10, useNativeDriver: true }),
        Animated.timing(opacityAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start()
    } else {
      Animated.parallel([
        Animated.spring(scaleAnim,   { toValue: 0.85, tension: 80, friction: 10, useNativeDriver: true }),
        Animated.timing(opacityAnim, { toValue: 0, duration: 160, useNativeDriver: true }),
      ]).start(() => setMounted(false))
    }
  }, [visible])

  if (!mounted) return null

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Animated.View style={[styles.modalBackdrop, { opacity: opacityAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => { Keyboard.dismiss(); onClose() }} />
        </Animated.View>
        <View style={styles.modalCentered}>
          <Animated.View style={[styles.modalCard, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
            {children}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

// ─── Follow button ────────────────────────────────────────────────────────────
function FollowButton({ targetId }: { targetId: string }) {
  const { isFollowing, follow, unfollow, isLoading, isSelf } = useFollow(targetId)
  if (isSelf) return null
  return (
    <TouchableOpacity
      style={[styles.followBtn, isFollowing && styles.followBtnActive]}
      onPress={() => isFollowing ? unfollow() : follow()}
      disabled={isLoading}
      activeOpacity={0.8}
    >
      {isLoading
        ? <ActivityIndicator color={isFollowing ? '#94a3b8' : '#fff'} size="small" />
        : <Text style={[styles.followBtnText, isFollowing && styles.followBtnTextActive]}>
            {isFollowing ? 'Abonné' : 'Suivre'}
          </Text>
      }
    </TouchableOpacity>
  )
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 60)  return `il y a ${m} min`
  const h = Math.floor(m / 60)
  if (h < 24)  return `il y a ${h}h`
  const d = Math.floor(h / 24)
  return `il y a ${d}j`
}

function Avatar({ username, avatarUrl, size = 44 }: { username: string; avatarUrl: string | null; size?: number }) {
  const safe  = username || 'U'
  const color = AVATAR_COLORS[safe.charCodeAt(0) % AVATAR_COLORS.length]
  const r     = size / 2
  if (avatarUrl) {
    return <Image source={{ uri: avatarUrl }} style={{ width: size, height: size, borderRadius: r }} />
  }
  return (
    <View style={{ width: size, height: size, borderRadius: r, backgroundColor: color, justifyContent: 'center', alignItems: 'center' }}>
      <Text style={{ color: '#fff', fontSize: size * 0.4, fontWeight: '800' }}>{safe[0].toUpperCase()}</Text>
    </View>
  )
}

// ─── Activity card (feed horizontal) ─────────────────────────────────────────
function ActivityCard({ item }: { item: ActivityItem }) {
  const posterUrl = item.posterPath ? tmdb.getPosterUrl(item.posterPath) : null
  return (
    <TouchableOpacity
      style={styles.activityCard}
      onPress={() => router.push(`/profile/${item.userId}`)}
      activeOpacity={0.85}
    >
      {/* Poster */}
      <TouchableOpacity
        activeOpacity={0.9}
        style={styles.activityPosterWrap}
      >
        {posterUrl ? (
          <Image source={{ uri: posterUrl }} style={styles.activityPoster} />
        ) : (
          <View style={[styles.activityPoster, { backgroundColor: '#1e293b', justifyContent: 'center', alignItems: 'center' }]}>
            <Text style={{ fontSize: 24 }}>{item.mediaType === 'movie' ? '🎬' : '📺'}</Text>
          </View>
        )}
        <View style={styles.activityTypeBadge}>
          <Text style={{ fontSize: 9 }}>{item.mediaType === 'movie' ? '🎬' : '📺'}</Text>
        </View>
      </TouchableOpacity>

      {/* Info */}
      <View style={styles.activityInfo}>
        <Avatar username={item.username} avatarUrl={item.avatarUrl} size={28} />
        <Text style={styles.activityUsername} numberOfLines={1}>@{item.username}</Text>
        <Text style={styles.activityTitle} numberOfLines={2}>{item.title}</Text>
        {item.rating !== null && (
          <Text style={styles.activityRating}>{'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}</Text>
        )}
        <Text style={styles.activityTime}>{timeAgo(item.updatedAt)}</Text>
      </View>
    </TouchableOpacity>
  )
}

// ─── Similar profile card (horizontal scroll) ────────────────────────────────
function SimilarCard({ item }: { item: DiscoverProfile }) {
  const pct = item.compatibility
  return (
    <TouchableOpacity
      style={styles.similarCard}
      onPress={() => router.push(`/profile/${item.id}`)}
      activeOpacity={0.85}
    >
      <Avatar username={item.username} avatarUrl={item.avatar_url} size={56} />
      <View style={styles.similarNameRow}>
        <Text style={styles.similarUsername} numberOfLines={1}>@{item.username}</Text>
        {item.is_verified && <View style={styles.verifiedBadge}><Text style={styles.verifiedText}>✓</Text></View>}
      </View>

      {/* Barre de compatibilité */}
      {pct > 0 && (
        <View style={styles.compatRow}>
          <View style={styles.compatBar}>
            <View style={[styles.compatFill, { width: `${pct}%` as any }]} />
          </View>
          <Text style={styles.compatPct}>{pct}%</Text>
        </View>
      )}

      {/* Genres communs */}
      {item.favorite_genres.slice(0, 2).map((g) => (
        <View key={g.id} style={styles.genreChip}>
          <Text style={styles.genreChipText}>{g.name}</Text>
        </View>
      ))}

      <FollowButton targetId={item.id} />
    </TouchableOpacity>
  )
}

// ─── Profile row (Découvrir — liste verticale) ────────────────────────────────
function ProfileRow({ item }: { item: DiscoverProfile }) {
  return (
    <TouchableOpacity
      style={styles.profileRow}
      onPress={() => router.push(`/profile/${item.id}`)}
      activeOpacity={0.8}
    >
      <Avatar username={item.username} avatarUrl={item.avatar_url} size={48} />
      <View style={styles.profileInfo}>
        <View style={styles.profileNameRow}>
          <Text style={styles.profileUsername}>@{item.username}</Text>
          {item.is_verified && <View style={styles.verifiedBadge}><Text style={styles.verifiedText}>✓</Text></View>}
        </View>
        {item.last_activity ? (
          <Text style={styles.profileBio} numberOfLines={1}>
            {item.last_activity.mediaType === 'movie' ? '🎬' : '📺'} {item.last_activity.title}
            {item.last_activity.rating ? ` · ${'★'.repeat(item.last_activity.rating)}` : ''}
          </Text>
        ) : item.bio ? (
          <Text style={styles.profileBio} numberOfLines={1}>{item.bio}</Text>
        ) : null}
        {item.media_count > 0 && (
          <Text style={styles.profileCount}>{item.media_count} titre{item.media_count > 1 ? 's' : ''}</Text>
        )}
      </View>
      <FollowButton targetId={item.id} />
    </TouchableOpacity>
  )
}

// ─── Main screen ─────────────────────────────────────────────────────────────
export default function SocialScreen() {
  const insets   = useSafeAreaInsets()
  const { user } = useAuthStore()
  const [activeTab, setActiveTab] = useState<SocialTab>('personnes')

  // People state
  const [peopleQuery, setPeopleQuery]   = useState('')
  const { profile }                     = useProfile(user?.id ?? '')
  const myGenres = ((profile?.favorite_genres as { id: number; name: string }[] | null) ?? []).map((g) => g.name)
  const discoverQuery = useDiscover(peopleQuery, myGenres)
  const feedQuery     = useSocialFeed()

  // Groups state
  const { groups, isLoading, createGroup, joinByCode } = useGroups()
  const [modal, setModal]         = useState<ModalType>(null)
  const [groupName, setGroupName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [loading, setLoading]     = useState(false)
  const [createdGroup, setCreatedGroup] = useState<Group | null>(null)

  const closeModal = () => {
    Keyboard.dismiss(); setModal(null); setGroupName(''); setInviteCode('')
  }

  const handleShare = async (group: Group) => {
    try {
      await Share.share({
        message: `Rejoins mon groupe "${group.name}" sur Watchy ! 🎬\n\nCode d'invitation : ${group.invite_code}`,
        title: `Rejoins ${group.name} sur Watchy`,
      })
    } catch {}
  }

  const handleCreate = async () => {
    if (!groupName.trim()) return
    setLoading(true)
    try {
      const group = await createGroup(groupName.trim())
      setGroupName(''); setModal(null); setCreatedGroup(group)
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally { setLoading(false) }
  }

  const handleJoin = async () => {
    if (inviteCode.length < 6) return
    setLoading(true)
    try {
      await joinByCode(inviteCode); closeModal()
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    } finally { setLoading(false) }
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8 }]}>

      {/* ── Tabs ── */}
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'personnes' && styles.tabActive]}
          onPress={() => setActiveTab('personnes')}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabText, activeTab === 'personnes' && styles.tabTextActive]}>
            👥 Personnes
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'groupes' && styles.tabActive]}
          onPress={() => setActiveTab('groupes')}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabText, activeTab === 'groupes' && styles.tabTextActive]}>
            🎬 Groupes
          </Text>
        </TouchableOpacity>
      </View>

      {/* ══════════════ PERSONNES ══════════════ */}
      {activeTab === 'personnes' && (
        <View style={{ flex: 1 }}>
          {/* Search bar */}
          <View style={styles.searchBarRow}>
            <View style={styles.inputWrapper}>
              <Text style={styles.inputIcon}>🔍</Text>
              <TextInput
                style={styles.input}
                placeholder="Rechercher un utilisateur…"
                placeholderTextColor="#475569"
                value={peopleQuery}
                onChangeText={setPeopleQuery}
              />
              {peopleQuery.length > 0 && (
                <TouchableOpacity onPress={() => setPeopleQuery('')} hitSlop={8}>
                  <Text style={styles.clearBtn}>✕</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Mode recherche */}
          {peopleQuery.length > 1 ? (
            discoverQuery.isLoading ? (
              <ActivityIndicator color="#6366f1" style={{ marginTop: 40 }} />
            ) : (
              <FlatList
                data={discoverQuery.data ?? []}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => <ProfileRow item={item} />}
                contentContainerStyle={styles.peopleList}
                ListEmptyComponent={<Text style={styles.empty}>Aucun utilisateur trouvé pour « {peopleQuery} »</Text>}
              />
            )
          ) : (
            /* Mode découverte */
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>

              {/* ── Feed d'activité ─────────────────────────────── */}
              {(feedQuery.isLoading || (feedQuery.data ?? []).length > 0) && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>🎬 Activité récente</Text>
                  <Text style={styles.sectionSub}>Ce que regardent les membres</Text>
                  {feedQuery.isLoading ? (
                    <ActivityIndicator color="#6366f1" style={{ marginTop: 16 }} />
                  ) : (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
                      {(feedQuery.data ?? []).map((item) => (
                        <ActivityCard key={item.key} item={item} />
                      ))}
                    </ScrollView>
                  )}
                </View>
              )}

              {/* ── Goûts similaires ────────────────────────────── */}
              {(() => {
                const similar = (discoverQuery.data ?? [])
                  .filter((p) => p.compatibility >= 30)
                  .sort((a, b) => b.compatibility - a.compatibility)
                  .slice(0, 10)
                if (similar.length === 0) return null
                return (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>✨ Goûts similaires</Text>
                    <Text style={styles.sectionSub}>Des profils qui partagent tes genres préférés</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
                      {similar.map((item) => (
                        <SimilarCard key={item.id} item={item} />
                      ))}
                    </ScrollView>
                  </View>
                )
              })()}

              {/* ── Découvrir ────────────────────────────────────── */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>👥 Découvrir</Text>
                {discoverQuery.isLoading ? (
                  <ActivityIndicator color="#6366f1" style={{ marginTop: 16 }} />
                ) : (
                  <View style={styles.peopleList}>
                    {(discoverQuery.data ?? []).map((item) => (
                      <ProfileRow key={item.id} item={item} />
                    ))}
                  </View>
                )}
              </View>

            </ScrollView>
          )}
        </View>
      )}

      {/* ══════════════ GROUPES ══════════════ */}
      {activeTab === 'groupes' && (
        <View style={{ flex: 1 }}>
          {isLoading ? (
            <ActivityIndicator color="#6366f1" style={{ marginTop: 40 }} />
          ) : (
            <FlatList
              data={groups}
              keyExtractor={(g) => g.id}
              renderItem={({ item }) => <GroupCard group={item} />}
              contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyEmoji}>👥</Text>
                  <Text style={styles.emptyTitle}>Aucun groupe pour l'instant</Text>
                  <Text style={styles.emptyText}>
                    Crée un groupe avec tes amis ou rejoins-en un avec un code d'invitation.
                  </Text>
                </View>
              }
            />
          )}

          {/* FAB groupes */}
          <View style={[styles.fab, { bottom: insets.bottom + 16 }]}>
            <TouchableOpacity style={styles.fabJoin} onPress={() => setModal('join')} activeOpacity={0.85}>
              <Text style={styles.fabJoinText}>Rejoindre</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.fabCreate} onPress={() => setModal('create')} activeOpacity={0.85}>
              <Text style={styles.fabCreateText}>+ Créer un groupe</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ── Create modal ── */}
      <CenteredModal visible={modal === 'create'} onClose={closeModal}>
        <View style={[styles.sheetContent, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={styles.sheetTitle}>Nouveau groupe</Text>
          <Text style={styles.sheetSub}>Donne un nom à ton cercle</Text>
          <TextInput
            style={styles.textInput}
            placeholder="Ex : Les cinéphiles du dimanche 🎬"
            placeholderTextColor="#475569"
            value={groupName}
            onChangeText={setGroupName}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleCreate}
            maxLength={40}
          />
          <Text style={styles.charCount}>{groupName.length}/40</Text>
          <TouchableOpacity
            style={[styles.sheetBtn, (!groupName.trim() || loading) && styles.sheetBtnDisabled]}
            onPress={handleCreate}
            disabled={!groupName.trim() || loading}
            activeOpacity={0.85}
          >
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.sheetBtnText}>Créer le groupe</Text>}
          </TouchableOpacity>
        </View>
      </CenteredModal>

      {/* ── Share modal ── */}
      <CenteredModal visible={!!createdGroup} onClose={() => setCreatedGroup(null)}>
        {createdGroup && (
          <View style={[styles.sheetContent, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.shareEmoji}>🎉</Text>
            <Text style={styles.sheetTitle}>Groupe créé !</Text>
            <Text style={styles.sheetSub}>
              Invite tes amis à rejoindre{' '}
              <Text style={{ color: '#fff', fontWeight: '700' }}>{createdGroup.name}</Text>
            </Text>
            <View style={styles.codeBox}>
              <Text style={styles.codeLabel}>Code d'invitation</Text>
              <Text style={styles.codeValue}>{createdGroup.invite_code}</Text>
            </View>
            <TouchableOpacity style={styles.sheetBtn} onPress={() => handleShare(createdGroup)} activeOpacity={0.85}>
              <Text style={styles.sheetBtnText}>📤 Partager le lien d'invitation</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.sheetBtnSecondary} onPress={() => setCreatedGroup(null)} activeOpacity={0.85}>
              <Text style={styles.sheetBtnSecondaryText}>Plus tard</Text>
            </TouchableOpacity>
          </View>
        )}
      </CenteredModal>

      {/* ── Join modal ── */}
      <CenteredModal visible={modal === 'join'} onClose={closeModal}>
        <View style={[styles.sheetContent, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={styles.sheetTitle}>Rejoindre un groupe</Text>
          <Text style={styles.sheetSub}>Saisis le code d'invitation à 6 caractères</Text>
          <TextInput
            style={[styles.textInput, styles.inputCode]}
            placeholder="AB12CD"
            placeholderTextColor="#334155"
            value={inviteCode}
            onChangeText={(t) => setInviteCode(t.toUpperCase())}
            autoCapitalize="characters"
            maxLength={6}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleJoin}
          />
          <TouchableOpacity
            style={[styles.sheetBtn, (inviteCode.length < 6 || loading) && styles.sheetBtnDisabled]}
            onPress={handleJoin}
            disabled={inviteCode.length < 6 || loading}
            activeOpacity={0.85}
          >
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.sheetBtnText}>Rejoindre</Text>}
          </TouchableOpacity>
        </View>
      </CenteredModal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },

  tabs: {
    flexDirection: 'row', marginHorizontal: 16, marginBottom: 12,
    backgroundColor: '#1e293b', borderRadius: 14, padding: 4,
  },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  tabActive: { backgroundColor: '#6366f1' },
  tabText: { color: '#64748b', fontSize: 14, fontWeight: '600' },
  tabTextActive: { color: '#fff' },

  // People
  searchBarRow: { paddingHorizontal: 16, paddingBottom: 12 },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#1e293b', borderRadius: 14, paddingHorizontal: 12,
  },
  inputIcon: { fontSize: 15, marginRight: 6 },
  input: { flex: 1, color: '#fff', fontSize: 15, paddingVertical: 12 },
  clearBtn: { color: '#64748b', fontSize: 14, paddingHorizontal: 4 },

  // Sections
  section: { marginBottom: 28 },
  sectionTitle: { color: '#fff', fontSize: 17, fontWeight: '800', marginBottom: 2, paddingHorizontal: 16 },
  sectionSub: { color: '#475569', fontSize: 13, marginBottom: 12, paddingHorizontal: 16 },
  hList: { paddingHorizontal: 16, gap: 12 },

  // Activity card
  activityCard: { width: 130, backgroundColor: '#1e293b', borderRadius: 16, overflow: 'hidden' },
  activityPosterWrap: { position: 'relative' },
  activityPoster: { width: 130, height: 95, backgroundColor: '#0f172a' },
  activityTypeBadge: {
    position: 'absolute', bottom: 4, right: 4,
    backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 5, padding: 2,
  },
  activityInfo: { padding: 8, gap: 3 },
  activityUsername: { color: '#6366f1', fontSize: 11, fontWeight: '700', marginTop: 4 },
  activityTitle: { color: '#fff', fontSize: 12, fontWeight: '600', lineHeight: 16 },
  activityRating: { color: '#f59e0b', fontSize: 10 },
  activityTime: { color: '#475569', fontSize: 10 },

  // Similar card
  similarCard: {
    width: 140, backgroundColor: '#1e293b', borderRadius: 16,
    padding: 12, alignItems: 'center', gap: 6,
  },
  similarNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  similarUsername: { color: '#fff', fontSize: 12, fontWeight: '700', maxWidth: 90 },
  compatRow: { flexDirection: 'row', alignItems: 'center', gap: 6, width: '100%' },
  compatBar: { flex: 1, height: 4, backgroundColor: '#334155', borderRadius: 2, overflow: 'hidden' },
  compatFill: { height: '100%', backgroundColor: '#6366f1', borderRadius: 2 },
  compatPct: { color: '#6366f1', fontSize: 11, fontWeight: '700' },
  genreChip: {
    backgroundColor: '#0f172a', borderRadius: 20,
    paddingHorizontal: 8, paddingVertical: 3,
    borderWidth: 1, borderColor: '#334155', alignSelf: 'flex-start',
  },
  genreChipText: { color: '#94a3b8', fontSize: 10, fontWeight: '600' },

  // Discover list
  peopleList: { paddingHorizontal: 16 },

  profileRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 12, gap: 12,
    borderBottomWidth: 1, borderBottomColor: '#1e293b',
  },
  profileInfo: { flex: 1 },
  profileNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  profileUsername: { color: '#fff', fontSize: 15, fontWeight: '700' },
  verifiedBadge: { backgroundColor: '#6366f1', borderRadius: 10, paddingHorizontal: 5, paddingVertical: 2 },
  verifiedText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  profileBio: { color: '#64748b', fontSize: 12, marginTop: 2 },
  profileCount: { color: '#475569', fontSize: 11, marginTop: 1 },

  followBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#6366f1' },
  followBtnActive: { backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  followBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  followBtnTextActive: { color: '#94a3b8' },

  empty: { color: '#64748b', textAlign: 'center', marginTop: 48, fontSize: 15 },

  // Groups
  emptyWrap: { alignItems: 'center', marginTop: 80, paddingHorizontal: 32 },
  emptyEmoji: { fontSize: 48, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#fff', marginBottom: 8 },
  emptyText: { fontSize: 14, color: '#64748b', textAlign: 'center', lineHeight: 22 },

  fab: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 12 },
  fabJoin: {
    flex: 1, backgroundColor: '#1e293b', borderRadius: 14,
    paddingVertical: 15, alignItems: 'center', borderWidth: 1, borderColor: '#334155',
  },
  fabJoinText: { color: '#94a3b8', fontWeight: '600', fontSize: 15 },
  fabCreate: { flex: 2, backgroundColor: '#6366f1', borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  fabCreateText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  // Centered modals
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.7)' },
  modalCentered: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  modalCard: {
    width: '100%', backgroundColor: '#1e293b',
    borderRadius: 28, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.5, shadowRadius: 40, elevation: 20,
  },
  sheetContent: { padding: 24, gap: 8 },
  sheetTitle: { fontSize: 22, fontWeight: '800', color: '#fff', marginBottom: 2 },
  sheetSub: { fontSize: 14, color: '#64748b', marginBottom: 12 },
  textInput: {
    backgroundColor: '#0f172a', color: '#fff', borderRadius: 14,
    padding: 16, fontSize: 16, borderWidth: 1, borderColor: '#334155',
  },
  inputCode: {
    textAlign: 'center', fontSize: 28, fontWeight: '800',
    letterSpacing: 10, color: '#6366f1', paddingVertical: 20,
  },
  charCount: { color: '#475569', fontSize: 12, textAlign: 'right' },
  sheetBtn: { backgroundColor: '#6366f1', borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  sheetBtnDisabled: { opacity: 0.4 },
  sheetBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  shareEmoji: { fontSize: 36, marginBottom: 4 },
  codeBox: {
    backgroundColor: '#0f172a', borderRadius: 16, padding: 20,
    alignItems: 'center', borderWidth: 1, borderColor: '#334155', marginVertical: 8,
  },
  codeLabel: { color: '#64748b', fontSize: 12, fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 },
  codeValue: { color: '#6366f1', fontSize: 36, fontWeight: '800', letterSpacing: 10 },
  sheetBtnSecondary: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  sheetBtnSecondaryText: { color: '#64748b', fontSize: 15, fontWeight: '600' },
})
