import { type OrgTreeNode } from '@/lib/org-tree'

export interface Position {
  id: string
  code: string
  name: string
  description: string
  status: string
  source: string
}

export interface DeptMember {
  id: string
  code: string
  username: string
  display_name: string
  gender: string
  phone: string
  title: string
  avatar_url: string
  status: string
}

export interface OrgCreateFormState {
  parent_id: string | null
  code: string
  name: string
  org_type: string
  description: string
  leader_id: string | null
}

export interface OrgEditFormState {
  name: string
  org_type: string
  description: string
  leader_id: string | null
  parent_id: string | null
}

export interface PositionFormState {
  code: string
  name: string
  description: string
}

export const ORG_TYPES = [
  'group',
  'division',
  'company',
  'center',
  'department',
  'section',
  'team',
]

export function filterOrgTreeNodes(
  nodes: OrgTreeNode[],
  q: string
): OrgTreeNode[] {
  if (!q) return nodes
  const kw = q.toLowerCase()
  const out: OrgTreeNode[] = []
  for (const n of nodes) {
    const match =
      n.name.toLowerCase().includes(kw) || n.code.toLowerCase().includes(kw)
    const kids = n.children ? filterOrgTreeNodes(n.children, q) : []
    if (match || kids.length > 0) out.push({ ...n, children: kids })
  }
  return out
}
