package application

import (
	"context"

	authzapp "github.com/zhoujian/go-react-admin/server/internal/modules/authz/application"
	authz "github.com/zhoujian/go-react-admin/server/internal/modules/authz/domain"
	"github.com/zhoujian/go-react-admin/server/internal/modules/org/domain"
	"github.com/zhoujian/go-react-admin/server/internal/shared/apperr"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

const (
	OrgCreate = "org.organization.create"
	OrgUpdate = "org.organization.update"
	OrgDelete = "org.organization.delete"
)

// OrgAccessService enforces ScopeManaged AccessPlan checks for organization
// mutations so HTTP handlers and Agent tools share one authorization boundary.
type OrgAccessService struct {
	orgs  *OrgService
	authz *authzapp.AuthzService
}

func NewOrgAccessService(orgs *OrgService, az *authzapp.AuthzService) *OrgAccessService {
	return &OrgAccessService{orgs: orgs, authz: az}
}

func (s *OrgAccessService) write(ctx context.Context, p principal.Principal, endpoint string, fn func(context.Context, authz.AccessPlan) error) error {
	return s.authz.WithAuthorizationLock(ctx, p.EffectiveTenant(), true, func(tx context.Context, _ int64) error {
		session, err := s.authz.Session(tx, p)
		if err != nil {
			return err
		}
		plan, err := session.Plan(endpoint)
		if err != nil {
			return err
		}
		if !plan.Admitted {
			return apperr.Forbidden("endpoint permission required")
		}
		return fn(tx, plan)
	})
}

func (s *OrgAccessService) Create(ctx context.Context, p principal.Principal, in CreateOrgInput) (*domain.Organization, error) {
	var created *domain.Organization
	err := s.write(ctx, p, OrgCreate, func(tx context.Context, plan authz.AccessPlan) error {
		target := authz.Record{}
		if in.ParentID != nil && *in.ParentID != "" {
			target.OrgID = *in.ParentID
		}
		if !plan.Allows(target) {
			return apperr.Forbidden("target parent organization out of scope")
		}
		var err error
		created, err = s.orgs.CreateOrg(tx, in)
		return err
	})
	return created, err
}

func (s *OrgAccessService) Update(ctx context.Context, p principal.Principal, in UpdateOrgInput) (*domain.Organization, error) {
	var updated *domain.Organization
	err := s.write(ctx, p, OrgUpdate, func(tx context.Context, plan authz.AccessPlan) error {
		src := authz.Record{OrgID: in.ID}
		if in.MoveRoot {
			if !plan.AllowsTogether(src, authz.Record{}) {
				return apperr.Forbidden("organization move out of scope")
			}
		} else if in.ParentID != nil && *in.ParentID != "" {
			if !plan.AllowsTogether(src, authz.Record{OrgID: *in.ParentID}) {
				return apperr.Forbidden("organization move out of scope")
			}
		} else if !plan.Allows(src) {
			return apperr.Forbidden("organization out of scope")
		}
		var err error
		updated, err = s.orgs.UpdateOrg(tx, in)
		return err
	})
	return updated, err
}

func (s *OrgAccessService) Delete(ctx context.Context, p principal.Principal, tenantID, id string) error {
	return s.write(ctx, p, OrgDelete, func(tx context.Context, plan authz.AccessPlan) error {
		if !plan.Allows(authz.Record{OrgID: id}) {
			return apperr.Forbidden("organization out of scope")
		}
		return s.orgs.DeleteOrg(tx, tenantID, id)
	})
}
