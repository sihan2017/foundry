package main

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/zhoujian/go-react-admin/server/internal/bootstrap"
	authzapp "github.com/zhoujian/go-react-admin/server/internal/modules/authz/application"
	authzdomain "github.com/zhoujian/go-react-admin/server/internal/modules/authz/domain"
	orgdomain "github.com/zhoujian/go-react-admin/server/internal/modules/org/domain"
	"gorm.io/gorm/clause"
)

type scaleOrgRow struct {
	ID          string    `gorm:"column:id;primaryKey"`
	TenantID    string    `gorm:"column:tenant_id"`
	ParentID    *string   `gorm:"column:parent_id"`
	Code        string    `gorm:"column:code"`
	Name        string    `gorm:"column:name"`
	OrgType     string    `gorm:"column:org_type"`
	Description string    `gorm:"column:description"`
	Path        string    `gorm:"column:path"`
	Depth       int       `gorm:"column:depth"`
	SortOrder   int       `gorm:"column:sort_order"`
	Status      string    `gorm:"column:status"`
	LeaderID    *string   `gorm:"column:leader_id"`
	Source      string    `gorm:"column:source"`
	ExternalID  string    `gorm:"column:external_id"`
	Ext         []byte    `gorm:"column:ext;type:jsonb"`
	CreatedAt   time.Time `gorm:"column:created_at"`
	UpdatedAt   time.Time `gorm:"column:updated_at"`
}

func (scaleOrgRow) TableName() string { return "sys_organizations" }

type scalePosRow struct {
	ID          string    `gorm:"column:id;primaryKey"`
	TenantID    string    `gorm:"column:tenant_id"`
	Code        string    `gorm:"column:code"`
	Name        string    `gorm:"column:name"`
	Description string    `gorm:"column:description"`
	Status      string    `gorm:"column:status"`
	Source      string    `gorm:"column:source"`
	ExternalID  string    `gorm:"column:external_id"`
	CreatedAt   time.Time `gorm:"column:created_at"`
	UpdatedAt   time.Time `gorm:"column:updated_at"`
}

func (scalePosRow) TableName() string { return "sys_positions" }

type scaleUserRow struct {
	ID           string    `gorm:"column:id;primaryKey"`
	TenantID     string    `gorm:"column:tenant_id"`
	Code         string    `gorm:"column:code"`
	Username     string    `gorm:"column:username"`
	DisplayName  string    `gorm:"column:display_name"`
	Gender       string    `gorm:"column:gender"`
	Email        string    `gorm:"column:email"`
	Phone        string    `gorm:"column:phone"`
	Title        string    `gorm:"column:title"`
	AvatarURL    string    `gorm:"column:avatar_url"`
	PasswordHash string    `gorm:"column:password_hash"`
	Status       string    `gorm:"column:status"`
	PrimaryOrgID *string   `gorm:"column:primary_org_id"`
	Source       string    `gorm:"column:source"`
	ExternalID   string    `gorm:"column:external_id"`
	Ext          []byte    `gorm:"column:ext;type:jsonb"`
	CreatedAt    time.Time `gorm:"column:created_at"`
	UpdatedAt    time.Time `gorm:"column:updated_at"`
}

func (scaleUserRow) TableName() string { return "sys_users" }

type scaleMemRow struct {
	ID         string    `gorm:"column:id;primaryKey"`
	TenantID   string    `gorm:"column:tenant_id"`
	UserID     string    `gorm:"column:user_id"`
	OrgID      string    `gorm:"column:org_id"`
	PositionID *string   `gorm:"column:position_id"`
	IsPrimary  bool      `gorm:"column:is_primary"`
	IsLeader   bool      `gorm:"column:is_leader"`
	Source     string    `gorm:"column:source"`
	CreatedAt  time.Time `gorm:"column:created_at"`
}

func (scaleMemRow) TableName() string { return "sys_user_memberships" }

type scaleBindingRow struct {
	ID              string    `gorm:"column:id;primaryKey"`
	TenantID        string    `gorm:"column:tenant_id"`
	SubjectKind     string    `gorm:"column:subject_kind"`
	SubjectID       string    `gorm:"column:subject_id"`
	RoleID          string    `gorm:"column:role_id"`
	ScopeOrgID      *string   `gorm:"column:scope_org_id"`
	IncludeChildren bool      `gorm:"column:include_children"`
	CreatedAt       time.Time `gorm:"column:created_at"`
}

func (scaleBindingRow) TableName() string { return "authz_role_bindings" }

type orgMeta struct {
	row    *scaleOrgRow
	domain string // hq | biz | infra | lab
}

func seedScale(ctx context.Context, app *bootstrap.App) error {
	start := time.Now()
	db := app.DB.GORM

	var existingOrgs, existingUsers int64
	_ = app.DB.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM sys_organizations WHERE tenant_id='default' AND code LIKE 'HC-%'`).Scan(&existingOrgs)
	_ = app.DB.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM sys_users WHERE tenant_id='default'`).Scan(&existingUsers)

	if existingOrgs >= 500 && existingUsers >= 10000 {
		slog.Info("scale dataset already present, skipping", "orgs", existingOrgs, "users", existingUsers)
		return nil
	}

	now := time.Now().UTC()

	// 1. Seed 24 realistic Chinese enterprise positions
	posDefs := [][3]string{
		{"POS-CEO", "集团总裁", "负责集团战略规划、经营治理与重大决策"},
		{"POS-EVP", "集团副总裁", "分管核心事业群经营与重点业务突破"},
		{"POS-GM", "子公司总经理", "全面负责区域子公司或业务部经营指标"},
		{"POS-DIR", "中心总监", "负责研发、方案或交付中心整体运作"},
		{"POS-MGR", "科室经理", "负责专业科室团队建设、排期与质量"},
		{"POS-TL", "团队负责人", "负责一线小组迭代交付与人员辅导"},
		{"POS-ARCH", "首席架构师", "负责集团级核心技术架构与平台演进"},
		{"POS-SDE", "资深后端工程师", "负责核心业务系统与高并发服务端研发"},
		{"POS-FE", "资深前端工程师", "负责企业工作台与设计系统工程落地"},
		{"POS-DATA", "数据平台工程师", "负责数仓建设、指标口径与实时计算"},
		{"POS-AI", "算法研究员", "负责大模型应用、智能体与行业算法研发"},
		{"POS-QA", "质量效能工程师", "负责自动化测试、压测与发布门禁体系"},
		{"POS-SRE", "SRE 稳定性工程师", "负责云网集群、可观测性与应急演练"},
		{"POS-SEC", "安全合规工程师", "负责零信任架构、等保与数据安全治理"},
		{"POS-PM", "高级产品经理", "负责产品路线规划、需求建模与体验验收"},
		{"POS-SA", "资深解决方案架构师", "负责政企大客户咨询、架构与投标方案"},
		{"POS-IMP", "高级交付实施顾问", "负责客户现场部署、联调与上线保障"},
		{"POS-CSM", "大客户成功经理", "负责重点客户关系维护、续约与增购"},
		{"POS-BD", "区域销售总监", "负责区域市场拓展、商机推进与回款"},
		{"POS-HRBP", "高级人力资源伙伴", "负责组织发展、人才盘点与绩效激励"},
		{"POS-FIN", "财务共享专家", "负责资金核算、全面预算与业财分析"},
		{"POS-LEG", "企业法务顾问", "负责合同审查、知识产权与合规风控"},
		{"POS-STR", "战略规划经理", "负责行业研究、年度经营规划与投后管理"},
		{"POS-OPS", "平台运营专员", "负责业务流程运营、培训与生态支撑"},
	}
	posRows := make([]scalePosRow, 0, len(posDefs))
	for _, pd := range posDefs {
		posRows = append(posRows, scalePosRow{
			ID: uuid.NewString(), TenantID: "default", Code: pd[0], Name: pd[1], Description: pd[2],
			Status: "active", Source: "sync", CreatedAt: now, UpdatedAt: now,
		})
	}
	if err := db.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).Create(&posRows).Error; err != nil {
		return err
	}

	posByCode := make(map[string]string, len(posDefs))
	var savedPos []scalePosRow
	_ = db.WithContext(ctx).Where("tenant_id = ?", "default").Find(&savedPos).Error
	for _, p := range savedPos {
		posByCode[p.Code] = p.ID
	}

	// 2. Build exactly 500 Organizations across 6 levels (depth 0..5):
	// L0=1, L1=8, L2=32, L3=96, L4=192, L5=171 -> Total = 500
	orgs := make([]scaleOrgRow, 0, 500)
	orgDomainByID := make(map[string]string, 500)

	addOrg := func(parent *scaleOrgRow, code, name, orgType, desc, domain string, sort int) *scaleOrgRow {
		id := uuid.NewString()
		var parentID *string
		path := "/" + id + "/"
		depth := 0
		if parent != nil {
			pid := parent.ID
			parentID = &pid
			path = parent.Path + id + "/"
			depth = parent.Depth + 1
		}
		row := scaleOrgRow{
			ID: id, TenantID: "default", ParentID: parentID, Code: code, Name: name,
			OrgType: orgType, Description: desc, Path: path, Depth: depth, SortOrder: sort,
			Status: "active", Source: "sync", ExternalID: code, Ext: []byte("{}"),
			CreatedAt: now, UpdatedAt: now,
		}
		orgs = append(orgs, row)
		orgDomainByID[id] = domain
		return &orgs[len(orgs)-1]
	}

	type l2Spec struct {
		name string
		l3   [3]string
	}
	type l1Spec struct {
		code   string
		name   string
		domain string
		l2s    [4]l2Spec
	}

	blueprint := []l1Spec{
		{
			code: "HQ", name: "集团职能管理中心", domain: "hq",
			l2s: [4]l2Spec{
				{name: "集团战略与投资部", l3: [3]string{"战略规划中心", "产业投资中心", "经营分析中心"}},
				{name: "集团人力资源总部", l3: [3]string{"组织发展中心", "人才招聘与配置中心", "薪酬绩效与员工关系中心"}},
				{name: "集团财务共享中心", l3: [3]string{"会计核算与税务中心", "资金司库管理中心", "业财融合与预算中心"}},
				{name: "集团法务与合规审计部", l3: [3]string{"合规风控中心", "知识产权与法务中心", "内部审计监察中心"}},
			},
		},
		{
			code: "GOV", name: "政企数智事业群", domain: "biz",
			l2s: [4]l2Spec{
				{name: "华东政企区域公司", l3: [3]string{"华东行业研发中心", "华东解决方案中心", "华东交付运维中心"}},
				{name: "华北政企区域公司", l3: [3]string{"华北行业研发中心", "华北解决方案中心", "华北交付运维中心"}},
				{name: "华南政企区域公司", l3: [3]string{"华南行业研发中心", "华南解决方案中心", "华南交付运维中心"}},
				{name: "中西部政企区域公司", l3: [3]string{"中西部行业研发中心", "中西部解决方案中心", "中西部交付运维中心"}},
			},
		},
		{
			code: "FIN", name: "金融科技事业群", domain: "biz",
			l2s: [4]l2Spec{
				{name: "国有大行业务部", l3: [3]string{"核心银行研发中心", "大行咨询方案中心", "大行现场交付中心"}},
				{name: "股份与城商行业务部", l3: [3]string{"数字金融研发中心", "城商行方案中心", "区域银行交付中心"}},
				{name: "证券与资管科技部", l3: [3]string{"低延迟交易研发中心", "投研风控产品中心", "券商客户成功中心"}},
				{name: "保险科技业务部", l3: [3]string{"保险核心系统中心", "理赔数智化方案中心", "保险交付保障中心"}},
			},
		},
		{
			code: "IND", name: "工业互联与智能制造事业群", domain: "biz",
			l2s: [4]l2Spec{
				{name: "汽车与新能源制造部", l3: [3]string{"车企制造研发中心", "智能工厂方案中心", "整车产线交付中心"}},
				{name: "高端装备制造部", l3: [3]string{"工业软件研发中心", "装备数智方案中心", "装备客户交付中心"}},
				{name: "能源电力数智部", l3: [3]string{"电网调度研发中心", "双碳能源方案中心", "能源场站交付中心"}},
				{name: "轨道交通自动化部", l3: [3]string{"城轨信号研发中心", "智慧交通方案中心", "轨交工程交付中心"}},
			},
		},
		{
			code: "CLD", name: "云网基础设施事业群", domain: "infra",
			l2s: [4]l2Spec{
				{name: "基础云平台部", l3: [3]string{"计算虚拟化研发中心", "容器与调度平台中心", "云平台稳定性中心"}},
				{name: "分布式数据与存储部", l3: [3]string{"分布式数据库研发中心", "对象与块存储中心", "数据迁移与运维中心"}},
				{name: "云网融合与边缘计算部", l3: [3]string{"软件定义网络研发中心", "边缘节点架构中心", "骨干网运维保障中心"}},
				{name: "网络安全与零信任部", l3: [3]string{"身份与零信任研发中心", "安全攻防与威胁情报中心", "安全合规交付中心"}},
			},
		},
		{
			code: "ECO", name: "消费者与生态运营事业群", domain: "biz",
			l2s: [4]l2Spec{
				{name: "新零售数字化业务部", l3: [3]string{"全渠道中台研发中心", "零售增长咨询中心", "连锁门店交付中心"}},
				{name: "智慧园区与商旅部", l3: [3]string{"园区物联网研发中心", "商旅费控产品中心", "园区运营服务中心"}},
				{name: "开发者与伙伴生态部", l3: [3]string{"开放平台工程中心", "伙伴赋能与认证中心", "生态联合方案中心"}},
				{name: "集团数字化营销中心", l3: [3]string{"客户洞察数据中心", "品牌与内容运营中心", "商机转化增长中心"}},
			},
		},
		{
			code: "INT", name: "国际业务与海外交付事业群", domain: "biz",
			l2s: [4]l2Spec{
				{name: "亚太区业务总部", l3: [3]string{"新加坡研发与适配中心", "东南亚行业方案中心", "亚太区域交付中心"}},
				{name: "欧洲区业务总部", l3: [3]string{"欧洲合规产品研发中心", "欧洲企业咨询中心", "欧洲本地化交付中心"}},
				{name: "中东与非洲区业务部", l3: [3]string{"中东云网方案中心", "区域重点项目交付中心", "中东客户服务中心"}},
				{name: "海外交付与供应链中心", l3: [3]string{"全球远程交付中心", "跨境供应链管理中心", "海外技术支持中心"}},
			},
		},
		{
			code: "LAB", name: "集团中央研究院", domain: "lab",
			l2s: [4]l2Spec{
				{name: "人工智能与大模型研究院", l3: [3]string{"基础模型算法中心", "企业智能体工程中心", "模型评测与安全中心"}},
				{name: "基础软件工程实验室", l3: [3]string{"编译与运行时实验室", "高可靠分布式实验室", "工程效能与工具链中心"}},
				{name: "数据要素与隐私计算院", l3: [3]string{"联邦学习研发中心", "数据资产治理中心", "行业知识图谱中心"}},
				{name: "前沿架构与标准委员会", l3: [3]string{"企业架构治理中心", "开源生态与标准中心", "技术洞察与专利中心"}},
			},
		},
	}

	l4PairsByDomain := map[string][][2]string{
		"hq": {
			{"制度规划科", "专项推进科"},
			{"共享执行科", "数据分析科"},
			{"业务支持科", "风险复核科"},
		},
		"biz": {
			{"核心应用科", "集成扩展科"},
			{"行业架构科", "售前方案科"},
			{"项目实施科", "运维保障科"},
		},
		"infra": {
			{"内核研发科", "控制面工程科"},
			{"性能调优科", "高可用架构科"},
			{"自动化运维科", "容量与成本科"},
		},
		"lab": {
			{"前沿探索科", "原型验证科"},
			{"平台转化科", "标准与评测科"},
			{"开源共建科", "论文与专利科"},
		},
	}

	l5TeamsByDomain := map[string][]string{
		"hq":    {"流程优化小组", "数据核算小组", "专项督办小组", "合规审查小组", "制度宣贯小组", "经营分析小组"},
		"biz":   {"后端服务研发组", "前端体验工程组", "大客户驻场交付组", "行业方案攻坚组", "集成联调保障组", "质量门禁测试组"},
		"infra": {"核心引擎开发组", "集群调度研发组", "SRE 值守保障组", "混沌与压测小组", "零信任策略小组", "可观测性工程组"},
		"lab":   {"预训练与推理组", "Agent 编排实验组", "评测基准构建组", "内核性能攻坚组", "知识图谱算法组", "隐私计算工程组"},
	}

	if existingOrgs < 500 {
		root := addOrg(nil, "HC-GRP", "华辰控股集团有限公司", "group", "集团总部（L0 集团级）", "hq", 1)

		var l4Metas []orgMeta
		l2Seq, l3Seq, l4Seq := 1, 1, 1

		for i, b := range blueprint {
			l1 := addOrg(root, fmt.Sprintf("HC-%s", b.code), b.name, "division", "一级事业群 / 集团职能中心（L1）", b.domain, i+1)

			for j, s2 := range b.l2s {
				l2 := addOrg(l1, fmt.Sprintf("HC-%s-C%02d", b.code, l2Seq), s2.name, "company", "二级子公司 / 总部部门（L2）", b.domain, j+1)
				l2Seq++

				pairs := l4PairsByDomain[b.domain]
				for k, l3Name := range s2.l3 {
					l3 := addOrg(l2, fmt.Sprintf("HC-%s-D%03d", b.code, l3Seq), l3Name, "center", "三级业务 / 技术中心（L3）", b.domain, k+1)
					l3Seq++

					pair := pairs[k%len(pairs)]
					for m, l4Name := range pair {
						l4 := addOrg(l3, fmt.Sprintf("HC-%s-S%03d", b.code, l4Seq), l4Name, "department", "四级专业科室（L4）", b.domain, m+1)
						l4Metas = append(l4Metas, orgMeta{row: l4, domain: b.domain})
						l4Seq++
					}
				}
			}
		}

		// Attach 171 L5 front-line teams (prioritizing biz/infra/lab first, then remaining hq)
		orderedL4 := make([]orgMeta, 0, len(l4Metas))
		for _, m := range l4Metas {
			if m.domain != "hq" {
				orderedL4 = append(orderedL4, m)
			}
		}
		for _, m := range l4Metas {
			if m.domain == "hq" {
				orderedL4 = append(orderedL4, m)
			}
		}
		for idx := 0; idx < 171 && idx < len(orderedL4); idx++ {
			parent := orderedL4[idx]
			teamPool := l5TeamsByDomain[parent.domain]
			teamName := teamPool[idx%len(teamPool)]
			addOrg(parent.row, fmt.Sprintf("HC-TM%03d", idx+1), teamName, "team", "五级一线团队（L5）", parent.domain, 1)
		}

		if len(orgs) != 500 {
			return fmt.Errorf("expected exactly 500 organizations, built %d", len(orgs))
		}
		if err := db.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).CreateInBatches(&orgs, 200).Error; err != nil {
			return fmt.Errorf("batch insert orgs: %w", err)
		}
		slog.Info("seeded 6-level enterprise organizations", "count", len(orgs))
	} else {
		_ = db.WithContext(ctx).Where("tenant_id = ? AND code LIKE 'HC-%'", "default").Order("depth ASC, code ASC").Find(&orgs).Error
		for _, o := range orgs {
			domain := "biz"
			switch {
			case len(o.Code) >= 5 && o.Code[3:5] == "HQ":
				domain = "hq"
			case len(o.Code) >= 6 && o.Code[3:6] == "CLD":
				domain = "infra"
			case len(o.Code) >= 6 && o.Code[3:6] == "LAB":
				domain = "lab"
			}
			orgDomainByID[o.ID] = domain
		}
	}

	rootOrgID := orgs[0].ID
	demoOrgID := orgs[len(orgs)-1].ID

	// Ensure admin & demo exist under the real group root & a front-line team
	if err := seedCoreAccountsAndSync(ctx, app, rootOrgID, demoOrgID); err != nil {
		return err
	}
	_, _ = app.DB.Pool.Exec(ctx, `UPDATE sys_users SET code='HC00001', display_name='周明远', gender='male', phone='13800100001', title='集团首席架构师 / 平台负责人', avatar_url='/api/v1/avatar/HC00001' WHERE tenant_id='default' AND username='admin'`)
	_, _ = app.DB.Pool.Exec(ctx, `UPDATE sys_users SET code='HC00002', display_name='林静姝', gender='female', phone='13800100002', title='高级业务专员', avatar_url='/api/v1/avatar/HC00002' WHERE tenant_id='default' AND username='demo'`)

	// Ensure custom dept_manager role exists
	allRoles, err := app.Authz.Service.ListRoles(ctx, "default")
	if err != nil {
		return err
	}
	var userRoleID, adminRoleID, deptRoleID string
	for _, r := range allRoles {
		switch r.Code {
		case authzdomain.RoleUser:
			userRoleID = r.ID
		case authzdomain.RoleAdmin:
			adminRoleID = r.ID
		case "dept_manager":
			deptRoleID = r.ID
		}
	}
	if deptRoleID == "" {
		createdRole, err := app.Authz.Service.CreateRole(ctx, authzapp.CreateRoleInput{
			TenantID:    "default",
			Code:        "dept_manager",
			Name:        "部门管理员",
			Description: "管理本部门及下级子部门的人员与组织",
			DataScope:   authzdomain.ScopeOrgAndChildren,
			Permissions: []string{"menu:dashboard", "menu:org", "menu:users", "menu:orgs", "org:user:read", "org:user:write", "org:org:read", "auth:me:read"},
		})
		if err != nil {
			return err
		}
		deptRoleID = createdRole.ID
	}

	_ = app.DB.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM sys_users WHERE tenant_id='default'`).Scan(&existingUsers)
	if existingUsers >= 10000 {
		slog.Info("10,000 enterprise users already present", "users", existingUsers)
		return nil
	}

	// 3. Generate remaining users so total users across tenant == exactly 10,000
	toCreate := int(10000 - existingUsers)
	if toCreate <= 0 {
		return nil
	}

	staffHash, err := orgdomain.HashPassword("Staff@123456")
	if err != nil {
		return err
	}

	// Weighted pyramid allocation across all 500 orgs (depth 0..5).
	// Guarantees every single org receives at least 1 leader + proportional headcount,
	// with L4/L5 front-line teams holding the bulk of employees.
	depthWeight := map[int]int{0: 18, 1: 12, 2: 14, 3: 16, 4: 18, 5: 25}
	orgSlots := make([]int, 0, toCreate)
	// Pass 1: guarantee at least 1 slot for every organization
	for idx := range orgs {
		orgSlots = append(orgSlots, idx)
	}
	// Pass 2: fill remaining slots proportionally by depthWeight
	totalExtraWeight := 0
	for _, o := range orgs {
		totalExtraWeight += depthWeight[o.Depth] - 1
	}
	remaining := toCreate - len(orgSlots)
	for idx, o := range orgs {
		extra := (remaining * (depthWeight[o.Depth] - 1)) / totalExtraWeight
		for k := 0; k < extra && len(orgSlots) < toCreate; k++ {
			orgSlots = append(orgSlots, idx)
		}
	}
	for i := 0; len(orgSlots) < toCreate; i++ {
		orgSlots = append(orgSlots, len(orgs)-1-(i%171))
	}
	orgSlots = orgSlots[:toCreate]

	surnames := []string{
		"陈", "林", "张", "李", "王", "刘", "黄", "周", "吴", "徐",
		"赵", "孙", "胡", "朱", "高", "何", "郭", "马", "罗", "梁",
		"宋", "郑", "谢", "韩", "唐", "冯", "于", "董", "萧", "程",
		"曹", "袁", "邓", "许", "傅", "沈", "曾", "彭", "吕", "苏",
		"卢", "蒋", "蔡", "贾", "丁", "魏", "薛", "叶", "阎", "余",
		"潘", "杜", "戴", "夏", "钟", "汪", "田", "任", "姜", "范",
		"方", "石", "姚", "谭", "廖", "邹", "熊", "金", "陆", "郝",
		"孔", "白", "崔", "康", "毛", "邱", "秦", "江", "史", "顾",
	}
	givenMale := []string{
		"志远", "明轩", "子墨", "浩然", "思远", "景行", "嘉诚", "博文", "俊杰", "泽宇",
		"宇航", "铭泽", "启明", "知行", "致远", "正阳", "旭东", "文博", "鸿涛", "天宇",
		"承宇", "彦博", "振华", "建国", "海涛", "国强", "伟峰", "俊驰", "睿渊", "修远",
		"景明", "牧之", "北辰", "叙白", "言蹊", "清源", "云帆", "长风", "安澜", "崇明",
		"峻熙", "烨霖", "智宸", "松柏", "成蹊", "德厚", "宏远", "立诚", "思源", "恒远",
		"伟", "磊", "洋", "勇", "军", "杰", "涛", "明", "超", "辉",
		"强", "峰", "鹏", "晨", "阳", "凯", "翔", "宁", "彬", "哲",
		"瑞", "博", "轩", "昊", "毅", "航", "铭", "霖", "诚", "谦",
	}
	givenFemale := []string{
		"清欢", "晚晴", "知秋", "嘉宁", "思琪", "语嫣", "婉清", "雅婷", "欣怡", "诗涵",
		"梓涵", "雨欣", "若曦", "梦琪", "书瑶", "映雪", "安然", "星河", "舒窈", "南希",
		"明月", "云舒", "令仪", "景瑶", "微澜", "以宁", "之桃", "含章", "佩兰", "素心",
		"若兰", "念慈", "语桐", "初夏", "清妍", "慕晴", "婉仪", "思源", "婧琪", "雪瑶",
		"熙雯", "佳琪", "可馨", "惠茜", "漫妮", "诗婧", "语琴", "优璇", "昕怡", "凌薇",
		"敏", "静", "丽", "娜", "芳", "燕", "婷", "雪", "琳", "洁",
		"颖", "露", "欣", "悦", "茜", "瑶", "晴", "岚", "菲", "薇",
		"然", "宁", "雅", "萱", "桐", "琪", "怡", "雯", "妍", "瑾",
	}

	type roleRoleSpec struct {
		posCode string
		title   string
	}
	domainStaffRoles := map[string][]roleRoleSpec{
		"hq": {
			{"POS-HRBP", "高级人力资源伙伴"},
			{"POS-FIN", "财务共享专家"},
			{"POS-LEG", "企业法务顾问"},
			{"POS-STR", "战略规划经理"},
			{"POS-OPS", "平台运营专员"},
			{"POS-DATA", "经营数据分析师"},
		},
		"biz": {
			{"POS-SDE", "资深后端工程师"},
			{"POS-FE", "资深前端工程师"},
			{"POS-PM", "高级产品经理"},
			{"POS-SA", "资深解决方案架构师"},
			{"POS-IMP", "高级交付实施顾问"},
			{"POS-CSM", "大客户成功经理"},
			{"POS-QA", "质量效能工程师"},
			{"POS-BD", "区域业务经理"},
		},
		"infra": {
			{"POS-ARCH", "平台架构师"},
			{"POS-SDE", "基础设施研发工程师"},
			{"POS-SRE", "SRE 稳定性工程师"},
			{"POS-SEC", "零信任安全工程师"},
			{"POS-DATA", "分布式存储工程师"},
			{"POS-QA", "混沌与性能测试工程师"},
		},
		"lab": {
			{"POS-AI", "大模型算法研究员"},
			{"POS-ARCH", "基础软件架构师"},
			{"POS-SDE", "AI 平台工程专家"},
			{"POS-DATA", "数据治理研究员"},
			{"POS-QA", "模型评测工程师"},
		},
	}

	leaderRoleByDepth := map[int]roleRoleSpec{
		0: {"POS-CEO", "集团总裁"},
		1: {"POS-EVP", "集团副总裁 / 事业群总裁"},
		2: {"POS-GM", "子公司总经理"},
		3: {"POS-DIR", "中心总监"},
		4: {"POS-MGR", "科室经理"},
		5: {"POS-TL", "团队负责人"},
	}

	phonePrefixes := []string{"138", "139", "136", "137", "158", "159", "186", "188", "199", "177"}

	userRows := make([]scaleUserRow, 0, toCreate)
	memRows := make([]scaleMemRow, 0, toCreate)
	bindRows := make([]scaleBindingRow, 0, toCreate)
	leaderUpdates := make(map[string]string, len(orgs))

	for idx := 0; idx < toCreate; idx++ {
		seq := idx + 3 // HC00001=admin, HC00002=demo
		uid := uuid.NewString()
		code := fmt.Sprintf("HC%05d", seq)
		username := fmt.Sprintf("hc%05d", seq)

		// Realistic gender ratio (~56% male, ~42% female, ~2% unknown)
		gender := "male"
		gList := givenMale
		mod := seq % 50
		if mod == 0 {
			gender = "unknown"
		} else if mod%100 < 42 && seq%2 == 0 {
			gender = "female"
			gList = givenFemale
		}
		sn := surnames[(seq*7+seq/80)%len(surnames)]
		gn := gList[(seq*13+seq/17)%len(gList)]
		displayName := sn + gn

		org := orgs[orgSlots[idx]]
		orgID := org.ID
		domain := orgDomainByID[orgID]
		if domain == "" {
			domain = "biz"
		}

		isLeader := false
		if _, hasLeader := leaderUpdates[orgID]; !hasLeader {
			leaderUpdates[orgID] = uid
			isLeader = true
		}

		var roleSpec roleRoleSpec
		if isLeader {
			roleSpec = leaderRoleByDepth[org.Depth]
		} else {
			pool := domainStaffRoles[domain]
			roleSpec = pool[seq%len(pool)]
		}
		posID := posByCode[roleSpec.posCode]
		var posPtr *string
		if posID != "" {
			p := posID
			posPtr = &p
		}

		phone := fmt.Sprintf("%s%08d", phonePrefixes[seq%len(phonePrefixes)], 20000000+seq)
		email := fmt.Sprintf("%s@huachen-group.cn", username)

		src := "sync"
		if seq%10 == 0 {
			src = "local"
		} else if seq%7 == 0 {
			src = "sso"
		}
		status := "active"
		if seq%40 == 0 {
			status = "disabled"
		}

		userRows = append(userRows, scaleUserRow{
			ID: uid, TenantID: "default", Code: code, Username: username, DisplayName: displayName,
			Gender: gender, Email: email, Phone: phone, Title: roleSpec.title,
			AvatarURL: "/api/v1/avatar/" + code, PasswordHash: staffHash,
			Status: status, PrimaryOrgID: &orgID, Source: src, ExternalID: code, Ext: []byte("{}"),
			CreatedAt: now, UpdatedAt: now,
		})
		memRows = append(memRows, scaleMemRow{
			ID: uuid.NewString(), TenantID: "default", UserID: uid, OrgID: orgID,
			PositionID: posPtr, IsPrimary: true, IsLeader: isLeader, Source: src, CreatedAt: now,
		})

		roleID := userRoleID
		var scopeOrg *string
		if isLeader && deptRoleID != "" && org.Depth >= 2 {
			roleID = deptRoleID
			scopeOrg = &orgID
		} else if isLeader && org.Depth == 1 && adminRoleID != "" {
			roleID = adminRoleID
		}
		bindRows = append(bindRows, scaleBindingRow{
			ID: uuid.NewString(), TenantID: "default", SubjectKind: "user", SubjectID: uid,
			RoleID: roleID, ScopeOrgID: scopeOrg, IncludeChildren: true, CreatedAt: now,
		})
	}

	if err := db.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).CreateInBatches(&userRows, 500).Error; err != nil {
		return fmt.Errorf("batch insert users: %w", err)
	}
	if err := db.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).CreateInBatches(&memRows, 500).Error; err != nil {
		return fmt.Errorf("batch insert memberships: %w", err)
	}
	if err := db.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).CreateInBatches(&bindRows, 500).Error; err != nil {
		return fmt.Errorf("batch insert bindings: %w", err)
	}

	// Batch update org leader_ids
	orgIDArr := make([]string, 0, len(leaderUpdates))
	leaderIDArr := make([]string, 0, len(leaderUpdates))
	for oid, lid := range leaderUpdates {
		orgIDArr = append(orgIDArr, oid)
		leaderIDArr = append(leaderIDArr, lid)
	}
	if len(orgIDArr) > 0 {
		_, _ = app.DB.Pool.Exec(ctx, `
			UPDATE sys_organizations AS o
			SET leader_id = v.leader_id
			FROM UNNEST($1::text[], $2::text[]) AS v(org_id, leader_id)
			WHERE o.id = v.org_id
		`, orgIDArr, leaderIDArr)
	}

	slog.Info("seed-scale completed",
		"orgs", len(orgs),
		"levels", 6,
		"users_created", len(userRows),
		"leaders_assigned", len(leaderUpdates),
		"elapsed", time.Since(start).String(),
	)
	return nil
}
