package bootstrap

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	agentdomain "github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"github.com/zhoujian/go-react-admin/server/internal/modules/audit"
	authzapp "github.com/zhoujian/go-react-admin/server/internal/modules/authz/application"
	authzdomain "github.com/zhoujian/go-react-admin/server/internal/modules/authz/domain"
	iamapp "github.com/zhoujian/go-react-admin/server/internal/modules/iam/application"
	metadomain "github.com/zhoujian/go-react-admin/server/internal/modules/meta/domain"
	orgapp "github.com/zhoujian/go-react-admin/server/internal/modules/org/application"
	orgdomain "github.com/zhoujian/go-react-admin/server/internal/modules/org/domain"
	"github.com/zhoujian/go-react-admin/server/internal/shared/apperr"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

// RegisterAllPlatformAgentTools registers every Foundry platform capability as
// a strongly-typed AI tool (Single Source of Truth: struct tags -> JSON Schema
// + runtime validation). Accepts a nil *App when running deterministic catalog
// extraction (`cmd/toolgen`) without a live DB.
func RegisterAllPlatformAgentTools(reg *agentdomain.ToolRegistry, a *App) {
	var personnelSvc *orgapp.PersonnelService
	if a != nil && a.Orgs != nil && a.Authz != nil {
		personnelSvc = orgapp.NewPersonnelService(a.Orgs.Users, a.Authz.Service)
	}
	registerOrgTools(a, reg, personnelSvc)
	registerAuthzTools(a, reg)
	registerIAMTools(a, reg)
	registerOrgSyncTools(a, reg)
	registerMetaTools(a, reg)
	registerSystemTools(a, reg)
}

func registerBuiltinAgentTools(a *App) {
	if a == nil || a.Agent == nil {
		return
	}
	RegisterAllPlatformAgentTools(a.Agent.Service.Registry(), a)
}

type emptyToolInput struct{}

// ---------- 1. 组织与人员 (pack: org) ----------

type searchOrgsToolInput struct {
	Keyword string `json:"keyword" desc:"组织名称或编码关键字（可选）"`
	Depth   *int   `json:"depth" desc:"组织层级深度，0 为集团总部，最高 5（可选）"`
	Limit   int    `json:"limit" desc:"最多返回条数，默认 10，最大 25"`
}

type createOrgToolInput struct {
	Code        string `json:"code" required:"true" desc:"组织唯一编码，如 HC-AI-01"`
	Name        string `json:"name" required:"true" desc:"组织名称"`
	ParentID    string `json:"parent_id" desc:"上级组织 ID、编码或名称（可选，留空为根节点）"`
	OrgType     string `json:"org_type" enum:"group,division,company,center,department,section,team" desc:"组织类型：group / division / company / center / department / section / team（可选）"`
	Description string `json:"description" desc:"组织说明（可选）"`
	SortOrder   int    `json:"sort_order" desc:"同级排序号，数值越小越靠前（可选）"`
	LeaderID    string `json:"leader_id" desc:"组织负责人 ID、账号、工号或姓名（可选）"`
}

type updateOrgToolInput struct {
	ID          string  `json:"id" required:"true" desc:"组织 ID、编码或名称"`
	Name        string  `json:"name" desc:"新的组织名称（可选）"`
	OrgType     string  `json:"org_type" enum:"group,division,company,center,department,section,team" desc:"新的组织类型（可选）"`
	Description *string `json:"description" desc:"新的组织说明（可选）"`
	ParentID    string  `json:"parent_id" desc:"新的上级组织 ID、编码或名称（可选）"`
	SortOrder   *int    `json:"sort_order" desc:"新的排序号（可选）"`
	LeaderID    string  `json:"leader_id" desc:"新的组织负责人 ID、账号、工号或姓名（可选）"`
	Status      string  `json:"status" enum:"active,disabled" desc:"状态：active 或 disabled（可选）"`
}

type deleteOrgToolInput struct {
	ID string `json:"id" required:"true" desc:"待删除的组织 ID、编码或名称"`
}

type listPositionsToolInput struct {
	Keyword string `json:"keyword" desc:"岗位名称或编码关键字（可选）"`
}

type createPositionToolInput struct {
	Code        string `json:"code" required:"true" desc:"岗位编码"`
	Name        string `json:"name" required:"true" desc:"岗位名称"`
	Description string `json:"description" desc:"岗位说明（可选）"`
}

type searchUsersToolInput struct {
	Keyword         string `json:"keyword" desc:"员工姓名、工号或登录账号关键字（可选）"`
	OrgID           string `json:"org_id" desc:"按组织筛选，支持组织 ID、编码或名称（可选）"`
	IncludeChildren *bool  `json:"include_children" desc:"按组织筛选时是否包含下级组织，默认 true（可选）"`
	Gender          string `json:"gender" enum:"male,female,unknown" desc:"按性别筛选：male / female / unknown（可选）"`
	RoleCode        string `json:"role_code" desc:"按角色编码筛选，如 admin、user（可选）"`
	Status          string `json:"status" enum:"active,disabled" desc:"员工状态：active 或 disabled（可选）"`
	Source          string `json:"source" desc:"账号来源（可选）"`
	Limit           int    `json:"limit" desc:"最多返回条数，默认 10，最大 20"`
}

type userIDToolInput struct {
	UserID string `json:"user_id" required:"true" desc:"员工 ID、登录账号、工号或姓名"`
}

type createUserToolInput struct {
	Username     string `json:"username" required:"true" desc:"登录账号（唯一英文/数字标识）"`
	DisplayName  string `json:"display_name" required:"true" desc:"员工姓名"`
	PrimaryOrgID string `json:"primary_org_id" required:"true" desc:"主属组织 ID、编码或名称（必填）"`
	Code         string `json:"code" desc:"工号（可选，留空由系统自动生成）"`
	Gender       string `json:"gender" enum:"male,female,unknown" desc:"性别：male / female / unknown（可选）"`
	Email        string `json:"email" desc:"邮箱（可选）"`
	Phone        string `json:"phone" desc:"手机号（可选）"`
	Title        string `json:"title" desc:"职务（可选）"`
	PositionID   string `json:"position_id" desc:"标准岗位 ID、编码或名称（可选）"`
	AvatarURL    string `json:"avatar_url" desc:"头像地址（可选）"`
	Password     string `json:"password" desc:"初始密码（可选）"`
}

type updateUserToolInput struct {
	UserID      string `json:"user_id" required:"true" desc:"员工 ID、登录账号、工号或姓名"`
	Code        string `json:"code" desc:"新工号（可选）"`
	DisplayName string `json:"display_name" desc:"新姓名（可选）"`
	Gender      string `json:"gender" enum:"male,female,unknown" desc:"新性别：male / female / unknown（可选）"`
	Title       string `json:"title" desc:"新职务（可选）"`
	Email       string `json:"email" desc:"新邮箱（可选）"`
	Phone       string `json:"phone" desc:"新手机号（可选）"`
	AvatarURL   string `json:"avatar_url" desc:"新头像地址（可选）"`
}

type changeUserStatusToolInput struct {
	UserID string `json:"user_id" required:"true" desc:"员工 ID、登录账号、工号或姓名"`
	Status string `json:"status" required:"true" enum:"active,disabled" desc:"目标状态：active 或 disabled"`
}

type transferUserToolInput struct {
	UserID      string `json:"user_id" required:"true" desc:"员工 ID、登录账号、工号或姓名"`
	TargetOrgID string `json:"target_org_id" required:"true" desc:"目标组织 ID、编码或名称"`
}

func registerOrgTools(a *App, reg *agentdomain.ToolRegistry, personnelSvc *orgapp.PersonnelService) {
	var orgAccess *orgapp.OrgAccessService
	if a != nil && a.Orgs != nil && a.Authz != nil {
		orgAccess = orgapp.NewOrgAccessService(a.Orgs.Orgs, a.Authz.Service)
	}
	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "get_org_overview",
		Title:        "查询集团组织与人员概览",
		Description:  "获取当前租户下的组织总数、层级深度、各层级组织数量、员工总数与启用数、岗位数、角色数与来源分布。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "platform:overview:read",
		ResourceType: "platform.overview",
	}, func(ctx context.Context, p principal.Principal, _ emptyToolInput) (string, error) {
		tid := p.EffectiveTenant()
		var usersTotal, usersActive, orgsTotal, maxDepth, positionsTotal, rolesTotal, auditTotal int64
		_ = a.DB.Pool.QueryRow(ctx, `SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'active') FROM sys_users WHERE tenant_id = $1`, tid).Scan(&usersTotal, &usersActive)
		_ = a.DB.Pool.QueryRow(ctx, `SELECT COUNT(*), COALESCE(MAX(depth), 0) FROM sys_organizations WHERE tenant_id = $1`, tid).Scan(&orgsTotal, &maxDepth)
		_ = a.DB.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM sys_positions WHERE tenant_id = $1`, tid).Scan(&positionsTotal)
		_ = a.DB.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM authz_roles WHERE tenant_id = $1`, tid).Scan(&rolesTotal)
		_ = a.DB.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM sys_audit_logs WHERE tenant_id = $1`, tid).Scan(&auditTotal)

		var levelParts []string
		if rows, err := a.DB.Pool.Query(ctx, `SELECT depth, COUNT(*) FROM sys_organizations WHERE tenant_id = $1 GROUP BY depth ORDER BY depth`, tid); err == nil {
			defer rows.Close()
			for rows.Next() {
				var depth int
				var cnt int64
				if rows.Scan(&depth, &cnt) == nil {
					levelParts = append(levelParts, fmt.Sprintf("L%d: %d", depth, cnt))
				}
			}
		}

		var sourceParts []string
		if rows, err := a.DB.Pool.Query(ctx, `SELECT source, COUNT(*) FROM sys_users WHERE tenant_id = $1 GROUP BY source ORDER BY COUNT(*) DESC`, tid); err == nil {
			defer rows.Close()
			for rows.Next() {
				var src string
				var cnt int64
				if rows.Scan(&src, &cnt) == nil {
					sourceParts = append(sourceParts, fmt.Sprintf("%s: %d", src, cnt))
				}
			}
		}

		disabled := usersTotal - usersActive
		var b strings.Builder
		fmt.Fprintf(&b, "集团平台实时概览（租户：%s）：\n", tid)
		fmt.Fprintf(&b, "- 组织架构：%d 个组织节点，共 %d 级（%s）\n", orgsTotal, maxDepth+1, strings.Join(levelParts, " / "))
		fmt.Fprintf(&b, "- 人员规模：%d 名员工（启用 %d，停用 %d）\n", usersTotal, usersActive, disabled)
		if len(sourceParts) > 0 {
			fmt.Fprintf(&b, "- 人员来源：%s\n", strings.Join(sourceParts, " / "))
		}
		fmt.Fprintf(&b, "- 治理资产：%d 个标准岗位，%d 个权限角色，%d 条审计日志", positionsTotal, rolesTotal, auditTotal)
		return b.String(), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "search_organizations",
		Title:        "检索组织架构节点",
		Description:  "按关键字或层级深度（0~5）检索集团组织架构，返回组织 ID、编码、名称、层级、类型与状态。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "org:org:read",
		ResourceType: "org.organization",
	}, func(ctx context.Context, p principal.Principal, in searchOrgsToolInput) (string, error) {
		keyword := strings.ToLower(strings.TrimSpace(in.Keyword))
		limit := clampInt(defaultInt(in.Limit, 10), 1, 25)

		orgs, err := a.Orgs.Orgs.ListOrgs(ctx, p.EffectiveTenant())
		if err != nil {
			return "", err
		}

		var matched []orgdomain.Organization
		for _, o := range orgs {
			if in.Depth != nil && o.Depth != *in.Depth {
				continue
			}
			if keyword != "" && !strings.Contains(strings.ToLower(o.Name), keyword) && !strings.Contains(strings.ToLower(o.Code), keyword) {
				continue
			}
			matched = append(matched, o)
		}
		if len(matched) == 0 {
			return fmt.Sprintf("未找到匹配的组织节点（keyword=%q）。", keyword), nil
		}

		var b strings.Builder
		fmt.Fprintf(&b, "共匹配 %d 个组织节点（展示前 %d 条）：\n", len(matched), minInt(len(matched), limit))
		for i, o := range matched {
			if i >= limit {
				break
			}
			fmt.Fprintf(&b, "%d. [%s] %s（ID: %s · L%d · %s · %s）\n", i+1, o.Code, o.Name, o.ID, o.Depth, o.OrgType, o.Status)
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "create_organization",
		Title:        "新增组织架构节点",
		Description:  "在组织架构树中创建一个新的组织/部门节点。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "org:org:write",
		ResourceType: "org.organization",
	}, func(ctx context.Context, p principal.Principal, in createOrgToolInput) (string, error) {
		tid := p.EffectiveTenant()
		var parentID *string
		if rawParent := strings.TrimSpace(in.ParentID); rawParent != "" {
			resolved, err := resolveOrgID(ctx, a, tid, rawParent)
			if err != nil {
				return "", err
			}
			parentID = &resolved
		}
		var leaderID *string
		if rawLeader := strings.TrimSpace(in.LeaderID); rawLeader != "" {
			resolved, err := resolveUserID(ctx, a, tid, rawLeader)
			if err != nil {
				return "", err
			}
			leaderID = &resolved
		}
		created, err := orgAccess.Create(ctx, p, orgapp.CreateOrgInput{
			TenantID:    tid,
			ParentID:    parentID,
			Code:        strings.TrimSpace(in.Code),
			Name:        strings.TrimSpace(in.Name),
			OrgType:     strings.TrimSpace(in.OrgType),
			Description: strings.TrimSpace(in.Description),
			SortOrder:   in.SortOrder,
			LeaderID:    leaderID,
			Source:      orgdomain.SourceLocal,
		})
		if err != nil {
			return "", err
		}
		return fmt.Sprintf("已创建组织 **%s**\n\n| 字段 | 值 |\n| --- | --- |\n| 组织编码 | `%s` |\n| 组织名称 | %s |\n| 层级 | L%d |\n| 类型 | %s |\n| ID | `%s` |",
			created.Name, created.Code, created.Name, created.Depth, fallbackDash(created.OrgType), created.ID), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "update_organization",
		Title:        "修改组织节点信息",
		Description:  "修改指定组织的名称、类型、说明或启用/停用状态。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "org:org:write",
		ResourceType: "org.organization",
	}, func(ctx context.Context, p principal.Principal, in updateOrgToolInput) (string, error) {
		tid := p.EffectiveTenant()
		resolvedID, err := resolveOrgID(ctx, a, tid, strings.TrimSpace(in.ID))
		if err != nil {
			return "", err
		}
		req := orgapp.UpdateOrgInput{TenantID: tid, ID: resolvedID, Description: in.Description, SortOrder: in.SortOrder}
		if v := strings.TrimSpace(in.Name); v != "" {
			req.Name = &v
		}
		if v := strings.TrimSpace(in.OrgType); v != "" {
			req.OrgType = &v
		}
		if v := strings.TrimSpace(in.ParentID); v != "" {
			pid, err := resolveOrgID(ctx, a, tid, v)
			if err != nil {
				return "", err
			}
			req.ParentID = &pid
		}
		if v := strings.TrimSpace(in.LeaderID); v != "" {
			lid, err := resolveUserID(ctx, a, tid, v)
			if err != nil {
				return "", err
			}
			req.LeaderID = &lid
		}
		if v := strings.TrimSpace(in.Status); v != "" {
			st := orgdomain.Status(v)
			req.Status = &st
		}
		updated, err := orgAccess.Update(ctx, p, req)
		if err != nil {
			return "", err
		}
		return fmt.Sprintf("已更新组织「%s」（ID：%s，状态：%s）。", updated.Name, updated.ID, updated.Status), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "delete_organization",
		Title:        "删除组织节点",
		Description:  "删除指定的空组织节点（若存在下级组织或成员将拒绝删除）。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "org:org:write",
		ResourceType: "org.organization",
	}, func(ctx context.Context, p principal.Principal, in deleteOrgToolInput) (string, error) {
		tid := p.EffectiveTenant()
		id, err := resolveOrgID(ctx, a, tid, strings.TrimSpace(in.ID))
		if err != nil {
			return "", err
		}
		if err := orgAccess.Delete(ctx, p, tid, id); err != nil {
			return "", err
		}
		return fmt.Sprintf("已删除组织节点（ID：%s）。", id), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "list_positions",
		Title:        "查询标准岗位列表",
		Description:  "列出当前租户下的所有标准岗位及其编码与说明。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "org:org:read",
		ResourceType: "org.position",
	}, func(ctx context.Context, p principal.Principal, in listPositionsToolInput) (string, error) {
		items, err := a.Orgs.Orgs.ListPositions(ctx, p.EffectiveTenant())
		if err != nil {
			return "", err
		}
		kw := strings.ToLower(strings.TrimSpace(in.Keyword))
		var matched []orgdomain.Position
		for _, pos := range items {
			if kw != "" && !strings.Contains(strings.ToLower(pos.Name), kw) && !strings.Contains(strings.ToLower(pos.Code), kw) {
				continue
			}
			matched = append(matched, pos)
		}
		if len(matched) == 0 {
			return "未找到匹配的岗位。", nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "共 %d 个标准岗位：\n", len(matched))
		for i, pos := range matched {
			if i >= 25 {
				break
			}
			fmt.Fprintf(&b, "%d. [%s] %s（ID: %s · %s）\n", i+1, pos.Code, pos.Name, pos.ID, fallbackDash(pos.Description))
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "create_position",
		Title:        "新增标准岗位",
		Description:  "创建一个新的标准岗位定义。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "org:org:write",
		ResourceType: "org.position",
	}, func(ctx context.Context, p principal.Principal, in createPositionToolInput) (string, error) {
		pos, err := a.Orgs.Orgs.CreatePosition(ctx, p.EffectiveTenant(), strings.TrimSpace(in.Code), strings.TrimSpace(in.Name), strings.TrimSpace(in.Description))
		if err != nil {
			return "", err
		}
		return fmt.Sprintf("已创建岗位「%s」（编码：%s，ID：%s）。", pos.Name, pos.Code, pos.ID), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "search_users",
		Title:        "查询授权范围内的员工",
		Description:  "按姓名、工号、账号关键字或启用/停用状态查询当前用户有权查看的员工列表（自动遵守行级数据范围）。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "org:user:read",
		ResourceType: "org.user",
	}, func(ctx context.Context, p principal.Principal, in searchUsersToolInput) (string, error) {
		tid := p.EffectiveTenant()
		limit := clampInt(defaultInt(in.Limit, 10), 1, 20)
		filter := orgdomain.UserFilter{
			TenantID: tid,
			Keyword:  strings.TrimSpace(in.Keyword),
			Status:   strings.TrimSpace(in.Status),
			Source:   strings.TrimSpace(in.Source),
			Gender:   strings.TrimSpace(in.Gender),
			RoleCode: strings.TrimSpace(in.RoleCode),
			Offset:   0,
			Limit:    limit,
		}
		if rawOrg := strings.TrimSpace(in.OrgID); rawOrg != "" {
			oid, err := resolveOrgID(ctx, a, tid, rawOrg)
			if err != nil {
				return "", err
			}
			filter.RequestedOrgIDs = []string{oid}
			includeChildren := true
			if in.IncludeChildren != nil {
				includeChildren = *in.IncludeChildren
			}
			if includeChildren {
				if children, err := a.Orgs.Orgs.ListSubtreeIDs(ctx, tid, oid); err == nil {
					filter.RequestedOrgIDs = append(filter.RequestedOrgIDs, children...)
				}
			}
		}

		var users []orgdomain.User
		var total int64
		err := a.Authz.Service.WithAuthorizationLock(ctx, tid, false, func(tx context.Context, _ int64) error {
			session, err := a.Authz.Service.Session(tx, p)
			if err != nil {
				return err
			}
			plan, err := session.Plan(orgapp.PersonnelList)
			if err != nil {
				return err
			}
			if !plan.Admitted {
				return apperr.Forbidden("当前账号缺少人员列表访问权限")
			}
			users, total, err = personnelSvc.List(tx, filter, plan)
			return err
		})
		if err != nil {
			return "", err
		}
		if total == 0 {
			return "当前数据权限范围内未查询到符合条件的员工。", nil
		}

		orgNames := map[string]string{}
		if orgs, err := a.Orgs.Orgs.ListOrgs(ctx, tid); err == nil {
			for _, o := range orgs {
				orgNames[o.ID] = o.Name
			}
		}

		var b strings.Builder
		fmt.Fprintf(&b, "共匹配 %d 名员工（展示前 %d 名）：\n", total, len(users))
		for i, u := range users {
			orgLabel := "未分配组织"
			if u.PrimaryOrgID != nil {
				if name, ok := orgNames[*u.PrimaryOrgID]; ok {
					orgLabel = name
				}
			}
			fmt.Fprintf(&b, "%d. %s（ID: %s · 工号 %s · 账号 %s · %s · 所属：%s · 状态：%s）\n",
				i+1, u.DisplayName, u.ID, u.Code, u.Username, fallbackDash(u.Title), orgLabel, u.Status)
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "get_user_detail",
		Title:        "查看员工完整档案",
		Description:  "按员工 ID、账号、工号或姓名查询其详细信息、所属组织与已授予角色列表（严格遵循行级数据权限）。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "org:user:read",
		ResourceType: "org.user",
	}, func(ctx context.Context, p principal.Principal, in userIDToolInput) (string, error) {
		tid := p.EffectiveTenant()
		uid, err := resolveUserID(ctx, a, tid, strings.TrimSpace(in.UserID))
		if err != nil {
			return "", err
		}
		var u *orgdomain.User
		var roleNames []string
		canViewRoles := false
		err = a.Authz.Service.WithAuthorizationLock(ctx, tid, false, func(tx context.Context, _ int64) error {
			session, err := a.Authz.Service.Session(tx, p)
			if err != nil {
				return err
			}
			plan, err := session.Plan(orgapp.PersonnelDetail)
			if err != nil {
				return err
			}
			if !plan.Admitted {
				return apperr.Forbidden("当前账号缺少人员详情访问权限")
			}
			u, err = personnelSvc.Detail(tx, tid, uid, plan)
			if err != nil || u == nil {
				return err
			}
			if bindingPlan, bErr := session.Plan(authzapp.BindingListEndpoint); bErr == nil && bindingPlan.Admitted {
				canViewRoles = true
				if items, _, qErr := a.Authz.Service.SearchUserBindings(tx, p, authzdomain.BindingSearch{SubjectID: u.ID}, bindingPlan); qErr == nil {
					for _, r := range items {
						roleNames = append(roleNames, fmt.Sprintf("%s(%s)", r.Role.Name, r.Role.Code))
					}
				}
			}
			return nil
		})
		if err != nil {
			return "", err
		}
		if u == nil {
			return "未找到该员工或无权查看。", nil
		}
		roleSummary := "（无权查看角色）"
		if canViewRoles {
			roleSummary = fallbackDash(strings.Join(roleNames, "、"))
		}
		return fmt.Sprintf(
			"员工档案：\n- 姓名：%s（工号：%s，账号：%s）\n- 职务：%s | 状态：%s | 来源：%s\n- 邮箱：%s | 手机：%s\n- 已授权角色：%s",
			u.DisplayName, u.Code, u.Username,
			fallbackDash(u.Title), u.Status, u.Source,
			fallbackDash(u.Email), fallbackDash(u.Phone),
			roleSummary,
		), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "create_user",
		Title:        "新增员工账号",
		Description:  "在指定授权组织下创建一名新员工账号，必须提供登录账号、员工姓名与主属组织（支持组织 ID、编码或名称）。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "org:user:create",
		ResourceType: "org.user",
	}, func(ctx context.Context, p principal.Principal, in createUserToolInput) (string, error) {
		tid := p.EffectiveTenant()
		resolvedOrgID, err := resolveOrgID(ctx, a, tid, strings.TrimSpace(in.PrimaryOrgID))
		if err != nil {
			return "", err
		}
		orgID := &resolvedOrgID
		var posID *string
		if rawPos := strings.TrimSpace(in.PositionID); rawPos != "" {
			resolvedPos, err := resolvePositionID(ctx, a, tid, rawPos)
			if err != nil {
				return "", err
			}
			posID = &resolvedPos
		}
		createIn := orgapp.CreateUserInput{
			TenantID:     tid,
			Code:         strings.TrimSpace(in.Code),
			Username:     strings.TrimSpace(in.Username),
			DisplayName:  strings.TrimSpace(in.DisplayName),
			Gender:       orgdomain.Gender(strings.TrimSpace(in.Gender)),
			Email:        strings.TrimSpace(in.Email),
			Phone:        strings.TrimSpace(in.Phone),
			Title:        strings.TrimSpace(in.Title),
			AvatarURL:    strings.TrimSpace(in.AvatarURL),
			Password:     in.Password,
			PrimaryOrgID: orgID,
			PositionID:   posID,
			Source:       orgdomain.SourceLocal,
		}
		fields := orgapp.GovernedPersonnelFields(createIn.Email != "", createIn.Phone != "")
		u, err := personnelSvc.Create(ctx, p, createIn, fields)
		if err != nil {
			return "", err
		}
		orgLabel := "—"
		if u.PrimaryOrgID != nil {
			if o, err := a.Orgs.Orgs.FindOrganization(ctx, tid, *u.PrimaryOrgID); err == nil && o != nil {
				orgLabel = fmt.Sprintf("%s（%s）", o.Name, o.Code)
			}
		}
		return fmt.Sprintf(
			"已成功创建员工 **%s**：\n\n| 字段 | 值 |\n| --- | --- |\n| 姓名 | %s |\n| 登录账号 | `%s` |\n| 工号 | `%s` |\n| 所属组织 | %s |\n| 职务 | %s |\n| 邮箱 | %s |\n| 手机 | %s |\n| 状态 | %s |\n| 用户 ID | `%s` |",
			u.DisplayName,
			u.DisplayName, u.Username, u.Code, orgLabel,
			fallbackDash(u.Title), fallbackDash(u.Email), fallbackDash(u.Phone),
			u.Status, u.ID,
		), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "update_user",
		Title:        "修改员工资料",
		Description:  "修改指定员工的姓名、职务、邮箱或手机号。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "org:user:update",
		ResourceType: "org.user",
	}, func(ctx context.Context, p principal.Principal, in updateUserToolInput) (string, error) {
		tid := p.EffectiveTenant()
		uid, err := resolveUserID(ctx, a, tid, strings.TrimSpace(in.UserID))
		if err != nil {
			return "", err
		}
		req := orgapp.UpdateUserInput{TenantID: tid, ID: uid}
		if v := strings.TrimSpace(in.Code); v != "" {
			req.Code = &v
		}
		if v := strings.TrimSpace(in.DisplayName); v != "" {
			req.DisplayName = &v
		}
		if v := strings.TrimSpace(in.Gender); v != "" {
			g := orgdomain.Gender(v)
			req.Gender = &g
		}
		if v := strings.TrimSpace(in.Title); v != "" {
			req.Title = &v
		}
		if v := strings.TrimSpace(in.Email); v != "" {
			req.Email = &v
		}
		if v := strings.TrimSpace(in.Phone); v != "" {
			req.Phone = &v
		}
		if v := strings.TrimSpace(in.AvatarURL); v != "" {
			req.AvatarURL = &v
		}
		fields := orgapp.GovernedPersonnelFields(req.Email != nil, req.Phone != nil)
		if err := personnelSvc.Update(ctx, p, uid, req, fields); err != nil {
			return "", err
		}
		return fmt.Sprintf("已更新员工（ID：%s）的个人资料。", uid), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "change_user_status",
		Title:        "启用或停用员工账号",
		Description:  "修改指定员工账号的启用（active）或停用（disabled）状态。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "org:user:change_status",
		ResourceType: "org.user",
	}, func(ctx context.Context, p principal.Principal, in changeUserStatusToolInput) (string, error) {
		uid, err := resolveUserID(ctx, a, p.EffectiveTenant(), strings.TrimSpace(in.UserID))
		if err != nil {
			return "", err
		}
		st := orgdomain.Status(strings.TrimSpace(in.Status))
		res, err := personnelSvc.BatchStatus(ctx, p, []string{uid}, st)
		if err != nil {
			return "", err
		}
		return fmt.Sprintf("已将员工（ID：%s）状态更新为 %s（变更数：%d）。", uid, st, len(res.Updated)), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "transfer_user",
		Title:        "调动员工所属组织",
		Description:  "将指定员工的主属组织调动到目标组织节点。",
		Category:     "org",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "org:user:transfer",
		ResourceType: "org.user",
	}, func(ctx context.Context, p principal.Principal, in transferUserToolInput) (string, error) {
		tid := p.EffectiveTenant()
		uid, err := resolveUserID(ctx, a, tid, strings.TrimSpace(in.UserID))
		if err != nil {
			return "", err
		}
		oid, err := resolveOrgID(ctx, a, tid, strings.TrimSpace(in.TargetOrgID))
		if err != nil {
			return "", err
		}
		if err := personnelSvc.Transfer(ctx, p, uid, oid); err != nil {
			return "", err
		}
		return fmt.Sprintf("已将员工（ID：%s）调动至组织（ID：%s）。", uid, oid), nil
	})
}

// ---------- 2. 权限中心 (pack: authz) ----------

type simulatePermToolInput struct {
	Action       string `json:"action" required:"true" desc:"权限动作码，如 org:user:read、meta:model:write"`
	ResourceType string `json:"resource_type" desc:"资源类型，如 org.user、meta.model（可选）"`
}

type grantRoleToolInput struct {
	UserID          string `json:"user_id" required:"true" desc:"目标员工 ID、账号、工号或姓名"`
	RoleCode        string `json:"role_code" required:"true" desc:"角色编码，如 admin、user"`
	ScopeOrgID      string `json:"scope_org_id" desc:"限定授权生效的组织 ID、编码或名称（可选，留空表示租户级）"`
	IncludeChildren *bool  `json:"include_children" desc:"限定组织范围时是否包含下级组织，默认 true（可选）"`
	ExpiresAt       string `json:"expires_at" desc:"授权过期时间，RFC3339 格式如 2027-01-01T00:00:00Z（可选，留空永久有效）"`
}

type revokeRoleToolInput struct {
	BindingID string `json:"binding_id" required:"true" desc:"角色绑定记录 ID"`
}

func registerAuthzTools(a *App, reg *agentdomain.ToolRegistry) {
	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "list_roles",
		Title:        "查询系统角色列表",
		Description:  "列出当前租户下的所有权限角色、编码、说明及权限点数量。",
		Category:     "authz",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "authz:role:read",
		ResourceType: "authz.role",
	}, func(ctx context.Context, p principal.Principal, _ emptyToolInput) (string, error) {
		roles, err := a.Authz.Service.ListRoles(ctx, p.EffectiveTenant())
		if err != nil {
			return "", err
		}
		var b strings.Builder
		fmt.Fprintf(&b, "当前租户共 %d 个角色：\n", len(roles))
		for i, r := range roles {
			fmt.Fprintf(&b, "%d. %s（编码：%s · ID：%s · 内置：%v · 权限点：%d 个）\n",
				i+1, r.Name, r.Code, r.ID, r.IsBuiltin, len(r.Permissions))
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "list_user_roles",
		Title:        "查询员工已授予的角色",
		Description:  "查询指定员工当前拥有的全部角色授权记录及其绑定 ID 与数据范围。",
		Category:     "authz",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "authz:binding:read",
		ResourceType: "authz.binding",
	}, func(ctx context.Context, p principal.Principal, in userIDToolInput) (string, error) {
		tid := p.EffectiveTenant()
		uid, err := resolveUserID(ctx, a, tid, strings.TrimSpace(in.UserID))
		if err != nil {
			return "", err
		}
		var items []authzdomain.BindingWithRole
		err = a.Authz.Service.WithAuthorizationLock(ctx, tid, false, func(tx context.Context, _ int64) error {
			session, err := a.Authz.Service.Session(tx, p)
			if err != nil {
				return err
			}
			plan, err := session.Plan(authzapp.BindingListEndpoint)
			if err != nil {
				return err
			}
			if !plan.Admitted {
				return apperr.Forbidden("当前账号缺少角色绑定查看权限")
			}
			items, _, err = a.Authz.Service.SearchUserBindings(tx, p, authzdomain.BindingSearch{SubjectID: uid}, plan)
			return err
		})
		if err != nil {
			return "", err
		}
		if len(items) == 0 {
			return fmt.Sprintf("员工（ID：%s）当前暂无角色授权记录。", uid), nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "员工（ID：%s）的角色授权共 %d 条：\n", uid, len(items))
		for i, item := range items {
			fmt.Fprintf(&b, "%d. %s（%s · 绑定 ID：%s · 来源：%s）\n", i+1, item.Role.Name, item.Role.Code, item.Binding.ID, item.Binding.Source)
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "simulate_permission",
		Title:        "实时权限判定测算",
		Description:  "测算当前登录用户对指定动作码与资源类型是否具备访问权限及判定原因。",
		Category:     "authz",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "authz:simulate",
		ResourceType: "authz.simulator",
	}, func(ctx context.Context, p principal.Principal, in simulatePermToolInput) (string, error) {
		dec, err := a.Authz.Service.Check(ctx, p, strings.TrimSpace(in.Action), authzdomain.ResourceRef{
			Type: strings.TrimSpace(in.ResourceType),
		})
		if err != nil {
			return "", err
		}
		verdict := "拒绝 (DENY)"
		if dec.Allowed {
			verdict = "允许 (ALLOW)"
		}
		return fmt.Sprintf("权限测算结果：%s\n- 动作：%s\n- 说明：%s", verdict, in.Action, fallbackDash(dec.Reason)), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "grant_role_binding",
		Title:        "为员工授予角色",
		Description:  "将指定角色授予目标员工，可选限定组织范围。",
		Category:     "authz",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "authz:binding:grant",
		ResourceType: "authz.binding",
	}, func(ctx context.Context, p principal.Principal, in grantRoleToolInput) (string, error) {
		tid := p.EffectiveTenant()
		uid, err := resolveUserID(ctx, a, tid, strings.TrimSpace(in.UserID))
		if err != nil {
			return "", err
		}
		bindIn := authzapp.BindRoleInput{
			TenantID:        tid,
			SubjectKind:     principal.KindUser,
			SubjectID:       uid,
			RoleCode:        strings.TrimSpace(in.RoleCode),
			IncludeChildren: true,
			Source:          "agent",
			GrantedBy:       p.ID,
		}
		if in.IncludeChildren != nil {
			bindIn.IncludeChildren = *in.IncludeChildren
		}
		if rawScope := strings.TrimSpace(in.ScopeOrgID); rawScope != "" {
			oid, err := resolveOrgID(ctx, a, tid, rawScope)
			if err != nil {
				return "", err
			}
			bindIn.ScopeOrgID = &oid
		}
		if rawExp := strings.TrimSpace(in.ExpiresAt); rawExp != "" {
			ts, err := time.Parse(time.RFC3339, rawExp)
			if err != nil {
				return "", apperr.Validation("expires_at 须为 RFC3339 时间格式，例如 2027-01-01T00:00:00Z")
			}
			bindIn.ExpiresAt = &ts
		}
		if err := a.Authz.Service.RequireSuper(ctx, p, authzapp.BindingGrant); err != nil {
			return "", err
		}
		var b *authzdomain.RoleBinding
		err = a.Authz.Service.WithAuthorizationLock(ctx, tid, true, func(tx context.Context, _ int64) error {
			var err error
			b, err = a.Authz.Service.BindRole(tx, bindIn)
			return err
		})
		if err != nil {
			return "", err
		}
		return fmt.Sprintf("已为员工（ID：%s）授予角色 %s（绑定 ID：%s）。", uid, in.RoleCode, b.ID), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "revoke_role_binding",
		Title:        "撤销员工角色授权",
		Description:  "根据角色绑定 ID 撤销对应的角色授权。",
		Category:     "authz",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "authz:binding:revoke",
		ResourceType: "authz.binding",
	}, func(ctx context.Context, p principal.Principal, in revokeRoleToolInput) (string, error) {
		bid := strings.TrimSpace(in.BindingID)
		tid := p.EffectiveTenant()
		if err := a.Authz.Service.RequireSuper(ctx, p, authzapp.BindingRevoke); err != nil {
			return "", err
		}
		if err := a.Authz.Service.WithAuthorizationLock(ctx, tid, true, func(tx context.Context, _ int64) error {
			return a.Authz.Service.DeleteBinding(tx, tid, bid)
		}); err != nil {
			return "", err
		}
		return fmt.Sprintf("已撤销角色授权（绑定 ID：%s）。", bid), nil
	})
}

// ---------- 3. 身份与接入 (pack: iam) ----------

type createAPIKeyToolInput struct {
	Name       string   `json:"name" required:"true" desc:"密钥名称/用途说明"`
	Kind       string   `json:"kind" enum:"api_key,service" desc:"凭据类型：api_key 或 service（可选，默认 api_key）"`
	Scopes     []string `json:"scopes" desc:"权限作用域列表（可选）"`
	AllowedIPs []string `json:"allowed_ips" desc:"允许访问的来源 IP/CIDR 白名单列表（可选）"`
	RoleCodes  []string `json:"role_codes" desc:"为该凭据绑定的角色编码列表（可选）"`
	ExpiresAt  string   `json:"expires_at" desc:"过期时间，RFC3339 格式（可选，留空永不过期）"`
}

type idToolInput struct {
	ID string `json:"id" required:"true" desc:"目标记录 ID"`
}

func registerIAMTools(a *App, reg *agentdomain.ToolRegistry) {
	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "list_sso_connectors",
		Title:        "查询企业登录连接器",
		Description:  "列出当前租户已配置的企业单点登录（SSO）连接器及其启用状态。",
		Category:     "iam",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "iam:sso:read",
		ResourceType: "iam.sso",
	}, func(ctx context.Context, p principal.Principal, _ emptyToolInput) (string, error) {
		items, err := a.IAM.Service.ListSSOConnectors(ctx, p.EffectiveTenant())
		if err != nil {
			return "", err
		}
		if len(items) == 0 {
			return "当前尚未配置企业 SSO 连接器。", nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "共 %d 个企业登录连接器：\n", len(items))
		for i, c := range items {
			fmt.Fprintf(&b, "%d. %s（编码：%s · 类型：%s · 启用：%v）\n", i+1, c.Name, c.Code, c.Type, c.Enabled)
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "list_oauth_clients",
		Title:        "查询 OAuth 接入应用",
		Description:  "列出当前租户下注册的 OAuth 应用客户端 ID、名称与授权模式。",
		Category:     "iam",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "iam:sso:read",
		ResourceType: "iam.client",
	}, func(ctx context.Context, p principal.Principal, _ emptyToolInput) (string, error) {
		items, err := a.IAM.Service.ListOAuthClients(ctx, p.EffectiveTenant())
		if err != nil {
			return "", err
		}
		if len(items) == 0 {
			return "当前暂无已注册的 OAuth 接入应用。", nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "共 %d 个 OAuth 接入应用：\n", len(items))
		for i, c := range items {
			fmt.Fprintf(&b, "%d. %s（Client ID：%s · 授权模式：%s）\n", i+1, c.Name, c.ID, strings.Join(c.GrantTypes, ", "))
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "list_api_keys",
		Title:        "查询 API 访问密钥",
		Description:  "列出当前租户下已签发的 API Key / 服务账号凭据（不返回明文密钥）。",
		Category:     "iam",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "iam:apikey:read",
		ResourceType: "iam.api_key",
	}, func(ctx context.Context, p principal.Principal, _ emptyToolInput) (string, error) {
		items, err := a.IAM.Service.ListAPIKeys(ctx, p.EffectiveTenant())
		if err != nil {
			return "", err
		}
		if len(items) == 0 {
			return "当前尚未签发任何 API 访问密钥。", nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "共 %d 个访问凭据：\n", len(items))
		for i, k := range items {
			fmt.Fprintf(&b, "%d. %s（ID：%s · 前缀：%s · 类型：%s · 状态：%s）\n", i+1, k.Name, k.ID, k.KeyPrefix, k.Kind, k.Status)
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "create_api_key",
		Title:        "签发 API 访问密钥",
		Description:  "为自动化集成或外部服务签发一个新的 API 访问密钥。",
		Category:     "iam",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "iam:apikey:write",
		ResourceType: "iam.api_key",
	}, func(ctx context.Context, p principal.Principal, in createAPIKeyToolInput) (string, error) {
		owner := p.ID
		keyIn := iamapp.CreateAPIKeyInput{
			TenantID:   p.EffectiveTenant(),
			Name:       strings.TrimSpace(in.Name),
			Kind:       strings.TrimSpace(in.Kind),
			OwnerID:    &owner,
			Scopes:     in.Scopes,
			AllowedIPs: in.AllowedIPs,
			RoleCodes:  in.RoleCodes,
		}
		if rawExp := strings.TrimSpace(in.ExpiresAt); rawExp != "" {
			ts, err := time.Parse(time.RFC3339, rawExp)
			if err != nil {
				return "", apperr.Validation("expires_at 须为 RFC3339 时间格式")
			}
			keyIn.ExpiresAt = &ts
		}
		k, _, err := a.IAM.Service.CreateAPIKey(ctx, keyIn)
		if err != nil {
			return "", err
		}
		return fmt.Sprintf("已签发访问凭据「%s」（ID：%s，前缀：%s）。出于安全规范，明文密钥请前往「访问凭据」页面查看或重新签发。", k.Name, k.ID, k.KeyPrefix), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "revoke_api_key",
		Title:        "撤销 API 访问密钥",
		Description:  "立即吊销指定的 API 访问密钥，使其无法继续调用接口。",
		Category:     "iam",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "iam:apikey:write",
		ResourceType: "iam.api_key",
	}, func(ctx context.Context, p principal.Principal, in idToolInput) (string, error) {
		id := strings.TrimSpace(in.ID)
		if err := a.IAM.Service.RevokeAPIKey(ctx, p.EffectiveTenant(), id); err != nil {
			return "", err
		}
		return fmt.Sprintf("已撤销 API 访问密钥（ID：%s）。", id), nil
	})
}

// ---------- 4. 组织同步 (pack: orgsync) ----------

type listOrgSyncRunsToolInput struct {
	ConfigID string `json:"config_id" desc:"同步配置 ID（可选）"`
	Limit    int    `json:"limit" desc:"最多返回条数，默认 10"`
}

type triggerOrgSyncToolInput struct {
	ConfigID string `json:"config_id" required:"true" desc:"目标同步配置 ID"`
}

func registerOrgSyncTools(a *App, reg *agentdomain.ToolRegistry) {
	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "list_orgsync_configs",
		Title:        "查询组织同步配置",
		Description:  "列出当前租户已配置的外部组织主数据同步源及其调度状态。",
		Category:     "orgsync",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "orgsync:read",
		ResourceType: "orgsync.config",
	}, func(ctx context.Context, p principal.Principal, _ emptyToolInput) (string, error) {
		items, err := a.OrgSync.Service.ListConfigs(ctx, p.EffectiveTenant())
		if err != nil {
			return "", err
		}
		if len(items) == 0 {
			return "当前尚未配置任何组织同步数据源。", nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "共 %d 个组织同步配置：\n", len(items))
		for i, c := range items {
			fmt.Fprintf(&b, "%d. %s（ID：%s · 类型：%s · 启用：%v · Cron：%s）\n",
				i+1, c.Name, c.ID, c.SourceType, c.Enabled, fallbackDash(c.CronExpr))
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "list_orgsync_runs",
		Title:        "查询组织同步执行记录",
		Description:  "查看近期组织同步任务的执行状态、新增/更新/停用人数统计。",
		Category:     "orgsync",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "orgsync:read",
		ResourceType: "orgsync.run",
	}, func(ctx context.Context, p principal.Principal, in listOrgSyncRunsToolInput) (string, error) {
		limit := clampInt(defaultInt(in.Limit, 10), 1, 25)
		runs, err := a.OrgSync.Service.ListRuns(ctx, p.EffectiveTenant(), strings.TrimSpace(in.ConfigID), limit)
		if err != nil {
			return "", err
		}
		if len(runs) == 0 {
			return "暂无组织同步执行记录。", nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "近期组织同步记录共 %d 条：\n", len(runs))
		for i, r := range runs {
			fmt.Fprintf(&b, "%d. Run ID=%s · 状态=%s · 试运行=%v · 时间=%s\n",
				i+1, r.ID, r.Status, r.DryRun, r.StartedAt.Format("2006-01-02 15:04:05"))
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "trigger_orgsync",
		Title:        "触发组织主数据同步",
		Description:  "将指定组织同步配置提交至后台队列执行。",
		Category:     "orgsync",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "orgsync:run",
		ResourceType: "orgsync.run",
	}, func(ctx context.Context, p principal.Principal, in triggerOrgSyncToolInput) (string, error) {
		cid := strings.TrimSpace(in.ConfigID)
		jobID, err := a.OrgSync.Service.EnqueueAsyncRun(ctx, p.EffectiveTenant(), cid)
		if err != nil {
			return "", err
		}
		return fmt.Sprintf("已将组织同步任务（配置 ID：%s）提交至后台队列（任务 ID：%d）。", cid, jobID), nil
	})
}

// ---------- 5. 动态模型引擎 (pack: meta) ----------

type queryDynRecordsToolInput struct {
	Model   string `json:"model" required:"true" desc:"动态模型标识"`
	Keyword string `json:"keyword" desc:"搜索关键字（可选）"`
	Limit   int    `json:"limit" desc:"最多返回条数，默认 10，最大 20"`
}

type createDynRecordToolInput struct {
	Model string         `json:"model" required:"true" desc:"目标动态模型标识"`
	OrgID string         `json:"org_id" desc:"归属组织 ID、编码或名称（可选）"`
	Data  map[string]any `json:"data" required:"true" desc:"符合模型字段定义的业务记录 JSON 对象"`
}

type updateDynRecordToolInput struct {
	Model string         `json:"model" required:"true" desc:"目标动态模型标识"`
	ID    string         `json:"id" required:"true" desc:"记录 ID"`
	OrgID string         `json:"org_id" desc:"归属组织 ID、编码或名称（可选）"`
	Data  map[string]any `json:"data" required:"true" desc:"需更新的字段 JSON 对象"`
}

type deleteDynRecordToolInput struct {
	Model string `json:"model" required:"true" desc:"目标动态模型标识"`
	ID    string `json:"id" required:"true" desc:"待删除的记录 ID"`
}

func registerMetaTools(a *App, reg *agentdomain.ToolRegistry) {
	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:        "list_dyn_models",
		Title:       "查看已授权的业务台账模型",
		Description: "列出当前用户有权访问的已发布动态业务模型及其字段定义。",
		Category:    "meta",
		RiskLevel:   agentdomain.RiskRead,
	}, func(ctx context.Context, p principal.Principal, _ emptyToolInput) (string, error) {
		models, err := a.Meta.Service.ListLedgerModels(ctx, p)
		if err != nil {
			return "", err
		}
		if len(models) == 0 {
			return "当前账号暂无已授权的已发布业务台账模型。", nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "已授权的业务台账模型共 %d 个：\n", len(models))
		for i, m := range models {
			var fields []string
			for _, f := range m.Fields {
				req := ""
				if f.Required {
					req = "*"
				}
				fields = append(fields, fmt.Sprintf("%s(%s%s)", f.Name, f.Label, req))
			}
			fmt.Fprintf(&b, "%d. %s（标识：%s · 存储：%s）\n   字段：%s\n",
				i+1, m.DisplayName, m.Name, m.StorageStrategy, strings.Join(fields, "、"))
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:        "query_dyn_records",
		Title:       "查询业务台账记录",
		Description: "按模型标识与关键字检索当前用户有权查看的业务台账记录。",
		Category:    "meta",
		RiskLevel:   agentdomain.RiskRead,
	}, func(ctx context.Context, p principal.Principal, in queryDynRecordsToolInput) (string, error) {
		limit := clampInt(defaultInt(in.Limit, 10), 1, 20)
		items, total, def, err := a.Meta.Service.QueryRecords(ctx, p, strings.TrimSpace(in.Model), metadomain.RecordQuery{
			Keyword:  strings.TrimSpace(in.Keyword),
			Page:     1,
			PageSize: limit,
		})
		if err != nil {
			return "", err
		}
		if total == 0 {
			return fmt.Sprintf("台账「%s」在当前数据权限范围内暂无匹配记录。", def.DisplayName), nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "台账「%s」共匹配 %d 条记录（展示前 %d 条）：\n", def.DisplayName, total, len(items))
		for i, rec := range items {
			raw, _ := json.Marshal(rec.Data)
			fmt.Fprintf(&b, "%d. ID=%s · %s\n", i+1, rec.ID, string(raw))
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:        "create_dyn_record",
		Title:       "新增业务台账记录",
		Description: "在指定的已发布业务台账模型中新增一条业务记录。",
		Category:    "meta",
		RiskLevel:   agentdomain.RiskConfirm,
	}, func(ctx context.Context, p principal.Principal, in createDynRecordToolInput) (string, error) {
		var orgID *string
		if rawOrg := strings.TrimSpace(in.OrgID); rawOrg != "" {
			resolved, err := resolveOrgID(ctx, a, p.EffectiveTenant(), rawOrg)
			if err != nil {
				return "", err
			}
			orgID = &resolved
		}
		rec, err := a.Meta.Service.CreateRecord(ctx, p, strings.TrimSpace(in.Model), orgID, in.Data)
		if err != nil {
			return "", err
		}
		return fmt.Sprintf("已在台账「%s」成功创建记录（ID: %s）。", in.Model, rec.ID), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:        "update_dyn_record",
		Title:       "修改业务台账记录",
		Description: "更新指定业务台账中的已有记录字段。",
		Category:    "meta",
		RiskLevel:   agentdomain.RiskConfirm,
	}, func(ctx context.Context, p principal.Principal, in updateDynRecordToolInput) (string, error) {
		var orgID *string
		if rawOrg := strings.TrimSpace(in.OrgID); rawOrg != "" {
			resolved, err := resolveOrgID(ctx, a, p.EffectiveTenant(), rawOrg)
			if err != nil {
				return "", err
			}
			orgID = &resolved
		}
		rec, err := a.Meta.Service.UpdateRecord(ctx, p, strings.TrimSpace(in.Model), strings.TrimSpace(in.ID), orgID, in.Data)
		if err != nil {
			return "", err
		}
		return fmt.Sprintf("已更新台账「%s」的记录（ID: %s）。", in.Model, rec.ID), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:        "delete_dyn_record",
		Title:       "删除业务台账记录",
		Description: "删除指定业务台账中的一条记录。",
		Category:    "meta",
		RiskLevel:   agentdomain.RiskConfirm,
	}, func(ctx context.Context, p principal.Principal, in deleteDynRecordToolInput) (string, error) {
		if err := a.Meta.Service.DeleteRecord(ctx, p, strings.TrimSpace(in.Model), strings.TrimSpace(in.ID)); err != nil {
			return "", err
		}
		return fmt.Sprintf("已从台账「%s」删除记录（ID: %s）。", in.Model, in.ID), nil
	})
}

// ---------- 6. 系统运维 (pack: system) ----------

type queryAuditLogsToolInput struct {
	Keyword     string `json:"keyword" desc:"动作、路径或操作者关键字（可选）"`
	Method      string `json:"method" enum:"GET,POST,PUT,PATCH,DELETE" desc:"HTTP 方法：GET / POST / PUT / PATCH / DELETE（可选）"`
	StatusGroup string `json:"status_group" enum:"2xx,4xx,5xx" desc:"状态码分组：2xx / 4xx / 5xx（可选）"`
	Limit       int    `json:"limit" desc:"最多返回条数，默认 10，最大 25"`
}

type listJobsToolInput struct {
	State string `json:"state" enum:"available,running,completed,retryable,discarded,cancelled" desc:"任务状态筛选（可选）：available / running / completed / retryable / discarded / cancelled"`
	Limit int    `json:"limit" desc:"最多返回条数，默认 10，最大 25"`
}

type jobIDToolInput struct {
	JobID int64 `json:"job_id" required:"true" desc:"后台任务 ID"`
}

func registerSystemTools(a *App, reg *agentdomain.ToolRegistry) {
	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "query_audit_logs",
		Title:        "查询系统审计日志",
		Description:  "按关键字、HTTP 方法或状态码分组检索近期系统操作审计日志。",
		Category:     "system",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "audit:read",
		ResourceType: "audit.log",
	}, func(ctx context.Context, p principal.Principal, in queryAuditLogsToolInput) (string, error) {
		limit := clampInt(defaultInt(in.Limit, 10), 1, 25)
		items, total, err := a.Audit.List(ctx, audit.ListFilter{
			TenantID:    p.EffectiveTenant(),
			Keyword:     strings.TrimSpace(in.Keyword),
			Method:      strings.ToUpper(strings.TrimSpace(in.Method)),
			StatusGroup: strings.TrimSpace(in.StatusGroup),
			Page:        1,
			PageSize:    limit,
		})
		if err != nil {
			return "", err
		}
		if total == 0 {
			return "未查询到符合条件的审计日志。", nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "共匹配 %d 条审计日志（展示前 %d 条）：\n", total, len(items))
		for i, item := range items {
			fmt.Fprintf(&b, "%d. [%s] %s %s · 状态=%d · 时间=%s\n",
				i+1, item.Action, item.Method, item.Path, item.StatusCode, item.CreatedAt.Format("2006-01-02 15:04:05"))
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "list_jobs",
		Title:        "查询后台任务队列",
		Description:  "查询后台异步任务的执行状态（运行中、已完成、失败、等待重试等）。",
		Category:     "system",
		RiskLevel:    agentdomain.RiskRead,
		RequiredPerm: "audit:read",
		ResourceType: "audit.log",
	}, func(ctx context.Context, p principal.Principal, in listJobsToolInput) (string, error) {
		limit := clampInt(defaultInt(in.Limit, 10), 1, 25)
		items, total, err := a.Scheduler.ListJobs(ctx, p.EffectiveTenant(), strings.TrimSpace(in.State), "", 0, limit)
		if err != nil {
			return "", err
		}
		if total == 0 {
			return "当前队列暂无符合条件的后台任务。", nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "后台任务共 %d 条（展示前 %d 条）：\n", total, len(items))
		for i, j := range items {
			fmt.Fprintf(&b, "%d. Job #%d · %s · 状态=%s · 尝试=%d/%d\n", i+1, j.ID, j.Kind, j.State, j.Attempt, j.MaxAttempts)
		}
		return strings.TrimSpace(b.String()), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "retry_job",
		Title:        "重试后台任务",
		Description:  "重新调度执行一个失败或已取消的后台异步任务。",
		Category:     "system",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "orgsync:run",
		ResourceType: "orgsync.run",
	}, func(ctx context.Context, _ principal.Principal, in jobIDToolInput) (string, error) {
		if in.JobID <= 0 {
			return "", apperr.Validation("job_id 必须为正整数")
		}
		if err := a.Scheduler.RetryJob(ctx, in.JobID); err != nil {
			return "", err
		}
		return fmt.Sprintf("已触发后台任务 #%d 重试。", in.JobID), nil
	})

	agentdomain.RegisterTypedTool(reg, agentdomain.TypedToolMeta{
		Name:         "cancel_job",
		Title:        "取消后台任务",
		Description:  "取消正在排队或运行中的后台异步任务。",
		Category:     "system",
		RiskLevel:    agentdomain.RiskConfirm,
		RequiredPerm: "orgsync:run",
		ResourceType: "orgsync.run",
	}, func(ctx context.Context, _ principal.Principal, in jobIDToolInput) (string, error) {
		if in.JobID <= 0 {
			return "", apperr.Validation("job_id 必须为正整数")
		}
		if err := a.Scheduler.CancelJob(ctx, in.JobID); err != nil {
			return "", err
		}
		return fmt.Sprintf("已取消后台任务 #%d。", in.JobID), nil
	})
}

func defaultInt(v, def int) int {
	if v <= 0 {
		return def
	}
	return v
}

func clampInt(v, lo, hi int) int {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}

func fallbackDash(s string) string {
	if strings.TrimSpace(s) == "" {
		return "—"
	}
	return s
}

// resolveOrgID resolves an organization by UUID, code, or exact/partial name.
func resolveOrgID(ctx context.Context, a *App, tenantID, raw string) (string, error) {
	orgs, err := a.Orgs.Orgs.ListOrgs(ctx, tenantID)
	if err != nil {
		return "", err
	}
	lower := strings.ToLower(raw)
	for _, o := range orgs {
		if o.ID == raw || strings.EqualFold(o.Code, raw) || strings.EqualFold(o.Name, raw) {
			return o.ID, nil
		}
	}
	for _, o := range orgs {
		if strings.Contains(strings.ToLower(o.Name), lower) {
			return o.ID, nil
		}
	}
	return "", apperr.NotFound(fmt.Sprintf("未找到匹配的组织：%s", raw))
}

// resolvePositionID resolves a position by UUID, code, or exact/partial name.
func resolvePositionID(ctx context.Context, a *App, tenantID, raw string) (string, error) {
	items, err := a.Orgs.Orgs.ListPositions(ctx, tenantID)
	if err != nil {
		return "", err
	}
	lower := strings.ToLower(raw)
	for _, pos := range items {
		if pos.ID == raw || strings.EqualFold(pos.Code, raw) || strings.EqualFold(pos.Name, raw) {
			return pos.ID, nil
		}
	}
	for _, pos := range items {
		if strings.Contains(strings.ToLower(pos.Name), lower) {
			return pos.ID, nil
		}
	}
	return "", apperr.NotFound(fmt.Sprintf("未找到匹配的岗位：%s", raw))
}

// resolveUserID resolves a user by UUID, username, employee code, or exact display name.
func resolveUserID(ctx context.Context, a *App, tenantID, raw string) (string, error) {
	if u, err := a.Orgs.Users.GetByID(ctx, tenantID, raw); err == nil && u != nil {
		return u.ID, nil
	}
	if u, err := a.Orgs.Users.FindByUsername(ctx, tenantID, raw); err == nil && u != nil {
		return u.ID, nil
	}
	users, _, err := a.Orgs.Users.ListUsers(ctx, orgdomain.UserFilter{
		TenantID: tenantID,
		Keyword:  raw,
		Limit:    10,
	})
	if err != nil {
		return "", err
	}
	for _, u := range users {
		if strings.EqualFold(u.Code, raw) || strings.EqualFold(u.Username, raw) || strings.EqualFold(u.DisplayName, raw) {
			return u.ID, nil
		}
	}
	if len(users) == 1 {
		return users[0].ID, nil
	}
	return "", apperr.NotFound(fmt.Sprintf("未找到匹配的员工：%s", raw))
}
