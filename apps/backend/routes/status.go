package routes

import (
	"net/http"

	"okiscape/go-api/internal/httputil"
)

var GitCommit = "unknown"

func Ping(w http.ResponseWriter, r *http.Request) {
	httputil.OK(w, map[string]any{"ok": true, "message": "pong"})
}

func Status(w http.ResponseWriter, r *http.Request) {
	httputil.OK(w, map[string]any{"ok": true, "commit": GitCommit})
}
