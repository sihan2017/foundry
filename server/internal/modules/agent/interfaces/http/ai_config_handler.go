package http

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/application"
	authzhttp "github.com/zhoujian/go-react-admin/server/internal/modules/authz/interfaces/http"
	"github.com/zhoujian/go-react-admin/server/internal/shared/apperr"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
	"github.com/zhoujian/go-react-admin/server/internal/shared/response"
)

func (h *Handler) registerAIConfigRoutes(rg *gin.RouterGroup, authMW gin.HandlerFunc) {
	g := rg.Group("/ai", authMW)

	g.GET("/agents", authzhttp.RequirePerm(h.authz, "agent:ai_agent:read", "agent.ai_agent"), h.listAIAgents)
	g.POST("/agents", authzhttp.RequirePerm(h.authz, "agent:ai_agent:write", "agent.ai_agent"), h.createAIAgent)
	g.PUT("/agents/:id", authzhttp.RequirePerm(h.authz, "agent:ai_agent:write", "agent.ai_agent"), h.updateAIAgent)
	g.DELETE("/agents/:id", authzhttp.RequirePerm(h.authz, "agent:ai_agent:write", "agent.ai_agent"), h.deleteAIAgent)

	g.GET("/skills", authzhttp.RequirePerm(h.authz, "agent:ai_skill:read", "agent.ai_skill"), h.listAISkills)
	g.POST("/skills", authzhttp.RequirePerm(h.authz, "agent:ai_skill:write", "agent.ai_skill"), h.createAISkill)
	g.PUT("/skills/:id", authzhttp.RequirePerm(h.authz, "agent:ai_skill:write", "agent.ai_skill"), h.updateAISkill)
	g.DELETE("/skills/:id", authzhttp.RequirePerm(h.authz, "agent:ai_skill:write", "agent.ai_skill"), h.deleteAISkill)

	g.GET("/mcp/servers", authzhttp.RequirePerm(h.authz, "agent:mcp:read", "agent.mcp"), h.listMCPServers)
	g.POST("/mcp/servers", authzhttp.RequirePerm(h.authz, "agent:mcp:write", "agent.mcp"), h.createMCPServer)
	g.PUT("/mcp/servers/:id", authzhttp.RequirePerm(h.authz, "agent:mcp:write", "agent.mcp"), h.updateMCPServer)
	g.DELETE("/mcp/servers/:id", authzhttp.RequirePerm(h.authz, "agent:mcp:write", "agent.mcp"), h.deleteMCPServer)
	g.POST("/mcp/servers/:id/sync", authzhttp.RequirePerm(h.authz, "agent:mcp:write", "agent.mcp"), h.syncMCPServer)

	g.GET("/mcp/tools", authzhttp.RequirePerm(h.authz, "agent:mcp:read", "agent.mcp"), h.listMCPTools)
	g.POST("/mcp/tools", authzhttp.RequirePerm(h.authz, "agent:mcp:write", "agent.mcp"), h.createMCPTool)
	g.PUT("/mcp/tools/:id", authzhttp.RequirePerm(h.authz, "agent:mcp:write", "agent.mcp"), h.updateMCPTool)
	g.DELETE("/mcp/tools/:id", authzhttp.RequirePerm(h.authz, "agent:mcp:write", "agent.mcp"), h.deleteMCPTool)
}

func (h *Handler) aiConfig(c *gin.Context) (*application.AIConfigService, bool) {
	if h.svc == nil || h.svc.AIConfig() == nil {
		response.Fail(c, apperr.Internal("AI configuration service unavailable", nil))
		return nil, false
	}
	return h.svc.AIConfig(), true
}

func (h *Handler) listAIAgents(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	items, err := svc.ListAIAgents(c.Request.Context(), p)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, items)
}

func (h *Handler) createAIAgent(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	var in application.SaveAIAgentInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	item, err := svc.CreateAIAgent(c.Request.Context(), p, in)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.Created(c, item)
}

func (h *Handler) updateAIAgent(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	var in application.SaveAIAgentInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	item, err := svc.UpdateAIAgent(c.Request.Context(), p, c.Param("id"), in)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, item)
}

func (h *Handler) deleteAIAgent(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	if err := svc.DeleteAIAgent(c.Request.Context(), p, c.Param("id")); err != nil {
		response.Fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) listAISkills(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	items, err := svc.ListAISkills(c.Request.Context(), p)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, items)
}

func (h *Handler) createAISkill(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	var in application.SaveAISkillInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	item, err := svc.CreateAISkill(c.Request.Context(), p, in)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.Created(c, item)
}

func (h *Handler) updateAISkill(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	var in application.SaveAISkillInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	item, err := svc.UpdateAISkill(c.Request.Context(), p, c.Param("id"), in)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, item)
}

func (h *Handler) deleteAISkill(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	if err := svc.DeleteAISkill(c.Request.Context(), p, c.Param("id")); err != nil {
		response.Fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) listMCPServers(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	items, err := svc.ListMCPServers(c.Request.Context(), p)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, items)
}

func (h *Handler) createMCPServer(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	var in application.SaveMCPServerInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	item, err := svc.CreateMCPServer(c.Request.Context(), p, in)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.Created(c, item)
}

func (h *Handler) updateMCPServer(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	var in application.SaveMCPServerInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	item, err := svc.UpdateMCPServer(c.Request.Context(), p, c.Param("id"), in)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, item)
}

func (h *Handler) deleteMCPServer(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	if err := svc.DeleteMCPServer(c.Request.Context(), p, c.Param("id")); err != nil {
		response.Fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) syncMCPServer(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	res, err := svc.SyncMCPServer(c.Request.Context(), p, c.Param("id"))
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, res)
}

func (h *Handler) listMCPTools(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	catalog, err := svc.ListMCPToolsCatalog(c.Request.Context(), p)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, catalog)
}

func (h *Handler) createMCPTool(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	var in application.CreateMCPToolInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	item, err := svc.CreateMCPTool(c.Request.Context(), p, in)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.Created(c, item)
}

func (h *Handler) updateMCPTool(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	var in application.UpdateMCPToolInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	item, err := svc.UpdateMCPTool(c.Request.Context(), p, c.Param("id"), in)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, item)
}

func (h *Handler) deleteMCPTool(c *gin.Context) {
	svc, ok := h.aiConfig(c)
	if !ok {
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	if err := svc.DeleteMCPTool(c.Request.Context(), p, c.Param("id")); err != nil {
		response.Fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}
