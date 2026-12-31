package host

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/zhoujian/go-react-admin/server/internal/bootstrap"
	agentdomain "github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"github.com/zhoujian/go-react-admin/server/internal/modules/audit"
	authzdomain "github.com/zhoujian/go-react-admin/server/internal/modules/authz/domain"
	authzhttp "github.com/zhoujian/go-react-admin/server/internal/modules/authz/interfaces/http"
	"github.com/zhoujian/go-react-admin/server/internal/platform/migrate"
	"github.com/zhoujian/go-react-admin/server/internal/platform/scheduler"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
	"github.com/zhoujian/go-react-admin/server/internal/shared/response"
	"github.com/zhoujian/go-react-admin/server/internal/shared/uow"
	"gorm.io/gorm"
)

// Extension plugs a downstream domain module into a single-binary Foundry host
// without modifying Foundry source files or importing internal packages.
type Extension struct {
	Name                string
	Migrations          []MigrationSource
	RegisterPermissions func(reg PermissionRegistry)
	Init                func(ctx context.Context, rt Runtime) error
	RegisterRoutes      func(routes RouteRegistrar)
	RegisterAgentTools  func(reg ToolRegistrar)
	Close               func(ctx context.Context) error
}

type options struct {
	extensions        []Extension
	disableSampleSeed bool
	webFS             fs.FS
	startScheduler    bool
}

// Option customizes host construction.
type Option func(*options)

// WithExtension appends a downstream extension to the Foundry host lifecycle.
func WithExtension(ext Extension) Option {
	return func(o *options) {
		o.extensions = append(o.extensions, ext)
	}
}

// WithMetaSampleSeedDisabled disables Meta's built-in sample enterprise model seed
// for downstream hosts (default false keeps Foundry's sample models).
func WithMetaSampleSeedDisabled(disabled bool) Option {
	return func(o *options) {
		o.disableSampleSeed = disabled
	}
}

// WithWebFS replaces Foundry's built-in embedded admin UI with a custom
// composite SPA filesystem (typically combining Foundry admin + extension UI).
func WithWebFS(fsys fs.FS) Option {
	return func(o *options) {
		o.webFS = fsys
	}
}

// WithStartScheduler controls whether Foundry's River background scheduler
// starts during New (defaults to true; pass false for CLI/one-shot tools).
func WithStartScheduler(start bool) Option {
	return func(o *options) {
		o.startScheduler = start
	}
}

// JobHandler executes a named River background task.
type JobHandler func(ctx context.Context, payload json.RawMessage) error

// JobScheduler exposes Foundry's PostgreSQL-backed River queue to extensions.
type JobScheduler interface {
	RegisterTask(name string, h JobHandler)
	AddPeriodic(interval time.Duration, taskName string, payload any) error
	Enqueue(ctx context.Context, taskName string, payload any) (int64, error)
	EnqueueUnique(ctx context.Context, taskName string, payload any) (int64, error)
}

// PermissionRegistry lets extensions register menus, actions, endpoints, and controls
// into Foundry's unified Authz catalog before startup role sync.
type PermissionRegistry interface {
	RegisterResourceType(defs ...ResourceTypeDef)
	RegisterPermission(defs ...PermissionDef)
	RegisterPageResources(menuCode string, endpoints []PageEndpoint, controls ...PageControl)
	RegisterEndpoint(e EndpointDef, name, parent string)
}

// ToolRegistrar lets extensions register custom tool packs and strongly-typed tools
// on Foundry's built-in Agent without importing internal agent packages.
type ToolRegistrar interface {
	RegisterPack(pack ToolPackMeta)
	RegisterTool(def ToolDef)
}

// Runtime provides controlled access to Foundry's shared infrastructure ports
// so extension adapters can wire their own pure-domain cores cleanly.
type Runtime interface {
	Config() AppConfig
	Logger() *slog.Logger
	Pool() *pgxpool.Pool
	DB() *gorm.DB
	DBFromContext(ctx context.Context) *gorm.DB
	WithinTx(ctx context.Context, fn func(txCtx context.Context) error) error
	AfterCommit(ctx context.Context, fn func(context.Context))
	CheckPermission(ctx context.Context, p Principal, action, resourceType, resourceID string) (Decision, error)
	RecordAudit(ctx context.Context, entry AuditEntry) error
	Scheduler() JobScheduler
	RequestID(ctx context.Context) string
}

// RouteRegistrar provides HTTP routing, authentication/authorization middleware,
// and unified response helpers for extensions.
type RouteRegistrar interface {
	Engine() *gin.Engine
	API() *gin.RouterGroup
	AuthMiddleware() gin.HandlerFunc
	RequirePerm(action, resourceType string) gin.HandlerFunc
	RequireSuper(action string) gin.HandlerFunc
	OK(c *gin.Context, data any)
	Created(c *gin.Context, data any)
	Fail(c *gin.Context, err error)
}

// Host owns a single-process Foundry application instance with registered extensions.
type Host struct {
	app     *bootstrap.App
	runtime *hostRuntime
}

// ValidateExtensions validates extension definitions at the host boundary.
func ValidateExtensions(exts []Extension) error {
	seenNames := make(map[string]bool, len(exts))
	seenTables := make(map[string]bool)
	for _, ext := range exts {
		name := strings.TrimSpace(ext.Name)
		if name == "" {
			return fmt.Errorf("host: extension name is required")
		}
		if seenNames[name] {
			return fmt.Errorf("host: duplicate extension name %q", name)
		}
		seenNames[name] = true
		for _, m := range ext.Migrations {
			src := migrate.Source{FS: m.FS, Dir: m.Dir, TableName: m.TableName}
			if err := migrate.ValidateSource(src); err != nil {
				return fmt.Errorf("host: extension %q: %w", name, err)
			}
			table := strings.TrimSpace(m.TableName)
			if seenTables[table] {
				return fmt.Errorf("host: extension %q: duplicate migration version table %q", name, table)
			}
			seenTables[table] = true
		}
	}
	return nil
}

// New initializes Foundry and all registered extensions inside one process.
func New(ctx context.Context, cfgPath string, opts ...Option) (*Host, error) {
	o := options{startScheduler: true}
	for _, opt := range opts {
		if opt != nil {
			opt(&o)
		}
	}
	if err := ValidateExtensions(o.extensions); err != nil {
		return nil, err
	}

	var migSources []migrate.Source
	for _, ext := range o.extensions {
		for _, m := range ext.Migrations {
			migSources = append(migSources, migrate.Source{
				FS:        m.FS,
				Dir:       m.Dir,
				TableName: m.TableName,
			})
		}
	}

	var rt *hostRuntime
	var initialized []Extension

	bootOpts := bootstrap.Options{
		DisableSampleSeed: o.disableSampleSeed,
		Migrations:        migSources,
		WebFS:             o.webFS,
		OnRegisterPermissions: func(reg *authzdomain.Registry) {
			adapter := &permRegistryAdapter{reg: reg}
			for _, ext := range o.extensions {
				if ext.RegisterPermissions != nil {
					ext.RegisterPermissions(adapter)
				}
			}
		},
		OnInit: func(initCtx context.Context, app *bootstrap.App) error {
			rt = &hostRuntime{app: app}
			var toolReg *toolRegistrarAdapter
			if app.Agent != nil {
				toolReg = &toolRegistrarAdapter{reg: app.Agent.Service.Registry()}
			}
			for _, ext := range o.extensions {
				if ext.Init != nil {
					if err := ext.Init(initCtx, rt); err != nil {
						return fmt.Errorf("extension %q init: %w", ext.Name, err)
					}
				}
				initialized = append(initialized, ext)
				if ext.RegisterAgentTools != nil && toolReg != nil {
					ext.RegisterAgentTools(toolReg)
				}
			}
			return nil
		},
		OnRegisterRoutes: func(r *gin.Engine, api *gin.RouterGroup, authMW gin.HandlerFunc, app *bootstrap.App) {
			reg := &routeRegistrarAdapter{
				engine: r,
				api:    api,
				authMW: authMW,
				app:    app,
			}
			for _, ext := range o.extensions {
				if ext.RegisterRoutes != nil {
					ext.RegisterRoutes(reg)
				}
			}
		},
		OnClose: func(closeCtx context.Context) {
			for i := len(initialized) - 1; i >= 0; i-- {
				ext := initialized[i]
				if ext.Close != nil {
					if err := ext.Close(closeCtx); err != nil {
						slog.Warn("host extension close failed", "extension", ext.Name, "error", err)
					}
				}
			}
		},
	}

	app, err := bootstrap.NewAppWithOptions(ctx, cfgPath, o.startScheduler, bootOpts)
	if err != nil {
		return nil, err
	}
	if rt == nil {
		rt = &hostRuntime{app: app}
	}
	return &Host{app: app, runtime: rt}, nil
}

// Engine returns the composed Gin HTTP handler.
func (h *Host) Engine() *gin.Engine {
	return h.app.Engine
}

// Runtime returns the shared host runtime facade.
func (h *Host) Runtime() Runtime {
	return h.runtime
}

// ListenAndServe runs the HTTP server until ctx is cancelled, then performs a
// graceful shutdown.
func (h *Host) ListenAndServe(ctx context.Context) error {
	cfg := h.runtime.Config()
	srv := &http.Server{
		Addr:              cfg.ServerAddr,
		Handler:           h.app.Engine,
		ReadHeaderTimeout: 10 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		h.app.Logger.Info("foundry host starting",
			"addr", cfg.ServerAddr,
			"mode", cfg.Mode,
			"embed_web", cfg.EmbedWeb,
		)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
			return
		}
		errCh <- nil
	}()

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
		shutCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutCtx)
		return <-errCh
	}
}

// Close releases extension resources, River scheduler, and database connections.
func (h *Host) Close(ctx context.Context) {
	if h == nil || h.app == nil {
		return
	}
	h.app.Close(ctx)
}

type hostRuntime struct {
	app *bootstrap.App
}

func (r *hostRuntime) Config() AppConfig {
	cfg := r.app.Config
	return AppConfig{
		Mode:        string(cfg.Mode),
		ServerAddr:  cfg.Server.Addr,
		ServerMode:  cfg.Server.Mode,
		CORSOrigins: append([]string(nil), cfg.Server.CORSOrigins...),
		Issuer:      cfg.Auth.Issuer,
		WebTitle:    cfg.Web.Title,
		EmbedWeb:    cfg.EmbedWeb(),
	}
}

func (r *hostRuntime) Logger() *slog.Logger { return r.app.Logger }
func (r *hostRuntime) Pool() *pgxpool.Pool  { return r.app.DB.Pool }
func (r *hostRuntime) DB() *gorm.DB         { return r.app.DB.GORM }

func (r *hostRuntime) DBFromContext(ctx context.Context) *gorm.DB {
	return uow.DBFromContext(ctx, r.app.DB.GORM)
}

func (r *hostRuntime) WithinTx(ctx context.Context, fn func(txCtx context.Context) error) error {
	return r.app.UoW.WithinTx(ctx, fn)
}

func (r *hostRuntime) AfterCommit(ctx context.Context, fn func(context.Context)) {
	uow.AfterCommit(ctx, fn)
}

func (r *hostRuntime) CheckPermission(ctx context.Context, p Principal, action, resourceType, resourceID string) (Decision, error) {
	dec, err := r.app.Authz.Service.Authorizer().Check(ctx, toInternalPrincipal(p), action, authzdomain.ResourceRef{
		Type: resourceType,
		ID:   resourceID,
	})
	if err != nil {
		return Decision{}, err
	}
	traces := make([]StageTrace, 0, len(dec.Trace))
	for _, tr := range dec.Trace {
		traces = append(traces, StageTrace{Stage: tr.Stage, Passed: tr.Passed, Message: tr.Message})
	}
	return Decision{
		Allowed:            dec.Allowed,
		Reason:             dec.Reason,
		MatchedRole:        dec.MatchedRole,
		MatchedRule:        dec.MatchedRule,
		EffectiveDataScope: DataScope(dec.EffectiveDataScope),
		Trace:              traces,
	}, nil
}

func (r *hostRuntime) RecordAudit(ctx context.Context, entry AuditEntry) error {
	reqID := entry.RequestID
	if reqID == "" {
		reqID = response.RequestIDFromContext(ctx)
	}
	status := entry.StatusCode
	if status == 0 {
		status = http.StatusOK
	}
	return r.app.Audit.Record(ctx, audit.AuditLog{
		TenantID:      entry.TenantID,
		PrincipalKind: string(entry.PrincipalKind),
		PrincipalID:   entry.PrincipalID,
		ActorID:       entry.ActorID,
		Action:        entry.Action,
		ResourceType:  entry.ResourceType,
		ResourceID:    entry.ResourceID,
		Method:        entry.Method,
		Path:          entry.Path,
		StatusCode:    status,
		IP:            entry.IP,
		RequestID:     reqID,
		Detail:        entry.Detail,
	})
}

func (r *hostRuntime) Scheduler() JobScheduler {
	return &schedulerAdapter{sched: r.app.Scheduler}
}

func (r *hostRuntime) RequestID(ctx context.Context) string {
	return response.RequestIDFromContext(ctx)
}

type schedulerAdapter struct {
	sched *scheduler.Scheduler
}

func (s *schedulerAdapter) RegisterTask(name string, h JobHandler) {
	s.sched.RegisterTask(name, func(ctx context.Context, payload json.RawMessage) error {
		return h(ctx, payload)
	})
}

func (s *schedulerAdapter) AddPeriodic(interval time.Duration, taskName string, payload any) error {
	return s.sched.AddPeriodic(interval, taskName, payload)
}

func (s *schedulerAdapter) Enqueue(ctx context.Context, taskName string, payload any) (int64, error) {
	return s.sched.Enqueue(ctx, taskName, payload)
}

func (s *schedulerAdapter) EnqueueUnique(ctx context.Context, taskName string, payload any) (int64, error) {
	return s.sched.EnqueueUnique(ctx, taskName, payload)
}

type permRegistryAdapter struct {
	reg *authzdomain.Registry
}

func (a *permRegistryAdapter) RegisterResourceType(defs ...ResourceTypeDef) {
	out := make([]authzdomain.ResourceTypeDef, 0, len(defs))
	for _, d := range defs {
		out = append(out, authzdomain.ResourceTypeDef{
			Name:          d.Name,
			DisplayName:   d.DisplayName,
			DisplayNameEn: d.DisplayNameEn,
			Description:   d.Description,
		})
	}
	a.reg.RegisterResourceType(out...)
}

func (a *permRegistryAdapter) RegisterPermission(defs ...PermissionDef) {
	out := make([]authzdomain.PermissionDef, 0, len(defs))
	for _, d := range defs {
		scopes := make([]authzdomain.DataScope, 0, len(d.ScopeOptions))
		for _, s := range d.ScopeOptions {
			scopes = append(scopes, authzdomain.DataScope(s))
		}
		out = append(out, authzdomain.PermissionDef{
			Code:            d.Code,
			Name:            d.Name,
			NameEn:          d.NameEn,
			Type:            authzdomain.PermType(d.Type),
			ResourceType:    d.ResourceType,
			ParentCode:      d.ParentCode,
			MenuPath:        d.MenuPath,
			MenuIcon:        d.MenuIcon,
			SortOrder:       d.SortOrder,
			Description:     d.Description,
			TitleKey:        d.TitleKey,
			PageRequires:    d.PageRequires,
			PageRequiresAny: append([]string(nil), d.PageRequiresAny...),
			ActionCode:      d.ActionCode,
			ScopeOptions:    scopes,
		})
	}
	a.reg.RegisterPermission(out...)
}

func (a *permRegistryAdapter) RegisterPageResources(menuCode string, endpoints []PageEndpoint, controls ...PageControl) {
	eps := make([]authzdomain.PageEndpoint, 0, len(endpoints))
	for _, e := range endpoints {
		eps = append(eps, authzdomain.PageEndpoint{
			Key:          e.Key,
			Method:       e.Method,
			Path:         e.Path,
			Action:       e.Action,
			ResourceType: e.ResourceType,
			Name:         e.Name,
			SuperOnly:    e.SuperOnly,
		})
	}
	ctrls := make([]authzdomain.PageControl, 0, len(controls))
	for _, c := range controls {
		ctrls = append(ctrls, authzdomain.PageControl{
			Key:      c.Key,
			Name:     c.Name,
			TitleKey: c.TitleKey,
			Action:   c.Action,
			Type:     authzdomain.PermType(c.Type),
		})
	}
	a.reg.RegisterPageResources(menuCode, eps, ctrls...)
}

func (a *permRegistryAdapter) RegisterEndpoint(e EndpointDef, name, parent string) {
	a.reg.RegisterEndpoint(authzdomain.Endpoint{
		Key:          e.Key,
		Method:       e.Method,
		Path:         e.Path,
		Action:       e.Action,
		ResourceType: e.ResourceType,
		ScopeManaged: e.ScopeManaged,
		SuperOnly:    e.SuperOnly,
	}, name, parent)
}

type routeRegistrarAdapter struct {
	engine *gin.Engine
	api    *gin.RouterGroup
	authMW gin.HandlerFunc
	app    *bootstrap.App
}

func (r *routeRegistrarAdapter) Engine() *gin.Engine             { return r.engine }
func (r *routeRegistrarAdapter) API() *gin.RouterGroup           { return r.api }
func (r *routeRegistrarAdapter) AuthMiddleware() gin.HandlerFunc { return r.authMW }

func (r *routeRegistrarAdapter) RequirePerm(action, resourceType string) gin.HandlerFunc {
	return authzhttp.RequirePerm(r.app.Authz.Service, action, resourceType)
}

func (r *routeRegistrarAdapter) RequireSuper(action string) gin.HandlerFunc {
	return authzhttp.RequireSuper(r.app.Authz.Service, action)
}

func (r *routeRegistrarAdapter) OK(c *gin.Context, data any)      { response.OK(c, data) }
func (r *routeRegistrarAdapter) Created(c *gin.Context, data any) { response.Created(c, data) }
func (r *routeRegistrarAdapter) Fail(c *gin.Context, err error)   { response.Fail(c, err) }

type toolRegistrarAdapter struct {
	reg *agentdomain.ToolRegistry
}

func (t *toolRegistrarAdapter) RegisterPack(pack ToolPackMeta) {
	t.reg.RegisterPack(agentdomain.ToolPackMeta{
		ID:          pack.ID,
		Title:       pack.Title,
		Description: pack.Description,
	})
}

func (t *toolRegistrarAdapter) RegisterTool(def ToolDef) {
	params := make(map[string]agentdomain.ParamSpec, len(def.Parameters))
	for k, v := range def.Parameters {
		params[k] = agentdomain.ParamSpec{
			Type:        v.Type,
			Description: v.Description,
			Required:    v.Required,
			Enum:        append([]string(nil), v.Enum...),
		}
	}
	execFn := def.Execute
	t.reg.Register(agentdomain.ToolDef{
		Name:         def.Name,
		Title:        def.Title,
		Description:  def.Description,
		Category:     def.Category,
		RiskLevel:    agentdomain.RiskLevel(def.RiskLevel),
		RequiredPerm: def.RequiredPerm,
		ResourceType: def.ResourceType,
		Parameters:   params,
		Execute: func(ctx context.Context, p principal.Principal, args map[string]any) (string, error) {
			if execFn == nil {
				return "", nil
			}
			return execFn(ctx, fromInternalPrincipal(p), args)
		},
	})
}
