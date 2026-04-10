import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'

export function useFollow(targetUserId: string) {
  const { user } = useAuthStore()
  const queryClient = useQueryClient()
  const me = user?.id ?? ''

  const isFollowingQuery = useQuery({
    queryKey: ['is_following', me, targetUserId],
    queryFn: async () => {
      if (!me || !targetUserId || me === targetUserId) return false
      const { data } = await supabase
        .from('follows')
        .select('follower_id')
        .eq('follower_id', me)
        .eq('following_id', targetUserId)
        .maybeSingle()
      return !!data
    },
    enabled: !!me && !!targetUserId && me !== targetUserId,
  })

  const countsQuery = useQuery({
    queryKey: ['follow_counts', targetUserId],
    queryFn: async () => {
      const [followersRes, followingRes] = await Promise.all([
        supabase
          .from('follows')
          .select('follower_id', { count: 'exact', head: true })
          .eq('following_id', targetUserId),
        supabase
          .from('follows')
          .select('following_id', { count: 'exact', head: true })
          .eq('follower_id', targetUserId),
      ])
      return {
        followers: followersRes.count ?? 0,
        following: followingRes.count ?? 0,
      }
    },
    enabled: !!targetUserId,
    staleTime: 30 * 1000,
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['is_following', me, targetUserId] })
    queryClient.invalidateQueries({ queryKey: ['follow_counts', targetUserId] })
    // Also refresh discover list so follower counts update
    queryClient.invalidateQueries({ queryKey: ['discover'] })
  }

  const followMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('follows')
        .insert({ follower_id: me, following_id: targetUserId })
      if (error) throw error
    },
    onSuccess: invalidate,
  })

  const unfollowMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('follows')
        .delete()
        .eq('follower_id', me)
        .eq('following_id', targetUserId)
      if (error) throw error
    },
    onSuccess: invalidate,
  })

  return {
    isFollowing: isFollowingQuery.data ?? false,
    followers: countsQuery.data?.followers ?? 0,
    following: countsQuery.data?.following ?? 0,
    follow: followMutation.mutateAsync,
    unfollow: unfollowMutation.mutateAsync,
    isLoading: followMutation.isPending || unfollowMutation.isPending,
    isSelf: me === targetUserId,
  }
}
