-- +goose Up
CREATE TABLE IF NOT EXISTS sys_agent_sessions (
    id             TEXT        PRIMARY KEY,
    tenant_id      TEXT        NOT NULL,
    user_id        TEXT        NOT NULL,
    title          TEXT        NOT NULL DEFAULT '新对话',
    model_id       TEXT        NOT NULL DEFAULT '',
    execution_mode TEXT        NOT NULL DEFAULT 'plan',
    status         TEXT        NOT NULL DEFAULT 'idle',
    plan_json      JSONB       NOT NULL DEFAULT '[]'::jsonb,
    last_error     TEXT        NOT NULL DEFAULT '',
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_sessions_owner
    ON sys_agent_sessions (tenant_id, user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS sys_agent_messages (
    id                   TEXT        PRIMARY KEY,
    session_id           TEXT        NOT NULL REFERENCES sys_agent_sessions(id) ON DELETE CASCADE,
    tenant_id            TEXT        NOT NULL,
    seq                  INTEGER     NOT NULL,
    role                 TEXT        NOT NULL,
    content              TEXT        NOT NULL DEFAULT '',
    reasoning            TEXT        NOT NULL DEFAULT '',
    model_name           TEXT        NOT NULL DEFAULT '',
    fallback_used        BOOLEAN     NOT NULL DEFAULT FALSE,
    status               TEXT        NOT NULL DEFAULT 'done',
    images_json          JSONB       NOT NULL DEFAULT '[]'::jsonb,
    files_json           JSONB       NOT NULL DEFAULT '[]'::jsonb,
    tool_calls_json      JSONB       NOT NULL DEFAULT '[]'::jsonb,
    pending_actions_json JSONB       NOT NULL DEFAULT '[]'::jsonb,
    plan_json            JSONB       NOT NULL DEFAULT '[]'::jsonb,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_messages_session_seq
    ON sys_agent_messages (session_id, seq ASC);

CREATE TABLE IF NOT EXISTS sys_agent_pending_actions (
    id          TEXT        PRIMARY KEY,
    tenant_id   TEXT        NOT NULL,
    user_id     TEXT        NOT NULL,
    session_id  TEXT        NOT NULL REFERENCES sys_agent_sessions(id) ON DELETE CASCADE,
    message_id  TEXT        NOT NULL DEFAULT '',
    tool_name   TEXT        NOT NULL,
    title       TEXT        NOT NULL DEFAULT '',
    description TEXT        NOT NULL DEFAULT '',
    args_json   JSONB       NOT NULL DEFAULT '{}'::jsonb,
    status      TEXT        NOT NULL DEFAULT 'pending',
    result      TEXT        NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_pending_actions_session
    ON sys_agent_pending_actions (session_id, created_at ASC);

-- +goose Down
DROP TABLE IF EXISTS sys_agent_pending_actions;
DROP TABLE IF EXISTS sys_agent_messages;
DROP TABLE IF EXISTS sys_agent_sessions;
