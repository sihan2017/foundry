package application

import (
	"context"
	"testing"

	orgapp "github.com/zhoujian/go-react-admin/server/internal/modules/org/application"
	orgdomain "github.com/zhoujian/go-react-admin/server/internal/modules/org/domain"
	"github.com/zhoujian/go-react-admin/server/internal/modules/orgsync/domain"
)

func TestTopoSortOrgs(t *testing.T) {
	orgs := []domain.SyncOrg{
		{ExternalID: "leaf", ParentExternalID: "mid", Name: "Leaf"},
		{ExternalID: "mid", ParentExternalID: "root", Name: "Mid"},
		{ExternalID: "root", Name: "Root"},
	}
	sorted := topoSortOrgs(orgs)
	if len(sorted) != 3 {
		t.Fatalf("expected 3 orgs, got %d", len(sorted))
	}
	if sorted[0].ExternalID != "root" || sorted[1].ExternalID != "mid" || sorted[2].ExternalID != "leaf" {
		t.Fatalf("unexpected order: %+v", sorted)
	}
}

type stubOrgRepo struct {
	orgdomain.OrgRepository
	orgs []orgdomain.Organization
}

func (r stubOrgRepo) ListAll(context.Context, string) ([]orgdomain.Organization, error) {
	return r.orgs, nil
}

type stubUserRepo struct {
	orgdomain.UserRepository
}

func (stubUserRepo) ListBySource(context.Context, string, orgdomain.Source) ([]orgdomain.User, error) {
	return nil, nil
}

func TestComputeDiff_EmptyOrgListTripsCircuitBreaker(t *testing.T) {
	svc := &OrgSyncService{
		orgs: orgapp.NewOrgService(stubOrgRepo{orgs: []orgdomain.Organization{
			{ID: "o1", ExternalID: "ext-1", Name: "Corp", Source: orgdomain.SourceSync, SyncConfigID: "cfg-1", Status: orgdomain.StatusActive},
			{ID: "o2", ExternalID: "ext-2", Name: "R&D", Source: orgdomain.SourceSync, SyncConfigID: "cfg-1", Status: orgdomain.StatusActive},
		}}, nil, nil, nil),
		users: orgapp.NewUserService(stubUserRepo{}, nil),
	}
	diff, err := svc.computeDiff(context.Background(), "default", "cfg-1", &domain.SyncSnapshot{FullSync: true}, 0.20)
	if err != nil {
		t.Fatalf("computeDiff failed: %v", err)
	}
	if !diff.ThresholdHit || diff.Orgs.Disable != 2 || diff.OrgDisabledRatio != 1 {
		t.Fatalf("expected org disable circuit breaker hit, got %+v", diff)
	}
}
