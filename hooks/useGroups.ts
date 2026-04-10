import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'
import { Group } from '../types'

function generateInviteCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

function generateInviteLink(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16)
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

export function useGroups() {
  const { user } = useAuthStore()
  const queryClient = useQueryClient()

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ['groups', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('group_members')
        .select('group:groups(*)')
        .eq('user_id', user!.id)
      if (error) throw error
      return data.map((d: any) => d.group ?? d) as Group[]
    },
    enabled: !!user,
  })

  const createGroupMutation = useMutation({
    mutationFn: async (name: string) => {
      const { data: groupId, error } = await supabase.rpc('create_group', {
        group_name: name,
        code: generateInviteCode(),
      })
      if (error) throw error

      const { data: group, error: fetchError } = await supabase
        .from('groups')
        .select('*')
        .eq('id', groupId)
        .single()
      if (fetchError) throw fetchError

      return group as Group
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['groups', user?.id] }),
  })

  const joinByCodeMutation = useMutation({
    mutationFn: async (code: string) => {
      // Uses a security definer RPC to bypass the RLS policy that blocks
      // reading groups you're not yet a member of.
      const { data: groupId, error } = await supabase.rpc('join_group_by_code', { code })
      if (error) throw new Error(error.message === 'Code invalide' ? 'Code invalide' : 'Tu es peut-être déjà membre de ce groupe')
      return groupId as string
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['groups', user?.id] }),
  })

  const joinByLinkMutation = useMutation({
    mutationFn: async (inviteLink: string) => {
      const { data: group, error } = await supabase
        .from('groups')
        .select('*')
        .eq('invite_link', inviteLink)
        .single()
      if (error) throw new Error('Lien invalide ou expiré')

      const { error: joinError } = await supabase
        .from('group_members')
        .insert({ group_id: group.id, user_id: user!.id, role: 'member' })
      if (joinError) throw new Error('Tu es peut-être déjà membre de ce groupe')

      return group as Group
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['groups', user?.id] }),
  })

  return {
    groups,
    isLoading,
    createGroup: createGroupMutation.mutateAsync,
    joinByCode: joinByCodeMutation.mutateAsync,
    joinByLink: joinByLinkMutation.mutateAsync,
  }
}
