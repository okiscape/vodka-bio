package routes

import (
	"okiscape/go-api/internal/config"
)

func EnsureStoreDirs(cfg config.Config) error {
	if err := ensureDir(cfg.GalleryDir); err != nil {
		return err
	}
	return ensureDir(cfg.BannersDir)
}