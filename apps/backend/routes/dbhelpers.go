package routes

import (
	"net/http"

	"okiscape/go-api/db"
	"okiscape/go-api/internal/httputil"
)

func requireDB(w http.ResponseWriter, r *http.Request) bool {
	if !db.Available() {
		httputil.Error(w, http.StatusServiceUnavailable, "Database unavailable")
		return false
	}
	return true
}