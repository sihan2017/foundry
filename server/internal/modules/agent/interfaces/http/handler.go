package http

import (
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/application"
	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	authzapp "github.com/zhoujian/go-react-admin/server/internal/modules/authz/application"
	authzhttp "github.com/zhoujian/go-react-admin/server/internal/modules/authz/interfaces/http"
	"github.com/zhoujian/go-react-admin/server/internal/shared/apperr"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
	"github.com/zhoujian/go-react-admin/server/internal/shared/response"
)

type Handler struct {
	svc   *application.Service
	authz *authzapp.AuthzService
}

func NewHandler(svc *application.Service, authz *authzapp.AuthzService) *Handler {
	return &Handler{svc: svc, authz: authz}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMW gin.HandlerFunc) {
	g := rg.Group("/agent", authMW)
	g.GET("/status", h.status)
	g.POST("/chat", h.chat)
	g.POST("/chat/stream", h.chatStream)
	g.POST("/actions/:id/confirm", h.confirmAction)
	g.POST("/actions/:id/reject", h.rejectAction)

	// Persistent Sessions & Detached Background Execution
	g.GET("/sessions", h.listSessions)
	g.POST("/sessions", h.createSession)
	g.GET("/sessions/:id", h.getSession)
	g.PATCH("/sessions/:id", h.updateSession)
	g.DELETE("/sessions/:id", h.deleteSession)
	g.POST("/sessions/:id/messages", h.sendSessionMessage)
	g.GET("/sessions/:id/stream", h.attachSessionStream)
	g.POST("/sessions/:id/cancel", h.cancelSessionRun)

	// Model Providers (1 Provider -> N Models)
	g.GET("/providers", authzhttp.RequirePerm(h.authz, "agent:model:read", "agent.model"), h.listProviders)
	g.POST("/providers/discover-models", authzhttp.RequirePerm(h.authz, "agent:model:write", "agent.model"), h.discoverModels)
	g.POST("/providers", authzhttp.RequirePerm(h.authz, "agent:model:write", "agent.model"), h.createProvider)
	g.PUT("/providers/:id", authzhttp.RequirePerm(h.authz, "agent:model:write", "agent.model"), h.updateProvider)
	g.DELETE("/providers/:id", authzhttp.RequirePerm(h.authz, "agent:model:write", "agent.model"), h.deleteProvider)

	// Models under Providers & Fallback routing
	g.GET("/models", authzhttp.RequirePerm(h.authz, "agent:model:read", "agent.model"), h.listModels)
	g.POST("/models", authzhttp.RequirePerm(h.authz, "agent:model:write", "agent.model"), h.createModel)
	g.PUT("/models/:id", authzhttp.RequirePerm(h.authz, "agent:model:write", "agent.model"), h.updateModel)
	g.DELETE("/models/:id", authzhttp.RequirePerm(h.authz, "agent:model:write", "agent.model"), h.deleteModel)
	g.POST("/models/:id/test", authzhttp.RequirePerm(h.authz, "agent:model:write", "agent.model"), h.testModel)

	// Tool Approval Policies (queries auto-pass, write ops default to human confirmation)
	g.GET("/tool-policies", authzhttp.RequirePerm(h.authz, "agent:model:read", "agent.model"), h.listToolPolicies)
	g.PUT("/tool-policies/:tool_name", authzhttp.RequirePerm(h.authz, "agent:model:write", "agent.model"), h.updateToolPolicy)

	h.registerAIConfigRoutes(rg, authMW)
}

func (h *Handler) status(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	response.OK(c, h.svc.Status(c.Request.Context(), p))
}

func (h *Handler) chat(c *gin.Context) {
	var req application.ChatInput
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	res, err := h.svc.Chat(c.Request.Context(), p, req)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, res)
}

func (h *Handler) chatStream(c *gin.Context) {
	var req application.ChatInput
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	handle, err := h.svc.StartBackgroundChat(c.Request.Context(), p, req)
	if err != nil {
		response.Fail(c, err)
		return
	}
	defer handle.Unsubscribe()
	h.pumpSSE(c, handle.Events)
}

func (h *Handler) listSessions(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	items, err := h.svc.ListSessions(c.Request.Context(), p, 50)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, items)
}

func (h *Handler) createSession(c *gin.Context) {
	var req application.CreateSessionInput
	_ = c.ShouldBindJSON(&req)
	p := principal.MustFromContext(c.Request.Context())
	sess, err := h.svc.CreateSession(c.Request.Context(), p, req)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.Created(c, sess)
}

func (h *Handler) getSession(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	detail, err := h.svc.GetSessionDetail(c.Request.Context(), p, c.Param("id"))
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, detail)
}

func (h *Handler) updateSession(c *gin.Context) {
	var req application.UpdateSessionInput
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	sess, err := h.svc.UpdateSession(c.Request.Context(), p, c.Param("id"), req)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, sess)
}

func (h *Handler) deleteSession(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	if err := h.svc.DeleteSession(c.Request.Context(), p, c.Param("id")); err != nil {
		response.Fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) sendSessionMessage(c *gin.Context) {
	var req application.ChatInput
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	req.SessionID = c.Param("id")
	p := principal.MustFromContext(c.Request.Context())
	handle, err := h.svc.StartBackgroundChat(c.Request.Context(), p, req)
	if err != nil {
		response.Fail(c, err)
		return
	}
	defer handle.Unsubscribe()
	h.pumpSSE(c, handle.Events)
}

func (h *Handler) attachSessionStream(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	ch, unsub, active, err := h.svc.SubscribeSessionStream(c.Request.Context(), p, c.Param("id"))
	if err != nil {
		response.Fail(c, err)
		return
	}
	defer unsub()
	if !active {
		c.Header("Content-Type", "text/event-stream; charset=utf-8")
		c.Status(http.StatusOK)
		b, _ := json.Marshal(application.StreamEvent{Type: "done", SessionID: c.Param("id")})
		_, _ = fmt.Fprintf(c.Writer, "data: %s\n\n", b)
		c.Writer.Flush()
		return
	}
	h.pumpSSE(c, ch)
}

func (h *Handler) cancelSessionRun(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	if err := h.svc.CancelSessionRun(c.Request.Context(), p, c.Param("id")); err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, gin.H{"cancelled": true})
}

func (h *Handler) pumpSSE(c *gin.Context, events <-chan application.StreamEvent) {
	c.Header("Content-Type", "text/event-stream; charset=utf-8")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")
	c.Status(http.StatusOK)

	reqCtx := c.Request.Context()
	for {
		select {
		case <-reqCtx.Done():
			// Client disconnected (e.g. navigated away or closed drawer).
			// Background run continues undisturbed!
			return
		case ev, ok := <-events:
			if !ok {
				return
			}
			b, err := json.Marshal(ev)
			if err != nil {
				continue
			}
			_, _ = fmt.Fprintf(c.Writer, "data: %s\n\n", b)
			c.Writer.Flush()
		}
	}
}

func (h *Handler) confirmAction(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	res, err := h.svc.ConfirmAction(c.Request.Context(), p, c.Param("id"))
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, res)
}

func (h *Handler) rejectAction(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	res, err := h.svc.RejectAction(c.Request.Context(), p, c.Param("id"))
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, res)
}

func (h *Handler) listProviders(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	items, err := h.svc.ListProviders(c.Request.Context(), p)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, items)
}

func (h *Handler) createProvider(c *gin.Context) {
	var req application.SaveProviderInput
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	created, err := h.svc.CreateProvider(c.Request.Context(), p, req)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.Created(c, created)
}

func (h *Handler) updateProvider(c *gin.Context) {
	var req application.SaveProviderInput
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	updated, err := h.svc.UpdateProvider(c.Request.Context(), p, c.Param("id"), req)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, updated)
}

func (h *Handler) discoverModels(c *gin.Context) {
	var req domain.DiscoverModelsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	res, err := h.svc.DiscoverModels(c.Request.Context(), p, req)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, res)
}

func (h *Handler) deleteProvider(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	if err := h.svc.DeleteProvider(c.Request.Context(), p, c.Param("id")); err != nil {
		response.Fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) listModels(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	items, err := h.svc.ListModelProfiles(c.Request.Context(), p)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, items)
}

func (h *Handler) createModel(c *gin.Context) {
	var req application.SaveModelProfileInput
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	created, err := h.svc.CreateModelProfile(c.Request.Context(), p, req)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.Created(c, created)
}

func (h *Handler) updateModel(c *gin.Context) {
	var req application.SaveModelProfileInput
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	updated, err := h.svc.UpdateModelProfile(c.Request.Context(), p, c.Param("id"), req)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, updated)
}

func (h *Handler) deleteModel(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	if err := h.svc.DeleteModelProfile(c.Request.Context(), p, c.Param("id")); err != nil {
		response.Fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) testModel(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	res, err := h.svc.TestModelProfile(c.Request.Context(), p, c.Param("id"))
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, res)
}

func (h *Handler) listToolPolicies(c *gin.Context) {
	p := principal.MustFromContext(c.Request.Context())
	items, err := h.svc.ListToolPolicies(c.Request.Context(), p)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, items)
}

func (h *Handler) updateToolPolicy(c *gin.Context) {
	var req struct {
		RequireConfirm bool `json:"require_confirm"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, apperr.BadRequest("invalid request body"))
		return
	}
	p := principal.MustFromContext(c.Request.Context())
	res, err := h.svc.UpdateToolPolicy(c.Request.Context(), p, c.Param("tool_name"), req.RequireConfirm)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, res)
}
