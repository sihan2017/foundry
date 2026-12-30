-- +goose Up
ALTER TABLE sys_agent_model_profiles
    ADD COLUMN IF NOT EXISTS max_input_tokens INT;

-- +goose Down
ALTER TABLE sys_agent_model_profiles DROP COLUMN IF EXISTS max_input_tokens;
