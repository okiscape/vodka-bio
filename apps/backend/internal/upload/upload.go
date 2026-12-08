package upload

import "strings"

var allowedImageMIME = map[string]bool{
	"image/jpeg": true,
	"image/png":  true,
	"image/gif":  true,
	"image/webp": true,
}

func IsAllowedImageMIME(mimetype string) bool {
	if mimetype == "" {
		return false
	}
	return allowedImageMIME[strings.ToLower(mimetype)]
}