package routes

import (
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"okiscape/go-api/internal/config"
	"okiscape/go-api/internal/httputil"
	"okiscape/go-api/internal/upload"
)

type galleryMetaEntry struct {
	Caption string `json:"caption"`
	Display *bool  `json:"display,omitempty"`
}

var gallerySafeNameRe = regexp.MustCompile(`[^a-zA-Z0-9._-]`)

func GalleryList(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		dir := cfg.GalleryDir
		showHidden := r.URL.Query().Get("showHidden") == "true"

		meta := map[string]galleryMetaEntry{}
		_ = readMetaFile(metadataPath(dir), &meta)

		entries, err := os.ReadDir(dir)
		if err != nil {
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}

		type item struct {
			Title     string    `json:"title"`
			Source    string    `json:"source"`
			Caption   string    `json:"caption"`
			Display   bool      `json:"display"`
			CreatedAt time.Time `json:"createdAt"`
		}
		items := make([]item, 0)
		for _, entry := range entries {
			if entry.IsDir() || entry.Name() == "metadata.json" {
				continue
			}
			info, err := entry.Info()
			if err != nil {
				continue
			}
			m := meta[entry.Name()]
			display := true
			if m.Display != nil {
				display = *m.Display
			}
			items = append(items, item{
				Title:     entry.Name(),
				Source:    "/gallery/file/" + url.PathEscape(entry.Name()),
				Caption:   m.Caption,
				Display:   display,
				CreatedAt: info.ModTime(),
			})
		}

		if !showHidden {
			filtered := items[:0]
			for _, it := range items {
				if it.Display {
					filtered = append(filtered, it)
				}
			}
			items = filtered
		}

		httputil.OK(w, map[string]any{"ok": true, "items": items})
	}
}

func GalleryFile(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		filename := r.PathValue("filename")
		if !httputil.IsSafeFilename(filename) {
			httputil.Error(w, http.StatusBadRequest, "Invalid filename")
			return
		}
		filePath := filepath.Join(cfg.GalleryDir, filename)
		if _, err := os.Stat(filePath); err != nil {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		http.ServeFile(w, r, filePath)
	}
}

func GalleryUpload(cfg config.Config) http.HandlerFunc {
	const maxUpload = 50 << 20
	return func(w http.ResponseWriter, r *http.Request) {
		if err := r.ParseMultipartForm(maxUpload); err != nil {
			httputil.Error(w, http.StatusBadRequest, "Bad request")
			return
		}
		file, header, err := r.FormFile("file")
		if err != nil {
			httputil.Error(w, http.StatusBadRequest, "No file")
			return
		}
		defer file.Close()

		if !upload.IsAllowedImageMIME(header.Header.Get("Content-Type")) {
			httputil.Error(w, http.StatusBadRequest, "Only JPEG, PNG, GIF, and WebP images are allowed")
			return
		}

		rawName := gallerySafeNameRe.ReplaceAllString(header.Filename, "_")
		safeName := fmt.Sprintf("%d-%s", time.Now().UnixMilli(), rawName)
		if !httputil.IsSafeFilename(safeName) {
			httputil.Error(w, http.StatusBadRequest, "Invalid filename")
			return
		}

		targetPath := filepath.Join(cfg.GalleryDir, safeName)
		out, err := os.Create(targetPath)
		if err != nil {
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}
		_, copyErr := io.Copy(out, file)
		closeErr := out.Close()
		if copyErr != nil || closeErr != nil {
			_ = os.Remove(targetPath)
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}

		caption := strings.TrimSpace(r.FormValue("caption"))
		meta := map[string]galleryMetaEntry{}
		_ = readMetaFile(metadataPath(cfg.GalleryDir), &meta)
		display := true
		meta[safeName] = galleryMetaEntry{Caption: caption, Display: &display}
		if err := writeMetaFile(metadataPath(cfg.GalleryDir), meta); err != nil {
			_ = os.Remove(targetPath)
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}

		httputil.OK(w, map[string]any{
			"ok": true,
			"saved": map[string]any{
				"title":   safeName,
				"source":  "/gallery/file/" + url.PathEscape(safeName),
				"caption": caption,
			},
		})
	}
}

func GalleryDelete(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		filename := r.PathValue("filename")
		if !httputil.IsSafeFilename(filename) {
			httputil.Error(w, http.StatusBadRequest, "Invalid filename")
			return
		}
		filePath := filepath.Join(cfg.GalleryDir, filename)
		if _, err := os.Stat(filePath); err != nil {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		if err := os.Remove(filePath); err != nil {
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}
		meta := map[string]galleryMetaEntry{}
		_ = readMetaFile(metadataPath(cfg.GalleryDir), &meta)
		delete(meta, filename)
		_ = writeMetaFile(metadataPath(cfg.GalleryDir), meta)

		httputil.OK(w, map[string]any{"ok": true, "message": filename + " deleted"})
	}
}

func GalleryPatch(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		filename := r.PathValue("filename")
		if !httputil.IsSafeFilename(filename) {
			httputil.Error(w, http.StatusBadRequest, "Invalid filename")
			return
		}
		if _, err := os.Stat(filepath.Join(cfg.GalleryDir, filename)); err != nil {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}

		var body struct {
			Caption *string `json:"caption"`
			Display *bool   `json:"display"`
		}
		if err := httputil.DecodeJSON(r, &body); err != nil {
			httputil.Error(w, http.StatusBadRequest, "Bad request")
			return
		}

		meta := map[string]galleryMetaEntry{}
		_ = readMetaFile(metadataPath(cfg.GalleryDir), &meta)
		existing := meta[filename]
		next := galleryMetaEntry{Caption: existing.Caption}
		if body.Caption != nil {
			next.Caption = *body.Caption
		}
		if body.Display != nil {
			next.Display = body.Display
		} else if existing.Display != nil {
			next.Display = existing.Display
		}
		meta[filename] = next
		if err := writeMetaFile(metadataPath(cfg.GalleryDir), meta); err != nil {
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}

		display := true
		if next.Display != nil {
			display = *next.Display
		}
		httputil.OK(w, map[string]any{
			"ok":       true,
			"filename": filename,
			"caption":  next.Caption,
			"display":  display,
		})
	}
}