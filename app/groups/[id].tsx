import { useState, useRef, useEffect } from 'react'
import {
  View, Text, FlatList, TouchableOpacity, TextInput, StyleSheet,
  Share, ActivityIndicator, Image, Animated, Modal, Pressable,
  KeyboardAvoidingView, Platform, Keyboard, Alert,
} from 'react-native'
import { useLocalSearchParams, router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useGroupFeed, GroupMemberWithProfile } from '../../hooks/useGroupFeed'
import { useGroups } from '../../hooks/useGroups'
import { useAuthStore } from '../../store/authStore'
import { RecommendationItem } from '../../components/groups/RecommendationItem'
import { tmdb } from '../../lib/tmdb'
import { MediaType } from '../../types'

const AVATAR_COLORS = ['#6366f1', '#3b82f6', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6']

// ─── Bottom sheet wrapper ────────────────────────────────────────────────────
function BottomSheet({
  visible, onClose, children,
}: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const slideAnim = useRef(new Animated.Value(600)).current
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
        Animated.timing(slideAnim, { toValue: 600, duration: 220, useNativeDriver: true }),
        Animated.timing(backdropAnim, { toValue: 0, duration: 220, useNativeDriver: true }),
      ]).start(() => setMounted(false))
    }
  }, [visible])

  if (!mounted) return null

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.7)', opacity: backdropAnim }]}>
          <Pressable style={{ flex: 1 }} onPress={() => { Keyboard.dismiss(); onClose() }} />
        </Animated.View>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}
        >
          <Animated.View style={[styles.sheet, { transform: [{ translateY: slideAnim }] }]}>
            <View style={styles.sheetHandle} />
            {children}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  )
}

// ─── Member avatar stack ─────────────────────────────────────────────────────
function MemberStack({ members }: { members: GroupMemberWithProfile[] }) {
  const visible = members.slice(0, 5)
  const extra = members.length - 5

  return (
    <View style={styles.memberStack}>
      {visible.map((m, i) => {
        const name = m.profile?.username ?? '?'
        const color = AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length]
        return (
          <View key={m.user_id} style={[styles.stackAvatar, { marginLeft: i === 0 ? 0 : -10, zIndex: visible.length - i }]}>
            {m.profile?.avatar_url ? (
              <Image source={{ uri: m.profile.avatar_url }} style={styles.stackAvatarImg} />
            ) : (
              <View style={[styles.stackAvatarImg, { backgroundColor: color, justifyContent: 'center', alignItems: 'center' }]}>
                <Text style={styles.stackAvatarText}>{name[0].toUpperCase()}</Text>
              </View>
            )}
          </View>
        )
      })}
      {extra > 0 && (
        <View style={[styles.stackAvatar, { marginLeft: -10 }]}>
          <View style={[styles.stackAvatarImg, { backgroundColor: '#334155', justifyContent: 'center', alignItems: 'center' }]}>
            <Text style={styles.stackAvatarText}>+{extra}</Text>
          </View>
        </View>
      )}
      <Text style={styles.memberCount}>
        {members.length} membre{members.length > 1 ? 's' : ''}
      </Text>
    </View>
  )
}

// ─── Search result type ───────────────────────────────────────────────────────
interface SearchResult {
  id: number
  media_type: MediaType
  title?: string
  name?: string
  poster_path: string | null
  vote_average: number
  release_date?: string
  first_air_date?: string
}

// ─── Main screen ─────────────────────────────────────────────────────────────
export default function GroupDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>()
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) ?? ''
  const insets = useSafeAreaInsets()
  const { user } = useAuthStore()

  const { recommendations, members, isLoading, recommend, isRecommending } = useGroupFeed(id)
  const { groups } = useGroups()
  const group = groups.find((g) => g.id === id)

  const [activeTab, setActiveTab] = useState<'feed' | 'membres'>('feed')

  // Recommend sheet
  const [showRecoSheet, setShowRecoSheet] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<SearchResult[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [selectedMedia, setSelectedMedia] = useState<SearchResult | null>(null)
  const [message, setMessage] = useState('')
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleSearchChange = (text: string) => {
    setSearchQuery(text)
    setSelectedMedia(null)
    if (searchTimeout.current) clearTimeout(searchTimeout.current)
    if (text.trim().length < 2) { setSearchResults([]); return }
    searchTimeout.current = setTimeout(async () => {
      setIsSearching(true)
      try {
        const res = await tmdb.search(text.trim())
        setSearchResults(
          (res.results ?? [])
            .filter((r: any) => r.media_type === 'movie' || r.media_type === 'tv')
            .slice(0, 15)
        )
      } catch {} finally {
        setIsSearching(false)
      }
    }, 400)
  }

  const handleSelectMedia = (item: SearchResult) => {
    setSelectedMedia(item)
    setSearchQuery(item.title ?? item.name ?? '')
    setSearchResults([])
    Keyboard.dismiss()
  }

  const handleSendReco = async () => {
    if (!selectedMedia) return
    try {
      await recommend({
        tmdb_id: selectedMedia.id,
        media_type: selectedMedia.media_type,
        message: message.trim() || undefined,
        title: selectedMedia.title ?? selectedMedia.name ?? undefined,
        poster_path: selectedMedia.poster_path,
        vote_average: selectedMedia.vote_average,
      })
      handleCloseSheet()
    } catch (e: any) {
      Alert.alert('Erreur', e.message)
    }
  }

  const handleCloseSheet = () => {
    setShowRecoSheet(false)
    setSearchQuery('')
    setSelectedMedia(null)
    setMessage('')
    setSearchResults([])
    Keyboard.dismiss()
  }

  const handleShare = () => {
    if (!group) return
    Share.share({
      message: `Rejoins mon groupe "${group.name}" sur Watchy ! 🎬\n\nCode d'invitation : ${group.invite_code}`,
      title: `Rejoins ${group.name} sur Watchy`,
    })
  }

  if (!id) return <ActivityIndicator style={{ flex: 1 }} color="#6366f1" />

  const myRecoCount = recommendations.filter((r) => r.user_id === user?.id).length

  const listData = activeTab === 'feed' ? recommendations : members

  const renderItem = ({ item }: { item: any }) => {
    if (activeTab === 'feed') {
      return <RecommendationItem item={item} />
    }
    const name = item.profile?.username ?? '?'
    const color = AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length]
    const isMe = item.user_id === user?.id
    const recoCount = recommendations.filter((r: any) => r.user_id === item.user_id).length
    return (
      <TouchableOpacity
        style={styles.memberRow}
        activeOpacity={0.8}
        onPress={() => router.push(`/profile/${item.user_id}`)}
      >
        {item.profile?.avatar_url ? (
          <Image source={{ uri: item.profile.avatar_url }} style={styles.memberAvatar} />
        ) : (
          <View style={[styles.memberAvatar, { backgroundColor: color, justifyContent: 'center', alignItems: 'center' }]}>
            <Text style={styles.memberAvatarText}>{name[0].toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.memberInfo}>
          <View style={styles.memberNameRow}>
            <Text style={styles.memberUsername}>@{name}</Text>
            {isMe && <View style={styles.meBadge}><Text style={styles.meBadgeText}>Moi</Text></View>}
            {item.role === 'admin' && <View style={styles.adminBadge}><Text style={styles.adminBadgeText}>Admin</Text></View>}
          </View>
          <Text style={styles.memberRecos}>
            {recoCount} recommandation{recoCount > 1 ? 's' : ''}
          </Text>
        </View>
        <Text style={styles.memberArrow}>›</Text>
      </TouchableOpacity>
    )
  }

  const ListHeader = (
    <View>
      {/* ── Header ── */}
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle} numberOfLines={1}>{group?.name ?? '…'}</Text>
          {group?.invite_code && (
            <Text style={styles.headerCode}>Code : {group.invite_code}</Text>
          )}
        </View>
        <TouchableOpacity style={styles.shareBtn} onPress={handleShare}>
          <Text style={styles.shareBtnText}>Inviter</Text>
        </TouchableOpacity>
      </View>

      {/* ── Member stack ── */}
      {members.length > 0 && <MemberStack members={members} />}

      {/* ── Stats bar ── */}
      <View style={styles.statsBar}>
        <View style={styles.statItem}>
          <Text style={styles.statNum}>{recommendations.length}</Text>
          <Text style={styles.statLabel}>Recos</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statNum}>{myRecoCount}</Text>
          <Text style={styles.statLabel}>Les miennes</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statNum}>{members.length}</Text>
          <Text style={styles.statLabel}>Membres</Text>
        </View>
      </View>

      {/* ── Tabs ── */}
      <View style={styles.tabs}>
        {(['feed', 'membres'] as const).map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.tabActive]}
            onPress={() => setActiveTab(tab)}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {tab === 'feed' ? '🎬 Feed' : '👥 Membres'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Loading indicator */}
      {isLoading && activeTab === 'feed' && (
        <ActivityIndicator color="#6366f1" style={{ marginTop: 40 }} />
      )}
    </View>
  )

  return (
    <View style={styles.container}>
      <FlatList
        data={isLoading && activeTab === 'feed' ? [] : listData}
        keyExtractor={(item: any) => item.id ?? item.user_id}
        renderItem={renderItem}
        ListHeaderComponent={ListHeader}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 120 }}
        ListEmptyComponent={
          !isLoading ? (
            <View style={styles.empty}>
              <Text style={styles.emptyEmoji}>{activeTab === 'feed' ? '🎬' : '👥'}</Text>
              <Text style={styles.emptyTitle}>
                {activeTab === 'feed' ? 'Aucune recommandation' : 'Aucun membre'}
              </Text>
              <Text style={styles.emptyText}>
                {activeTab === 'feed'
                  ? 'Sois le premier à partager un film ou une série avec le groupe !'
                  : 'Invite des amis à rejoindre ce groupe.'}
              </Text>
            </View>
          ) : null
        }
      />

      {/* ── FAB ── */}
      <TouchableOpacity
        style={[styles.fab, { bottom: insets.bottom + 16 }]}
        onPress={() => setShowRecoSheet(true)}
        activeOpacity={0.9}
      >
        <Text style={styles.fabText}>+ Recommander</Text>
      </TouchableOpacity>

      {/* ── Recommend sheet ── */}
      <BottomSheet visible={showRecoSheet} onClose={handleCloseSheet}>
        <View style={[styles.sheetContent, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={styles.sheetTitle}>Recommander</Text>
          <Text style={styles.sheetSub}>Partage un film ou une série avec le groupe</Text>

          {/* Search */}
          <View style={styles.searchBox}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Rechercher un film ou une série..."
              placeholderTextColor="#475569"
              value={searchQuery}
              onChangeText={handleSearchChange}
              returnKeyType="search"
              autoFocus={!selectedMedia}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => { setSearchQuery(''); setSearchResults([]); setSelectedMedia(null) }}>
                <Text style={styles.clearIcon}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {isSearching && <ActivityIndicator color="#6366f1" style={{ marginVertical: 8 }} />}

          {/* Results list */}
          {searchResults.length > 0 && !selectedMedia && (
            <View style={styles.resultsList}>
              {searchResults.map((item) => {
                const title = item.title ?? item.name ?? ''
                const year = (item.release_date ?? item.first_air_date ?? '').slice(0, 4)
                const posterUrl = item.poster_path ? tmdb.getPosterUrl(item.poster_path) : null
                return (
                  <TouchableOpacity
                    key={`${item.media_type}-${item.id}`}
                    style={styles.resultItem}
                    onPress={() => handleSelectMedia(item)}
                    activeOpacity={0.8}
                  >
                    {posterUrl ? (
                      <Image source={{ uri: posterUrl }} style={styles.resultPoster} />
                    ) : (
                      <View style={[styles.resultPoster, styles.resultPosterEmpty]}>
                        <Text>{item.media_type === 'movie' ? '🎬' : '📺'}</Text>
                      </View>
                    )}
                    <View style={styles.resultInfo}>
                      <Text style={styles.resultTitle} numberOfLines={1}>{title}</Text>
                      <Text style={styles.resultMeta}>
                        {item.media_type === 'movie' ? 'Film' : 'Série'}
                        {year ? ` · ${year}` : ''}
                        {item.vote_average > 0 ? ` · ★ ${item.vote_average.toFixed(1)}` : ''}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )
              })}
            </View>
          )}

          {/* Selected + message */}
          {selectedMedia && (
            <View style={styles.selectedWrap}>
              <View style={styles.selectedCard}>
                {selectedMedia.poster_path ? (
                  <Image
                    source={{ uri: tmdb.getPosterUrl(selectedMedia.poster_path)! }}
                    style={styles.selectedPoster}
                  />
                ) : (
                  <View style={[styles.selectedPoster, styles.resultPosterEmpty]}>
                    <Text style={{ fontSize: 24 }}>{selectedMedia.media_type === 'movie' ? '🎬' : '📺'}</Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedTitle} numberOfLines={2}>
                    {selectedMedia.title ?? selectedMedia.name}
                  </Text>
                  <Text style={styles.selectedMeta}>
                    {selectedMedia.media_type === 'movie' ? '🎬 Film' : '📺 Série'}
                    {selectedMedia.vote_average > 0 ? ` · ★ ${selectedMedia.vote_average.toFixed(1)}` : ''}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => { setSelectedMedia(null); setSearchQuery('') }}>
                  <Text style={styles.clearIcon}>✕</Text>
                </TouchableOpacity>
              </View>

              <TextInput
                style={styles.messageInput}
                placeholder="Ajoute un message... (optionnel)"
                placeholderTextColor="#475569"
                value={message}
                onChangeText={setMessage}
                multiline
                maxLength={280}
              />

              <TouchableOpacity
                style={[styles.sendBtn, isRecommending && { opacity: 0.6 }]}
                onPress={handleSendReco}
                disabled={isRecommending}
                activeOpacity={0.85}
              >
                {isRecommending
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={styles.sendBtnText}>📤 Partager avec le groupe</Text>
                }
              </TouchableOpacity>
            </View>
          )}
        </View>
      </BottomSheet>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },

  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, gap: 12 },
  backBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  backIcon: { color: '#fff', fontSize: 28, fontWeight: '300', lineHeight: 32 },
  headerCenter: { flex: 1 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerCode: { color: '#64748b', fontSize: 12, marginTop: 1 },
  shareBtn: { backgroundColor: '#6366f1', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7 },
  shareBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  memberStack: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  stackAvatar: { borderWidth: 2, borderColor: '#0f172a', borderRadius: 20 },
  stackAvatarImg: { width: 34, height: 34, borderRadius: 17 },
  stackAvatarText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  memberCount: { color: '#64748b', fontSize: 13, marginLeft: 4 },

  statsBar: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 16, backgroundColor: '#1e293b', borderRadius: 16, padding: 14 },
  statItem: { flex: 1, alignItems: 'center' },
  statNum: { color: '#fff', fontSize: 18, fontWeight: '800' },
  statLabel: { color: '#64748b', fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, backgroundColor: '#334155', marginVertical: 4 },

  tabs: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 8, backgroundColor: '#1e293b', borderRadius: 12, padding: 4 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  tabActive: { backgroundColor: '#334155' },
  tabText: { color: '#64748b', fontSize: 14, fontWeight: '600' },
  tabTextActive: { color: '#fff' },

  empty: { alignItems: 'center', marginTop: 60, paddingHorizontal: 32 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 8 },
  emptyText: { color: '#64748b', fontSize: 14, textAlign: 'center', lineHeight: 22 },

  memberRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', borderRadius: 14, padding: 14, marginBottom: 10, gap: 12 },
  memberAvatar: { width: 48, height: 48, borderRadius: 24 },
  memberAvatarText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  memberInfo: { flex: 1 },
  memberNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 3 },
  memberUsername: { color: '#fff', fontSize: 15, fontWeight: '700' },
  meBadge: { backgroundColor: '#1e3a5f', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  meBadgeText: { color: '#6366f1', fontSize: 11, fontWeight: '700' },
  adminBadge: { backgroundColor: '#2d1a0e', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  adminBadgeText: { color: '#f59e0b', fontSize: 11, fontWeight: '700' },
  memberRecos: { color: '#64748b', fontSize: 13 },
  memberArrow: { color: '#334155', fontSize: 20 },

  fab: {
    position: 'absolute', left: 16, right: 16,
    backgroundColor: '#6366f1', borderRadius: 16, paddingVertical: 16, alignItems: 'center',
    shadowColor: '#6366f1', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 8,
  },
  fabText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  sheet: { backgroundColor: '#1e293b', borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '92%' },
  sheetHandle: { width: 40, height: 4, backgroundColor: '#334155', borderRadius: 2, alignSelf: 'center', marginTop: 12, marginBottom: 4 },
  sheetContent: { padding: 20, gap: 12 },
  sheetTitle: { color: '#fff', fontSize: 22, fontWeight: '800' },
  sheetSub: { color: '#64748b', fontSize: 14, marginBottom: 4 },

  searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0f172a', borderRadius: 14, paddingHorizontal: 14, gap: 8, borderWidth: 1, borderColor: '#334155' },
  searchIcon: { fontSize: 16 },
  searchInput: { flex: 1, color: '#fff', fontSize: 16, paddingVertical: 14 },
  clearIcon: { color: '#64748b', fontSize: 16, paddingHorizontal: 4 },

  resultsList: { backgroundColor: '#0f172a', borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: '#1e293b', maxHeight: 280 },
  resultItem: { flexDirection: 'row', alignItems: 'center', padding: 10, gap: 10, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  resultPoster: { width: 42, height: 60, borderRadius: 6, backgroundColor: '#1e293b' },
  resultPosterEmpty: { justifyContent: 'center', alignItems: 'center' },
  resultInfo: { flex: 1 },
  resultTitle: { color: '#fff', fontSize: 14, fontWeight: '700' },
  resultMeta: { color: '#64748b', fontSize: 12, marginTop: 2 },

  selectedWrap: { gap: 10 },
  selectedCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0f172a', borderRadius: 14, padding: 10, gap: 12, borderWidth: 1, borderColor: '#6366f1' },
  selectedPoster: { width: 48, height: 68, borderRadius: 8, backgroundColor: '#1e293b' },
  selectedTitle: { color: '#fff', fontSize: 15, fontWeight: '700' },
  selectedMeta: { color: '#64748b', fontSize: 13, marginTop: 4 },

  messageInput: { backgroundColor: '#0f172a', borderRadius: 14, padding: 14, color: '#fff', fontSize: 15, minHeight: 80, textAlignVertical: 'top', borderWidth: 1, borderColor: '#334155' },
  sendBtn: { backgroundColor: '#6366f1', borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 4 },
  sendBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
})
