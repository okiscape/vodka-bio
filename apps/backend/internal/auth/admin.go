package auth

import (
	"crypto/subtle"
	"strings"
)

func BearerMatchesAdmin(authHeader, adminToken string) bool {
	if adminToken == "" || authHeader == "" {
		return false
	}
	expected := "Bearer " + adminToken
	if len(authHeader) != len(expected) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(authHeader), []byte(expected)) == 1
}

func ExtractBearer(authHeader string) string {
	const prefix = "Bearer "
	if strings.HasPrefix(authHeader, prefix) {
		return strings.TrimPrefix(authHeader, prefix)
	}
	return ""
}