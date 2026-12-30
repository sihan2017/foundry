package org

import authzdomain "github.com/zhoujian/go-react-admin/server/internal/modules/authz/domain"

func registerPageResources(reg *authzdomain.Registry) {
	reg.RegisterPageResources("menu:orgs", []authzdomain.PageEndpoint{
		{Key: "org.organization.list", Method: "GET", Path: "/orgs", Action: "org:org:read", ResourceType: "org.organization", Name: "组织列表"},
		{Key: "org.organization.tree", Method: "GET", Path: "/orgs/tree", Action: "org:org:read", ResourceType: "org.organization", Name: "组织树"},
		{Key: "org.position.list", Method: "GET", Path: "/positions", Action: "org:org:read", ResourceType: "org.position", Name: "岗位列表"},
		{Key: "org.position.create", Method: "POST", Path: "/positions", Action: "org:org:write", ResourceType: "org.position", Name: "新增岗位"},
		{Key: "org.position.update", Method: "PUT", Path: "/positions/:id", Action: "org:org:write", ResourceType: "org.position", Name: "编辑岗位"},
		{Key: "org.position.delete", Method: "DELETE", Path: "/positions/:id", Action: "org:org:write", ResourceType: "org.position", Name: "删除岗位"},
	},
		authzdomain.PageControl{Key: "orgs:manage", Name: "组织管理操作", TitleKey: "catalog.orgManage", Action: "org:org:write", Type: authzdomain.PermButton},
		authzdomain.PageControl{Key: "orgs:positions", Name: "岗位区块", TitleKey: "orgs.tabPositions", Action: "org:org:read", Type: authzdomain.PermBlock},
		authzdomain.PageControl{Key: "orgs:manage_positions", Name: "岗位管理操作", TitleKey: "catalog.positionManage", Action: "org:org:write", Type: authzdomain.PermButton},
	)
	for _, ep := range []struct {
		key, method, path, name string
	}{
		{"org.organization.create", "POST", "/api/v1/orgs", "新增组织"},
		{"org.organization.update", "PUT", "/api/v1/orgs/:id", "编辑组织"},
		{"org.organization.delete", "DELETE", "/api/v1/orgs/:id", "删除组织"},
	} {
		reg.RegisterEndpoint(authzdomain.Endpoint{
			Key:           ep.key,
			Method:        ep.method,
			Path:          ep.path,
			Action:        "org:org:write",
			ResourceType:  "org.organization",
			PreviewTarget: authzdomain.PreviewOrganization,
			ScopeManaged:  true,
		}, ep.name, "menu:orgs")
	}
}
