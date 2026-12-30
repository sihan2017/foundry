package internal_test

import (
	"os/exec"
	"strings"
	"testing"
)

func TestModuleLayeringBoundaries(t *testing.T) {
	cmd := exec.Command("go", "list", "-f", `{{.ImportPath}}=>{{join .Imports ","}}`, "./...")
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("go list failed: %v\n%s", err, out)
	}

	forbiddenInDomain := []string{
		"github.com/gin-gonic/",
		"gorm.io/",
		"github.com/jackc/pgx",
		"github.com/cloudwego/eino",
	}

	const modulesPrefix = "github.com/zhoujian/go-react-admin/server/internal/modules/"
	for _, line := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		if line == "" {
			continue
		}
		parts := strings.SplitN(line, "=>", 2)
		if len(parts) != 2 {
			continue
		}
		pkg := parts[0]
		if !strings.HasPrefix(pkg, modulesPrefix) {
			continue
		}
		imports := strings.Split(parts[1], ",")
		rel := strings.TrimPrefix(pkg, modulesPrefix)
		segs := strings.Split(rel, "/")
		if len(segs) < 2 {
			continue
		}
		mod, layer := segs[0], segs[1]

		if layer == "domain" {
			for _, imp := range imports {
				for _, bad := range forbiddenInDomain {
					if strings.HasPrefix(imp, bad) {
						t.Errorf("domain package %s must not import %s", pkg, imp)
					}
				}
			}
		}

		if layer == "application" {
			ownInfra := modulesPrefix + mod + "/infrastructure"
			for _, imp := range imports {
				if imp == ownInfra || strings.HasPrefix(imp, ownInfra+"/") {
					t.Errorf("application package %s must not import its own infrastructure package %s", pkg, imp)
				}
			}
		}
	}
}
