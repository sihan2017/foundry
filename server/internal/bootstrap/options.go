package bootstrap

import (
	"context"
	"io/fs"

	"github.com/gin-gonic/gin"
	authzdomain "github.com/zhoujian/go-react-admin/server/internal/modules/authz/domain"
	"github.com/zhoujian/go-react-admin/server/internal/platform/migrate"
)

// Options configures host-level extension hooks invoked during NewAppWithOptions.
// External callers use pkg/host rather than importing internal/bootstrap directly.
type Options struct {
	DisableSampleSeed     bool
	Migrations            []migrate.Source
	WebFS                 fs.FS
	OnRegisterPermissions func(reg *authzdomain.Registry)
	OnInit                func(ctx context.Context, app *App) error
	OnRegisterRoutes      func(r *gin.Engine, api *gin.RouterGroup, authMW gin.HandlerFunc, app *App)
	OnClose               func(ctx context.Context)
}
