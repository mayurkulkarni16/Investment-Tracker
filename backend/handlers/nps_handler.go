package handlers

import (
	"net/http"

	"investment-tracker/middleware"
	"investment-tracker/models"
	"investment-tracker/services"

	"github.com/gin-gonic/gin"
)

type NPSHandler struct {
	service *services.NPSService
}

func NewNPSHandler(service *services.NPSService) *NPSHandler {
	return &NPSHandler{service: service}
}

func (h *NPSHandler) Create(c *gin.Context) {
	var req models.CreateNPSAccountRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	account, err := h.service.Create(c.Request.Context(), middleware.GetEffectiveUserID(c), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusCreated, account)
}

func (h *NPSHandler) GetAll(c *gin.Context) {
	accounts, err := h.service.GetAll(c.Request.Context(), middleware.GetEffectiveUserID(c))
	if err != nil {
		respondError(c, err)
		return
	}
	if accounts == nil {
		accounts = []models.NPSAccount{}
	}
	c.JSON(http.StatusOK, accounts)
}

func (h *NPSHandler) GetByID(c *gin.Context) {
	account, err := h.service.GetByID(c.Request.Context(), c.Param("id"))
	if err != nil {
		respondNotFound(c, err, "NPS account not found")
		return
	}
	c.JSON(http.StatusOK, account)
}

func (h *NPSHandler) Update(c *gin.Context) {
	var req models.UpdateNPSAccountRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	account, err := h.service.Update(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, account)
}

func (h *NPSHandler) Delete(c *gin.Context) {
	if err := h.service.Delete(c.Request.Context(), c.Param("id")); err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "NPS account deleted"})
}

func (h *NPSHandler) AddContribution(c *gin.Context) {
	var req models.AddNPSContributionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	account, err := h.service.AddContribution(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, account)
}

// RefreshNAV revalues one account (/:id/refresh-nav) or all of the user's
// accounts (/refresh-nav) from the latest NPS Trust NAVs.
func (h *NPSHandler) RefreshNAV(c *gin.Context) {
	if id := c.Param("id"); id != "" {
		account, err := h.service.RefreshNAV(c.Request.Context(), id)
		if err != nil {
			respondError(c, err)
			return
		}
		c.JSON(http.StatusOK, account)
		return
	}
	userID := middleware.GetEffectiveUserID(c)
	results, err := h.service.RefreshAllNAVs(c.Request.Context(), userID)
	if err != nil {
		respondError(c, err)
		return
	}
	accounts, err := h.service.GetAll(c.Request.Context(), userID)
	if err != nil {
		respondError(c, err)
		return
	}
	if accounts == nil {
		accounts = []models.NPSAccount{}
	}
	c.JSON(http.StatusOK, gin.H{"accounts": accounts, "results": results})
}

func (h *NPSHandler) ImportStatement(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20)
	var req models.ImportNPSStatementRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid NPS statement data (maximum 1 MB)"})
		return
	}
	account, err := h.service.ImportStatement(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, account)
}
