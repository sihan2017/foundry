-- +goose Up
-- Backfill data-scope rules for org:org:write so existing roles retain their
-- intended organization write scope after org write endpoints become ScopeManaged.
INSERT INTO authz_role_data_rules (tenant_id, role_id, resource_type, action_code, scope_kind, custom_org_ids)
SELECT r.tenant_id,
       r.id,
       'org.organization',
       'org:org:write',
       CASE WHEN r.data_scope = 'SELF' THEN 'ORG_ONLY' ELSE r.data_scope END,
       CASE WHEN r.data_scope = 'CUSTOM_ORGS' THEN r.custom_org_ids ELSE '[]'::jsonb END
FROM authz_roles r
JOIN authz_role_permissions p ON p.role_id = r.id AND p.permission_code = 'org:org:write'
WHERE r.data_scope IN ('ALL', 'ORG_ONLY', 'ORG_AND_CHILDREN', 'CUSTOM_ORGS', 'SELF')
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM authz_role_data_rules
WHERE resource_type = 'org.organization' AND action_code = 'org:org:write';
