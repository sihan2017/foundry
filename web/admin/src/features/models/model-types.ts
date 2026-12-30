export interface FieldDef {
  name: string
  label: string
  label_en?: string
  type: 'string' | 'text' | 'number' | 'boolean' | 'datetime' | 'enum' | 'ref'
  required: boolean
  indexed: boolean
  unique: boolean
  searchable: boolean
  show_in_list: boolean
  default_expr?: string
  enum_values?: string[]
  ref_target?: string
}

export interface ValidationRule {
  name: string
  expression: string
  message: string
}

export interface ModelDef {
  id?: string
  name: string
  display_name: string
  display_name_en?: string
  description?: string
  icon?: string
  storage_strategy: 'jsonb' | 'table'
  table_name?: string
  version?: number
  status?: 'draft' | 'published'
  expose_menu?: boolean
  record_count?: number
  fields: FieldDef[]
  validations?: ValidationRule[]
}

export const EMPTY_MODEL: ModelDef = {
  name: '',
  display_name: '',
  display_name_en: '',
  description: '',
  storage_strategy: 'jsonb',
  status: 'draft',
  expose_menu: true,
  fields: [
    {
      name: 'code',
      label: '业务编码',
      type: 'string',
      required: true,
      indexed: true,
      unique: true,
      searchable: true,
      show_in_list: true,
      default_expr: 'seq("MOD")',
    },
    {
      name: 'title',
      label: '名称',
      type: 'string',
      required: true,
      indexed: true,
      unique: false,
      searchable: true,
      show_in_list: true,
    },
  ],
  validations: [],
}
