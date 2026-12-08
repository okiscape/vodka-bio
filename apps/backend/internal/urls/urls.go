package urls

import (
	"fmt"
	"net/url"
	"strings"
)

var allowedProtocols = map[string]bool{
	"http:": true, "https:": true, "mailto:": true,
}

func IsAllowedHTTPURL(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return false
	}
	parsed, err := url.Parse(trimmed)
	if err != nil {
		return false
	}
	if !allowedProtocols[parsed.Scheme] {
		return false
	}
	if parsed.Scheme == "mailto:" {
		return true
	}
	return parsed.Hostname() != ""
}

func ValidateOptionalURL(raw *string, fieldName string) (*string, error) {
	if raw == nil {
		return nil, nil
	}
	if *raw == "" {
		return nil, nil
	}
	if !IsAllowedHTTPURL(*raw) {
		return nil, fmt.Errorf("%s must be an http(s) or mailto URL", fieldName)
	}
	trimmed := strings.TrimSpace(*raw)
	return &trimmed, nil
}