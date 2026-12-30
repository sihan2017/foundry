package host

import (
	"context"
	"io/fs"
	"time"

	agentdomain "github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	authzdomain "github.com/zhoujian/go-react-admin/server/internal/modules/authz/domain"
	"github.com/zhoujian/go-react-admin/server/internal/shared/apperr"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

// PrincipalKind identifies the type of authenticated caller.
type PrincipalKind string

const (
	PrincipalUser        PrincipalKind = "user"
	PrincipalService     PrincipalKind = "service"
	PrincipalAgent       PrincipalKind = "agent"
	PrincipalAPIKey      PrincipalKind = "api_key"
	PrincipalScopedToken PrincipalKind = "scoped_token"
)

// PrincipalConstraints captures caller restrictions enforced across boundaries.
type PrincipalConstraints struct {
	ExpiresAt        *time.Time
	AllowedIPs       []string
	AllowedResources []string
	MaxUses          int
	Extra            map[string]string
}

// Principal is the public, internal-free snapshot of an authenticated caller.
type Principal struct {
	Kind        PrincipalKind
	ID          string
	TenantID    string
	Username    string
	DisplayName string
	ClientID    string
	PrimaryOrg  string
	OrgIDs      []string
	Roles       []string
	Scopes      []string
	Actor       *Principal
	Constraints PrincipalConstraints
	TokenID     string
	SessionID   string
	Audience    []string
	SourceIP    string
}

// EffectiveTenant returns TenantID or "default".
func (p Principal) EffectiveTenant() string {
	if p.TenantID == "" {
		return "default"
	}
	return p.TenantID
}

// PrincipalFromContext extracts the authenticated Principal from ctx.
func PrincipalFromContext(ctx context.Context) (Principal, bool) {
	p, ok := principal.FromContext(ctx)
	if !ok {
		return Principal{}, false
	}
	return fromInternalPrincipal(p), true
}

// MustPrincipal returns the Principal stored on ctx or an anonymous zero value.
func MustPrincipal(ctx context.Context) Principal {
	p, _ := PrincipalFromContext(ctx)
	return p
}

// WithPrincipal attaches a public Principal to ctx (primarily for CLI, MCP, or tests).
func WithPrincipal(ctx context.Context, p Principal) context.Context {
	return principal.WithContext(ctx, toInternalPrincipal(p))
}

func fromInternalPrincipal(p principal.Principal) Principal {
	out := Principal{
		Kind:        PrincipalKind(p.Kind),
		ID:          p.ID,
		TenantID:    p.TenantID,
		Username:    p.Username,
		DisplayName: p.DisplayName,
		ClientID:    p.ClientID,
		PrimaryOrg:  p.PrimaryOrg,
		OrgIDs:      append([]string(nil), p.OrgIDs...),
		Roles:       append([]string(nil), p.Roles...),
		Scopes:      append([]string(nil), p.Scopes...),
		Constraints: PrincipalConstraints{
			ExpiresAt:        p.Constraints.ExpiresAt,
			AllowedIPs:       append([]string(nil), p.Constraints.AllowedIPs...),
			AllowedResources: append([]string(nil), p.Constraints.AllowedResources...),
			MaxUses:          p.Constraints.MaxUses,
			Extra:            cloneStringMap(p.Constraints.Extra),
		},
		TokenID:   p.TokenID,
		SessionID: p.SessionID,
		Audience:  append([]string(nil), p.Audience...),
		SourceIP:  p.SourceIP,
	}
	if p.Actor != nil {
		actor := fromInternalPrincipal(*p.Actor)
		out.Actor = &actor
	}
	return out
}

func toInternalPrincipal(p Principal) principal.Principal {
	out := principal.Principal{
		Kind:        principal.Kind(p.Kind),
		ID:          p.ID,
		TenantID:    p.TenantID,
		Username:    p.Username,
		DisplayName: p.DisplayName,
		ClientID:    p.ClientID,
		PrimaryOrg:  p.PrimaryOrg,
		OrgIDs:      append([]string(nil), p.OrgIDs...),
		Roles:       append([]string(nil), p.Roles...),
		Scopes:      append([]string(nil), p.Scopes...),
		Constraints: principal.Constraints{
			ExpiresAt:        p.Constraints.ExpiresAt,
			AllowedIPs:       append([]string(nil), p.Constraints.AllowedIPs...),
			AllowedResources: append([]string(nil), p.Constraints.AllowedResources...),
			MaxUses:          p.Constraints.MaxUses,
			Extra:            cloneStringMap(p.Constraints.Extra),
		},
		TokenID:   p.TokenID,
		SessionID: p.SessionID,
		Audience:  append([]string(nil), p.Audience...),
		SourceIP:  p.SourceIP,
	}
	if p.Actor != nil {
		actor := toInternalPrincipal(*p.Actor)
		out.Actor = &actor
	}
	return out
}

func cloneStringMap(in map[string]string) map[string]string {
	if len(in) == 0 {
		return nil
	}
	out := make(map[string]string, len(in))
	for k, v := range in {
		out[k] = v
	}
	return out
}

// AppConfig is a read-only snapshot of key Foundry host configuration values.
type AppConfig struct {
	Mode        string
	ServerAddr  string
	ServerMode  string
	CORSOrigins []string
	Issuer      string
	WebTitle    string
	EmbedWeb    bool
}

// MigrationSource declares an extension-owned SQL migration set tracked in its
// own goose version table (must not reuse Foundry's core goose_db_version).
type MigrationSource struct {
	FS        fs.FS
	Dir       string
	TableName string
}

// PermType mirrors Foundry's authorization catalog node categories.
type PermType string

const (
	PermMenu   PermType = PermType(authzdomain.PermMenu)
	PermAction PermType = PermType(authzdomain.PermAction)
	PermAPI    PermType = PermType(authzdomain.PermAPI)
	PermButton PermType = PermType(authzdomain.PermButton)
	PermBlock  PermType = PermType(authzdomain.PermBlock)
)

// DataScope mirrors Foundry's data scope options.
type DataScope string

const (
	ScopeAll            DataScope = DataScope(authzdomain.ScopeAll)
	ScopeOrgAndChildren DataScope = DataScope(authzdomain.ScopeOrgAndChildren)
	ScopeOrgOnly        DataScope = DataScope(authzdomain.ScopeOrgOnly)
	ScopeCustomOrgs     DataScope = DataScope(authzdomain.ScopeCustomOrgs)
	ScopeSelf           DataScope = DataScope(authzdomain.ScopeSelf)
)

// ResourceTypeDef declares an extension resource type in Foundry's authz catalog.
type ResourceTypeDef struct {
	Name          string
	DisplayName   string
	DisplayNameEn string
	Description   string
}

// PermissionDef declares a menu, action, or UI control permission.
type PermissionDef struct {
	Code            string
	Name            string
	NameEn          string
	Type            PermType
	ResourceType    string
	ParentCode      string
	MenuPath        string
	MenuIcon        string
	SortOrder       int
	Description     string
	TitleKey        string
	PageRequires    string
	PageRequiresAny []string
	ActionCode      string
	ScopeOptions    []DataScope
}

// PageEndpoint binds an HTTP endpoint to an extension menu page and action.
type PageEndpoint struct {
	Key          string
	Method       string
	Path         string
	Action       string
	ResourceType string
	Name         string
	NameEn       string
	SuperOnly    bool
}

// PageControl declares a button or content block on an extension menu page.
type PageControl struct {
	Key      string
	Name     string
	NameEn   string
	TitleKey string
	Action   string
	Type     PermType
}

// EndpointDef registers an explicit HTTP endpoint authorization rule.
type EndpointDef struct {
	Key          string
	Method       string
	Path         string
	Action       string
	ResourceType string
	ScopeManaged bool
	SuperOnly    bool
}

// StageTrace records one step of an authorization decision.
type StageTrace struct {
	Stage   string
	Passed  bool
	Message string
}

// Decision captures an explainable authorization verdict.
type Decision struct {
	Allowed            bool
	Reason             string
	MatchedRole        string
	MatchedRule        string
	EffectiveDataScope DataScope
	Trace              []StageTrace
}

// AuditEntry records a compliance audit event inside Foundry's audit log.
type AuditEntry struct {
	TenantID      string
	PrincipalKind PrincipalKind
	PrincipalID   string
	ActorID       string
	Action        string
	ResourceType  string
	ResourceID    string
	Method        string
	Path          string
	StatusCode    int
	IP            string
	RequestID     string
	Detail        map[string]any
}

// ToolRiskLevel governs whether an extension AI tool runs directly or requires confirmation.
type ToolRiskLevel string

const (
	ToolRiskRead    ToolRiskLevel = ToolRiskLevel(agentdomain.RiskRead)
	ToolRiskConfirm ToolRiskLevel = ToolRiskLevel(agentdomain.RiskConfirm)
)

// ToolPackMeta describes a progressively loaded domain pack for the built-in Agent.
type ToolPackMeta struct {
	ID          string
	Title       string
	Description string
}

// ParamSpec describes one JSON parameter accepted by an extension AI tool.
type ParamSpec struct {
	Type        string
	Description string
	Required    bool
	Enum        []string
}

// ToolDef registers a strongly-typed extension capability on Foundry's Agent.
type ToolDef struct {
	Name         string
	Title        string
	Description  string
	Category     string
	RiskLevel    ToolRiskLevel
	RequiredPerm string
	ResourceType string
	Parameters   map[string]ParamSpec
	Execute      func(ctx context.Context, p Principal, args map[string]any) (string, error)
}

// Error constructors map extension domain errors onto Foundry's unified JSON envelope.
func ErrUnauthorized(msg string) error    { return apperr.Unauthorized(msg) }
func ErrForbidden(msg string) error       { return apperr.Forbidden(msg) }
func ErrNotFound(msg string) error        { return apperr.NotFound(msg) }
func ErrConflict(msg string) error        { return apperr.Conflict(msg) }
func ErrValidation(msg string) error      { return apperr.Validation(msg) }
func ErrBadRequest(msg string) error      { return apperr.BadRequest(msg) }
func ErrTooManyRequests(msg string) error { return apperr.TooManyRequests(msg) }
func ErrInternal(msg string, err error) error {
	return apperr.Internal(msg, err)
}
