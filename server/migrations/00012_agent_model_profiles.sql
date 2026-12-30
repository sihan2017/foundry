-- +goose Up
CREATE TABLE IF NOT EXISTS sys_agent_model_profiles (
    id                    VARCHAR(36)  PRIMARY KEY,
    tenant_id             VARCHAR(64)  NOT NULL DEFAULT 'default',
    code                  VARCHAR(64)  NOT NULL,
    name                  VARCHAR(128) NOT NULL,
    description           TEXT         NOT NULL DEFAULT '',
    provider              VARCHAR(32)  NOT NULL DEFAULT 'openai',
    base_url              TEXT         NOT NULL DEFAULT '',
    api_key_enc           TEXT         NOT NULL DEFAULT '',
    api_key_mask          VARCHAR(64)  NOT NULL DEFAULT '',
    model                 VARCHAR(128) NOT NULL,
    by_azure              BOOLEAN      NOT NULL DEFAULT FALSE,
    api_version           VARCHAR(64)  NOT NULL DEFAULT '',
    enabled               BOOLEAN      NOT NULL DEFAULT TRUE,
    is_default            BOOLEAN      NOT NULL DEFAULT FALSE,
    priority              INT          NOT NULL DEFAULT 100,
    fallback_ids          JSONB        NOT NULL DEFAULT '[]'::jsonb,
    context_window        INT          NOT NULL DEFAULT 128000,
    max_history_messages  INT          NOT NULL DEFAULT 24,
    max_tokens            INT,
    max_completion_tokens INT,
    temperature           DOUBLE PRECISION,
    top_p                 DOUBLE PRECISION,
    presence_penalty      DOUBLE PRECISION,
    frequency_penalty     DOUBLE PRECISION,
    seed                  INT,
    timeout_seconds       INT          NOT NULL DEFAULT 60,
    reasoning_effort      VARCHAR(16)  NOT NULL DEFAULT '',
    stop_sequences        JSONB        NOT NULL DEFAULT '[]'::jsonb,
    extra_fields          JSONB        NOT NULL DEFAULT '{}'::jsonb,
    supports_vision       BOOLEAN      NOT NULL DEFAULT FALSE,
    supports_tools        BOOLEAN      NOT NULL DEFAULT TRUE,
    supports_reasoning    BOOLEAN      NOT NULL DEFAULT FALSE,
    image_detail          VARCHAR(16)  NOT NULL DEFAULT 'auto',
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_agent_model_profiles_tenant_code UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_agent_model_profiles_tenant_route
    ON sys_agent_model_profiles (tenant_id, enabled, is_default DESC, priority ASC);

-- +goose Down
DROP TABLE IF EXISTS sys_agent_model_profiles;
