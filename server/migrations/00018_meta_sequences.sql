-- +goose Up
CREATE TABLE IF NOT EXISTS meta_sequences (
    tenant_id   VARCHAR(64) NOT NULL DEFAULT 'default',
    prefix      VARCHAR(64) NOT NULL,
    day_key     VARCHAR(16) NOT NULL,
    current_val BIGINT      NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, prefix, day_key)
);

-- +goose Down
DROP TABLE IF EXISTS meta_sequences;
