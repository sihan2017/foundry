-- +goose Up
CREATE TABLE IF NOT EXISTS sys_agent_tool_policies (
    tenant_id       TEXT        NOT NULL,
    tool_name       TEXT        NOT NULL,
    require_confirm BOOLEAN     NOT NULL DEFAULT TRUE,
    updated_by      TEXT        NOT NULL DEFAULT '',
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, tool_name)
);

-- +goose Down
DROP TABLE IF EXISTS sys_agent_tool_policies;
