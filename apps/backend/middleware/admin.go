package middleware

import (
	"net/http"
	"strings"

	"okiscape/go-api/internal/auth"
	"okiscape/go-api/internal/config"
	"okiscape/go-api/internal/httputil"
)

func isArticleUnlockPath(path string) bool {
	rest, ok := strings.CutPrefix(path, "/api/articles/")
	if !ok {
		return false
	}
	id, suffix, ok := strings.Cut(rest, "/")
	return ok && id != "" && suffix == "unlock"
}

func isQuestionnairePublicPost(path string) bool {
	rest, ok := strings.CutPrefix(path, "/api/questionnaires/")
	if !ok {
		return false
	}
	id, suffix, ok := strings.Cut(rest, "/")
	if !ok || id == "" {
		return false
	}
	return suffix == "unlock" || suffix == "submit"
}

func RequireAdmin(cfg config.Config) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			method := r.Method
			if method != http.MethodPost && method != http.MethodDelete && method != http.MethodPatch {
				next.ServeHTTP(w, r)
				return
			}
			path := strings.Split(r.URL.Path, "?")[0]
			if method == http.MethodPost && path == "/api/shouts" {
				next.ServeHTTP(w, r)
				return
			}
			if method == http.MethodPost && isArticleUnlockPath(path) {
				next.ServeHTTP(w, r)
				return
			}
			if method == http.MethodPost && isQuestionnairePublicPost(path) {
				next.ServeHTTP(w, r)
				return
			}
			if !auth.BearerMatchesAdmin(r.Header.Get("Authorization"), cfg.AdminToken) {
				httputil.Error(w, http.StatusUnauthorized, "Unauthorized")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}