import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'
import { Group } from '../types'

function generateInviteCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  return Array.from(crypto.getRandomValues(new Uint8Array(6)))
    .map(b => chars[b % chars.length])
    .join('')
}

function generateInviteLink(): string {
  // crypto.randomUUID() n'est pas dispo sur tous les runtimes React Native
  // On génère un UUID v4 manuellement avec getRandomValues (disponible partout)
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40 // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80 // variant RFC 4122
  const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`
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
      const { data: group, error: groupError } = await supabase
        .from('groups')
        .insert({
          name,
          owner_id: user!.id,
          invite_code: generateInviteCode(),
          invite_link: generateInviteLink(),
        })
        .select()
        .single()
      if (groupError) throw groupError

      const { error: memberError } = await supabase
        .from('group_members')
        .insert({ group_id: group.id, user_id: user!.id, role: 'admin' })
      if (memberError) throw memberError

      return group as Group
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['groups', user?.id] }),
  })

  const joinByCodeMutation = useMutation({
    mutationFn: async (code: string) => {
      const { data: group, error } = await supabase
        .from('groups')
        .select('*')
        .eq('invite_code', code.toUpperCase())
        .single()
      if (error) throw new Error('Code invalide')

      const { error: joinError } = await supabase
        .from('group_members')
        .insert({ group_id: group.id, user_id: user!.id, role: 'member' })
      if (joinError) throw new Error('Tu es peut-être déjà membre de ce groupe')

      return group as Group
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
