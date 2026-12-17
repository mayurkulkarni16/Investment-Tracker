package handlers

import (
	"net/http"

	"investment-tracker/middleware"
	"investment-tracker/models"
	"investment-tracker/services"

	"github.com/gin-gonic/gin"
)

type HomeLoanHandler struct {
	service *services.HomeLoanService
}

func NewHomeLoanHandler(service *services.HomeLoanService) *HomeLoanHandler {
	return &HomeLoanHandler{service: service}
}

func (h *HomeLoanHandler) Create(c *gin.Context) {
	var req models.CreateHomeLoanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	loan, err := h.service.Create(c.Request.Context(), middleware.GetEffectiveUserID(c), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusCreated, loan)
}

func (h *HomeLoanHandler) GetAll(c *gin.Context) {
	loans, err := h.service.GetAll(c.Request.Context(), middleware.GetEffectiveUserID(c))
	if err != nil {
		respondError(c, err)
		return
	}
	if loans == nil {
		loans = []models.HomeLoan{}
	}
	c.JSON(http.StatusOK, loans)
}

func (h *HomeLoanHandler) GetByID(c *gin.Context) {
	loan, err := h.service.GetByID(c.Request.Context(), c.Param("id"))
	if err != nil {
		respondNotFound(c, err, "Home loan not found")
		return
	}
	c.JSON(http.StatusOK, loan)
}

func (h *HomeLoanHandler) Update(c *gin.Context) {
	var req models.UpdateHomeLoanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	loan, err := h.service.Update(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, loan)
}

func (h *HomeLoanHandler) Delete(c *gin.Context) {
	if err := h.service.Delete(c.Request.Context(), c.Param("id")); err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Deleted successfully"})
}

func (h *HomeLoanHandler) RecordEMI(c *gin.Context) {
	var req models.HomeLoanEMIRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	loan, err := h.service.RecordEMIPayment(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, loan)
}

func (h *HomeLoanHandler) UpdateEMI(c *gin.Context) {
	var req models.HomeLoanEMIRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	loan, err := h.service.UpdateEMI(c.Request.Context(), c.Param("id"), c.Param("entryId"), req)
	respondLoan(c, loan, err)
}

func (h *HomeLoanHandler) DeleteEMI(c *gin.Context) {
	loan, err := h.service.DeleteEMI(c.Request.Context(), c.Param("id"), c.Param("entryId"))
	respondLoan(c, loan, err)
}

func (h *HomeLoanHandler) AddPrepayment(c *gin.Context) {
	var req models.AddPrepaymentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	loan, err := h.service.AddPrepayment(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, loan)
}

func (h *HomeLoanHandler) UpdatePrepayment(c *gin.Context) {
	var req models.AddPrepaymentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	loan, err := h.service.UpdatePrepayment(c.Request.Context(), c.Param("id"), c.Param("entryId"), req)
	respondLoan(c, loan, err)
}

func (h *HomeLoanHandler) DeletePrepayment(c *gin.Context) {
	loan, err := h.service.DeletePrepayment(c.Request.Context(), c.Param("id"), c.Param("entryId"))
	respondLoan(c, loan, err)
}

func (h *HomeLoanHandler) ChangeRate(c *gin.Context) {
	var req models.ChangeRateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	loan, err := h.service.ChangeRate(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, loan)
}

func (h *HomeLoanHandler) UpdateRateChange(c *gin.Context) {
	var req models.ChangeRateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	loan, err := h.service.UpdateRateChange(c.Request.Context(), c.Param("id"), c.Param("entryId"), req)
	respondLoan(c, loan, err)
}

func (h *HomeLoanHandler) DeleteRateChange(c *gin.Context) {
	loan, err := h.service.DeleteRateChange(c.Request.Context(), c.Param("id"), c.Param("entryId"))
	respondLoan(c, loan, err)
}

func (h *HomeLoanHandler) GetAmortization(c *gin.Context) {
	schedule, err := h.service.GetAmortizationSchedule(c.Request.Context(), c.Param("id"))
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, schedule)
}

func (h *HomeLoanHandler) AddDisbursement(c *gin.Context) {
	var req models.AddDisbursementRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	loan, err := h.service.AddDisbursement(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, loan)
}

func (h *HomeLoanHandler) UpdateDisbursement(c *gin.Context) {
	var req models.AddDisbursementRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	loan, err := h.service.UpdateDisbursement(c.Request.Context(), c.Param("id"), c.Param("entryId"), req)
	respondLoan(c, loan, err)
}

func (h *HomeLoanHandler) DeleteDisbursement(c *gin.Context) {
	loan, err := h.service.DeleteDisbursement(c.Request.Context(), c.Param("id"), c.Param("entryId"))
	respondLoan(c, loan, err)
}

func (h *HomeLoanHandler) ImportStatement(c *gin.Context) {
	var req models.ImportStatementRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	loan, summary, err := h.service.ImportStatement(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, models.ImportStatementResponse{Loan: loan, Summary: summary})
}

func respondLoan(c *gin.Context, loan *models.HomeLoan, err error) {
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, loan)
}

func (h *HomeLoanHandler) MarkConstructionComplete(c *gin.Context) {
	var req models.MarkConstructionCompleteRequest
	_ = c.ShouldBindJSON(&req) // optional body
	loan, err := h.service.MarkConstructionComplete(c.Request.Context(), c.Param("id"), req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, loan)
}

func (h *HomeLoanHandler) Recalculate(c *gin.Context) {
	loan, err := h.service.Recalculate(c.Request.Context(), c.Param("id"))
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, loan)
}
