-- +goose Up
CREATE TABLE IF NOT EXISTS ai_agents (
    id               VARCHAR(36)  PRIMARY KEY,
    tenant_id        VARCHAR(64)  NOT NULL DEFAULT 'default',
    code             VARCHAR(64)  NOT NULL,
    name             VARCHAR(128) NOT NULL,
    description      TEXT         NOT NULL DEFAULT '',
    system_prompt    TEXT         NOT NULL DEFAULT '',
    default_model_id VARCHAR(36),
    skill_codes      JSONB        NOT NULL DEFAULT '[]'::jsonb,
    tool_names       JSONB        NOT NULL DEFAULT '[]'::jsonb,
    enabled          BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ai_agents_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS ai_skills (
    id          VARCHAR(36)  PRIMARY KEY,
    tenant_id   VARCHAR(64)  NOT NULL DEFAULT 'default',
    code        VARCHAR(64)  NOT NULL,
    name        VARCHAR(128) NOT NULL,
    description TEXT         NOT NULL DEFAULT '',
    content_md  TEXT         NOT NULL DEFAULT '',
    enabled     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ai_skills_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS ai_mcp_servers (
    id                VARCHAR(36)  PRIMARY KEY,
    tenant_id         VARCHAR(64)  NOT NULL DEFAULT 'default',
    code              VARCHAR(64)  NOT NULL,
    name              VARCHAR(128) NOT NULL,
    endpoint_url      TEXT         NOT NULL,
    auth_type         VARCHAR(16)  NOT NULL DEFAULT 'none',
    auth_header       VARCHAR(128) NOT NULL DEFAULT '',
    secret_encrypted  TEXT         NOT NULL DEFAULT '',
    enabled           BOOLEAN      NOT NULL DEFAULT TRUE,
    last_sync_at      TIMESTAMPTZ,
    last_sync_status  VARCHAR(32)  NOT NULL DEFAULT '',
    last_sync_error   TEXT         NOT NULL DEFAULT '',
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ai_mcp_servers_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS ai_mcp_tools (
    id                VARCHAR(36)  PRIMARY KEY,
    tenant_id         VARCHAR(64)  NOT NULL DEFAULT 'default',
    server_id         VARCHAR(36)  NOT NULL REFERENCES ai_mcp_servers (id) ON DELETE CASCADE,
    qualified_name    VARCHAR(200) NOT NULL,
    tool_name         VARCHAR(128) NOT NULL,
    description       TEXT         NOT NULL DEFAULT '',
    input_schema_json JSONB        NOT NULL DEFAULT '{}'::jsonb,
    risk_level        VARCHAR(16)  NOT NULL DEFAULT 'read',
    enabled           BOOLEAN      NOT NULL DEFAULT TRUE,
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ai_mcp_tools_tenant_qualified UNIQUE (tenant_id, qualified_name)
);

CREATE INDEX IF NOT EXISTS idx_ai_mcp_tools_server ON ai_mcp_tools (tenant_id, server_id);

-- Built-in demo agent so AI configuration is populated out of the box (idempotent).
INSERT INTO ai_agents (
    id, tenant_id, code, name, description, system_prompt, skill_codes, tool_names, enabled
) VALUES (
    'a1000000-0000-0000-0000-000000000001',
    'default',
    'foundry-assistant',
    '铸灵默认助手',
    '内置演示智能体，可在「AI 配置 - Agent 定义」中按需修改提示词、技能与工具。',
    '你是 Foundry 平台的默认智能助手「铸灵」。请结合可用的技能与工具，专业、简洁、准确地协助用户完成任务。',
    '[]'::jsonb,
    '[]'::jsonb,
    TRUE
)
ON CONFLICT (tenant_id, code) DO NOTHING;

-- +goose Down
DROP TABLE IF EXISTS ai_mcp_tools;
DROP TABLE IF EXISTS ai_mcp_servers;
DROP TABLE IF EXISTS ai_skills;
DROP TABLE IF EXISTS ai_agents;
