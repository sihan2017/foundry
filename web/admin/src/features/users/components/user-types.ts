import { type OrgTreeNode } from '@/lib/org-tree'
import { type FieldAccessMap } from '@/features/access/types'

export interface UserItem {
  id: string
  code: string
  username: string
  display_name: string
  gender: 'male' | 'female' | 'unknown'
  email?: string
  phone?: string
  title: string
  avatar_url: string
  status: string
  primary_org_id?: string | null
  primary_org_code?: string
  primary_org_name?: string
  org_path_names?: string
  source: string
  roles: string[]
  created_at: string
  capabilities: {
    update: boolean
    transfer: boolean
    change_status: boolean
    reset_password: boolean
    fields: FieldAccessMap
  }
}

export interface PositionItem {
  id: string
  code: string
  name: string
}

export interface CreateUserFormState {
  code: string
  username: string
  display_name: string
  gender: string
  phone: string
  email: string
  title: string
  password: string
  primary_org_id: string
  position_id: string
}

export interface EditUserFormState {
  code: string
  display_name: string
  gender: string
  title: string
}

export const EMPTY_CREATE_USER_FORM: CreateUserFormState = {
  code: '',
  username: '',
  display_name: '',
  gender: 'male',
  phone: '',
  email: '',
  title: '',
  password: '',
  primary_org_id: '',
  position_id: '',
}

export function generatePassword(length = 14): string {
  const charset =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%'
  const bytes = new Uint32Array(length)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => charset[b % charset.length]).join('')
}

export function filterOrgTree(nodes: OrgTreeNode[], q: string): OrgTreeNode[] {
  if (!q) return nodes
  const kw = q.toLowerCase()
  const out: OrgTreeNode[] = []
  for (const n of nodes) {
    const match =
      n.name.toLowerCase().includes(kw) || n.code.toLowerCase().includes(kw)
    const kids = n.children ? filterOrgTree(n.children, q) : []
    if (match || kids.length > 0) out.push({ ...n, children: kids })
  }
  return out
}
