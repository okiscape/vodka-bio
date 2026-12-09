package routes

import (
	"net/http"
	"sync"
	"time"

	"okiscape/go-api/internal/auth"
	"okiscape/go-api/internal/config"
	"okiscape/go-api/internal/httputil"
)

const (
	checkLimit    = 30
	checkWindowMS = 60_000
)

var (
	checkMu       sync.Mutex
	checkAttempts = map[string][]int64{}
)

func AdminCheck(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ip := httputil.ClientIP(r)
		if tooManyCheckAttempts(ip) {
			httputil.Error(w, http.StatusTooManyRequests, "Too many attempts")
			return
		}
		if !auth.BearerMatchesAdmin(r.Header.Get("Authorization"), cfg.AdminToken) {
			httputil.Error(w, http.StatusUnauthorized, "Unauthorized")
			return
		}
		httputil.OK(w, map[string]any{"ok": true, "message": "Authenticated"})
	}
}

func tooManyCheckAttempts(ip string) bool {
	now := time.Now().UnixMilli()
	cutoff := now - checkWindowMS

	checkMu.Lock()
	defer checkMu.Unlock()

	recent := checkAttempts[ip]
	filtered := recent[:0]
	for _, t := range recent {
		if t > cutoff {
			filtered = append(filtered, t)
		}
	}
	if len(filtered) >= checkLimit {
		checkAttempts[ip] = filtered
		return true
	}
	filtered = append(filtered, now)
	checkAttempts[ip] = filtered
	return false
}