package routes

import (
	"net/http"

	"okiscape/go-api/internal/httputil"
)

func Ping(w http.ResponseWriter, r *http.Request) {
	httputil.OK(w, map[string]any{"ok": true, "message": "pong"})
}