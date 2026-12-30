-- +goose Up
CREATE TABLE IF NOT EXISTS sys_agent_providers (
    id              VARCHAR(36)  PRIMARY KEY,
    tenant_id       VARCHAR(64)  NOT NULL DEFAULT 'default',
    code            VARCHAR(64)  NOT NULL,
    name            VARCHAR(128) NOT NULL,
    description     TEXT         NOT NULL DEFAULT '',
    protocol        VARCHAR(32)  NOT NULL DEFAULT 'openai_compatible',
    base_url        TEXT         NOT NULL DEFAULT '',
    api_key_enc     TEXT         NOT NULL DEFAULT '',
    api_key_mask    VARCHAR(64)  NOT NULL DEFAULT '',
    by_azure        BOOLEAN      NOT NULL DEFAULT FALSE,
    api_version     VARCHAR(64)  NOT NULL DEFAULT '',
    timeout_seconds INT          NOT NULL DEFAULT 60,
    enabled         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_agent_providers_tenant_code UNIQUE (tenant_id, code)
);

ALTER TABLE sys_agent_model_profiles
    ADD COLUMN IF NOT EXISTS provider_id VARCHAR(36)
    REFERENCES sys_agent_providers(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_agent_model_profiles_provider
    ON sys_agent_model_profiles (tenant_id, provider_id);

-- +goose Down
DROP INDEX IF EXISTS idx_agent_model_profiles_provider;
ALTER TABLE sys_agent_model_profiles DROP COLUMN IF EXISTS provider_id;
DROP TABLE IF EXISTS sys_agent_providers;
