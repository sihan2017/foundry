package migrate

import (
	"context"
	"fmt"
	"io/fs"
	"log/slog"
	"regexp"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"
	"github.com/riverqueue/river/rivermigrate"
	"github.com/zhoujian/go-react-admin/server/migrations"
)

const coreVersionTable = "goose_db_version"

var validVersionTable = regexp.MustCompile(`^[a-z][a-z0-9_]{1,62}$`)

// Source describes an extension-owned SQL migration set tracked in its own
// goose version table so extension schemas stay isolated from Foundry core.
type Source struct {
	FS        fs.FS
	Dir       string
	TableName string
}

// ValidateSource validates an extension migration source at the system boundary.
func ValidateSource(src Source) error {
	if src.FS == nil {
		return fmt.Errorf("migration source requires a non-nil filesystem")
	}
	table := strings.TrimSpace(src.TableName)
	if !validVersionTable.MatchString(table) {
		return fmt.Errorf("invalid migration version table %q: must match %s", src.TableName, validVersionTable.String())
	}
	if table == coreVersionTable {
		return fmt.Errorf("migration version table %q is reserved for Foundry core", coreVersionTable)
	}
	return nil
}

// Up runs core Foundry SQL migrations (goose) and River queue migrations.
func Up(ctx context.Context, pool *pgxpool.Pool) error {
	return UpWithSources(ctx, pool, nil)
}

// UpWithSources runs Foundry core migrations, River queue migrations, and any
// extension migration sources in order, each in its own goose version table.
func UpWithSources(ctx context.Context, pool *pgxpool.Pool, extra []Source) error {
	seenTables := map[string]bool{coreVersionTable: true}
	for _, src := range extra {
		if err := ValidateSource(src); err != nil {
			return err
		}
		table := strings.TrimSpace(src.TableName)
		if seenTables[table] {
			return fmt.Errorf("duplicate migration version table %q", table)
		}
		seenTables[table] = true
	}

	sqlDB := stdlib.OpenDBFromPool(pool)
	defer func() { _ = sqlDB.Close() }()

	coreProvider, err := goose.NewProvider(
		goose.DialectPostgres,
		sqlDB,
		migrations.Files,
		goose.WithTableName(coreVersionTable),
	)
	if err != nil {
		return fmt.Errorf("init core goose provider: %w", err)
	}
	if _, err := coreProvider.Up(ctx); err != nil {
		return fmt.Errorf("goose up: %w", err)
	}

	rm, err := rivermigrate.New(riverpgxv5.New(pool), &rivermigrate.Config{
		Logger: slog.Default(),
	})
	if err != nil {
		return fmt.Errorf("init rivermigrate: %w", err)
	}
	if _, err := rm.Migrate(ctx, rivermigrate.DirectionUp, nil); err != nil {
		return fmt.Errorf("river migrate up: %w", err)
	}

	for _, src := range extra {
		fsys := src.FS
		dir := strings.TrimSpace(src.Dir)
		if dir != "" && dir != "." {
			sub, err := fs.Sub(fsys, dir)
			if err != nil {
				return fmt.Errorf("open extension migrations dir %q: %w", dir, err)
			}
			fsys = sub
		}
		table := strings.TrimSpace(src.TableName)
		provider, err := goose.NewProvider(
			goose.DialectPostgres,
			sqlDB,
			fsys,
			goose.WithTableName(table),
		)
		if err != nil {
			return fmt.Errorf("init extension goose provider (%s): %w", table, err)
		}
		if _, err := provider.Up(ctx); err != nil {
			return fmt.Errorf("extension goose up (%s): %w", table, err)
		}
	}
	return nil
}
