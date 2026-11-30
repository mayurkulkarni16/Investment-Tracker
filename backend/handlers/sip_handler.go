package handlers

import (
	"net/http"

	"investment-tracker/middleware"
	"investment-tracker/models"
	"investment-tracker/services"

	"github.com/gin-gonic/gin"
)

type SIPHandler struct {
	service *services.SIPService
}

func NewSIPHandler(service *services.SIPService) *SIPHandler {
	return &SIPHandler{service: service}
}

func (h *SIPHandler) Create(c *gin.Context) {
	var req models.CreateSIPRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	sip, err := h.service.Create(c.Request.Context(), middleware.GetEffectiveUserID(c), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusCreated, sip)
}

func (h *SIPHandler) GetAll(c *gin.Context) {
	sips, err := h.service.GetAll(c.Request.Context(), middleware.GetEffectiveUserID(c))
	if err != nil {
		respondError(c, err)
		return
	}
	if sips == nil {
		sips = []models.SIP{}
	}
	c.JSON(http.StatusOK, sips)
}

func (h *SIPHandler) GetByID(c *gin.Context) {
	sip, err := h.service.GetByID(c.Request.Context(), c.Param("id"))
	if err != nil {
		respondNotFound(c, err, "SIP not found")
		return
	}
	c.JSON(http.StatusOK, sip)
}

func (h *SIPHandler) Update(c *gin.Context) {
	var req models.UpdateSIPRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	sip, err := h.service.Update(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, sip)
}

func (h *SIPHandler) Delete(c *gin.Context) {
	if err := h.service.Delete(c.Request.Context(), c.Param("id")); err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "SIP deleted"})
}

func (h *SIPHandler) RecordInstallment(c *gin.Context) {
	var req models.RecordSIPInstallmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	sip, err := h.service.RecordInstallment(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, sip)
}

// SyncDue creates pending installments for due dates with no installment yet.
func (h *SIPHandler) SyncDue(c *gin.Context) {
	res, err := h.service.SyncDue(c.Request.Context(), middleware.GetEffectiveUserID(c))
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *SIPHandler) ResolveInstallment(c *gin.Context) {
	var req models.ResolveSIPInstallmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	sip, err := h.service.ResolveInstallment(c.Request.Context(), c.Param("id"), c.Param("instId"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, sip)
}

func (h *SIPHandler) ConfirmAllPending(c *gin.Context) {
	sip, err := h.service.ConfirmAllPending(c.Request.Context(), c.Param("id"))
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, sip)
}
