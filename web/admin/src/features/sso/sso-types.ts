export interface Connector {
  id: string
  code: string
  name: string
  type: string
  enabled: boolean
  auto_create_user: boolean
  sync_config_id: string
  default_role: string
  config: Record<string, string>
}

export interface DirectoryOption {
  id: string
  name: string
  enabled: boolean
}

export interface ConnectorFormState {
  id: string
  code: string
  name: string
  type: string
  enabled: boolean
  auto_create_user: boolean
  sync_config_id: string
  default_role: string
  issuer: string
  client_id: string
  client_secret: string
  auth_url: string
  token_url: string
  userinfo_url: string
  token_method: string
  userinfo_token_in: string
  userinfo_success_path: string
  userinfo_success_value: string
  claim_sub: string
  claim_username: string
  claim_name: string
  claim_email: string
  claim_external_id: string
  claim_phone: string
  claim_avatar_url: string
}

export const EMPTY_CONNECTOR_FORM: ConnectorFormState = {
  id: '',
  code: '',
  name: '',
  type: 'oidc',
  enabled: true,
  auto_create_user: false,
  sync_config_id: '',
  default_role: 'user',
  issuer: '',
  client_id: '',
  client_secret: '',
  auth_url: '',
  token_url: '',
  userinfo_url: '',
  token_method: 'POST',
  userinfo_token_in: 'header',
  userinfo_success_path: '',
  userinfo_success_value: '',
  claim_sub: '',
  claim_username: '',
  claim_name: '',
  claim_email: '',
  claim_external_id: '',
  claim_phone: '',
  claim_avatar_url: '',
}

export const CONNECTOR_PRESETS: Record<
  string,
  Partial<ConnectorFormState> & { type: string }
> = {
  oidc: { type: 'oidc' },
  wecom: {
    type: 'oauth2',
    auth_url: 'https://open.work.weixin.qq.com/wwopen/sso/qrConnect',
    token_url: 'https://qyapi.weixin.qq.com/cgi-bin/gettoken',
    userinfo_url: 'https://qyapi.weixin.qq.com/cgi-bin/user/getuserinfo',
    claim_sub: 'UserId',
  },
  dingtalk: {
    type: 'oauth2',
    auth_url: 'https://login.dingtalk.com/oauth2/auth',
    token_url: 'https://api.dingtalk.com/v1.0/oauth2/userAccessToken',
    userinfo_url: 'https://api.dingtalk.com/v1.0/contact/users/me',
    claim_sub: 'unionId',
  },
  feishu: {
    type: 'oauth2',
    auth_url: 'https://open.feishu.cn/open-apis/authen/v1/authorize',
    token_url: 'https://open.feishu.cn/open-apis/authen/v1/oidc/access_token',
    userinfo_url: 'https://open.feishu.cn/open-apis/authen/v1/user_info',
    claim_sub: 'sub',
  },
}

export function connectorToForm(c: Connector): ConnectorFormState {
  return {
    id: c.id,
    code: c.code,
    name: c.name,
    type: c.type,
    enabled: c.enabled,
    auto_create_user: c.auto_create_user,
    sync_config_id: c.sync_config_id || '',
    default_role: c.default_role,
    issuer: c.config?.issuer || '',
    client_id: c.config?.client_id || '',
    client_secret: '',
    auth_url: c.config?.auth_url || '',
    token_url: c.config?.token_url || '',
    userinfo_url: c.config?.userinfo_url || '',
    token_method: c.config?.token_method || 'POST',
    userinfo_token_in: c.config?.userinfo_token_in || 'header',
    userinfo_success_path: c.config?.userinfo_success_path || '',
    userinfo_success_value: c.config?.userinfo_success_value || '',
    claim_sub: c.config?.claim_sub || '',
    claim_username: c.config?.claim_username || '',
    claim_name: c.config?.claim_name || '',
    claim_email: c.config?.claim_email || '',
    claim_external_id: c.config?.claim_external_id || '',
    claim_phone: c.config?.claim_phone || '',
    claim_avatar_url: c.config?.claim_avatar_url || '',
  }
}

export function buildConnectorPayload(
  form: ConnectorFormState,
  canWriteSecret: boolean
) {
  let config: Record<string, string>
  if (form.type === 'oidc') {
    config = {
      issuer: form.issuer,
      client_id: form.client_id,
      client_secret: form.client_secret,
    }
  } else {
    config = {
      client_id: form.client_id,
      client_secret: form.client_secret,
      auth_url: form.auth_url,
      token_url: form.token_url,
      userinfo_url: form.userinfo_url,
    }
    if (form.token_method && form.token_method !== 'POST') {
      config.token_method = form.token_method
    }
    if (form.userinfo_token_in && form.userinfo_token_in !== 'header') {
      config.userinfo_token_in = form.userinfo_token_in
    }
    if (form.userinfo_success_path) {
      config.userinfo_success_path = form.userinfo_success_path
      config.userinfo_success_value = form.userinfo_success_value || '0'
    }
    const claims: Array<[keyof ConnectorFormState, string]> = [
      ['claim_sub', 'claim_sub'],
      ['claim_username', 'claim_username'],
      ['claim_name', 'claim_name'],
      ['claim_email', 'claim_email'],
      ['claim_external_id', 'claim_external_id'],
      ['claim_phone', 'claim_phone'],
      ['claim_avatar_url', 'claim_avatar_url'],
    ]
    for (const [key, cfgKey] of claims) {
      const v = form[key]
      if (typeof v === 'string' && v.trim()) config[cfgKey] = v.trim()
    }
  }
  if (form.claim_external_id.trim()) {
    config.claim_external_id = form.claim_external_id.trim()
  }
  if (!canWriteSecret || !form.client_secret.trim()) {
    delete config.client_secret
  }
  return {
    code: form.code.trim(),
    name: form.name.trim(),
    type: form.type,
    enabled: form.enabled,
    auto_create_user: form.auto_create_user,
    sync_config_id: form.sync_config_id,
    default_role: 'user',
    config,
  }
}
