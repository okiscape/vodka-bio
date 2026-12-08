package routes

import (
	"net/http"

	"okiscape/go-api/internal/httputil"
)

func GetAPI(w http.ResponseWriter, r *http.Request) {
	httputil.OK(w, map[string]any{"ok": true, "message": "Fuck you"})
}

func GetHome(w http.ResponseWriter, r *http.Request) {
	httputil.OK(w, map[string]any{"ok": true, "message": "how did you get there?"})
}