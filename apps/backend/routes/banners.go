package routes

import (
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
	"okiscape/go-api/internal/urls"
)

type bannerMetaEntry struct {
	Caption string `json:"caption,omitempty"`
	Href    string `json:"href,omitempty"`
}

var bannerSafeNameRe = regexp.MustCompile(`[^a-zA-Z0-9._-]`)

func BannersList(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		meta := map[string]bannerMetaEntry{}
		_ = readMetaFile(metadataPath(cfg.BannersDir), &meta)

		entries, err := os.ReadDir(cfg.BannersDir)
		if err != nil {
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}

		type item struct {
			Title     string    `json:"title"`
			Source    string    `json:"source"`
			Caption   *string   `json:"caption"`
			Href      *string   `json:"href"`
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
			var caption, href *string
			if m.Caption != "" {
				caption = &m.Caption
			}
			if m.Href != "" {
				href = &m.Href
			}
			items = append(items, item{
				Title:     entry.Name(),
				Source:    "banners/" + url.PathEscape(entry.Name()),
				Caption:   caption,
				Href:      href,
				CreatedAt: info.ModTime(),
			})
		}
		httputil.OK(w, map[string]any{"ok": true, "items": items})
	}
}

func BannersUpload(cfg config.Config) http.HandlerFunc {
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

		safeName := bannerSafeNameRe.ReplaceAllString(header.Filename, "_")
		if !httputil.IsSafeFilename(safeName) {
			httputil.Error(w, http.StatusBadRequest, "Invalid filename")
			return
		}

		targetPath := filepath.Join(cfg.BannersDir, safeName)
		out, err := os.Create(targetPath)
		if err != nil {
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}
		if _, err := io.Copy(out, file); err != nil {
			out.Close()
			_ = os.Remove(targetPath)
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}
		if err := out.Close(); err != nil {
			_ = os.Remove(targetPath)
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}

		caption := strings.TrimSpace(r.FormValue("caption"))
		href := strings.TrimSpace(r.FormValue("href"))
		if href != "" && !urls.IsAllowedHTTPURL(href) {
			_ = os.Remove(targetPath)
			httputil.Error(w, http.StatusBadRequest, "href must be an http(s) or mailto URL")
			return
		}

		var captionPtr, hrefPtr *string
		if caption != "" {
			captionPtr = &caption
		}
		if href != "" {
			hrefPtr = &href
		}

		if captionPtr != nil || hrefPtr != nil {
			meta := map[string]bannerMetaEntry{}
			_ = readMetaFile(metadataPath(cfg.BannersDir), &meta)
			entry := bannerMetaEntry{}
			if captionPtr != nil {
				entry.Caption = caption
			}
			if hrefPtr != nil {
				entry.Href = href
			}
			meta[safeName] = entry
			if err := writeMetaFile(metadataPath(cfg.BannersDir), meta); err != nil {
				_ = os.Remove(targetPath)
				httputil.Error(w, http.StatusInternalServerError, "Internal server error")
				return
			}
		}

		httputil.OK(w, map[string]any{
			"ok": true,
			"saved": map[string]any{
				"title":   safeName,
				"source":  "banners/" + url.PathEscape(safeName),
				"caption": captionPtr,
				"href":    hrefPtr,
			},
		})
	}
}

func BannersPatch(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		filename := r.PathValue("filename")
		if !httputil.IsSafeFilename(filename) {
			httputil.Error(w, http.StatusBadRequest, "Invalid filename")
			return
		}
		if _, err := os.Stat(filepath.Join(cfg.BannersDir, filename)); err != nil {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}

		var body struct {
			Caption *string `json:"caption"`
			Href    *string `json:"href"`
		}
		if err := httputil.DecodeJSON(r, &body); err != nil {
			httputil.Error(w, http.StatusBadRequest, "Bad request")
			return
		}
		if body.Href != nil && *body.Href != "" && !urls.IsAllowedHTTPURL(*body.Href) {
			httputil.Error(w, http.StatusBadRequest, "href must be an http(s) or mailto URL")
			return
		}

		meta := map[string]bannerMetaEntry{}
		_ = readMetaFile(metadataPath(cfg.BannersDir), &meta)
		existing := meta[filename]
		next := bannerMetaEntry{}
		if body.Caption != nil {
			next.Caption = *body.Caption
		} else {
			next.Caption = existing.Caption
		}
		if body.Href != nil {
			next.Href = *body.Href
		} else {
			next.Href = existing.Href
		}
		meta[filename] = next
		if err := writeMetaFile(metadataPath(cfg.BannersDir), meta); err != nil {
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}

		var caption, href any
		if next.Caption != "" {
			caption = next.Caption
		}
		if next.Href != "" {
			href = next.Href
		}
		httputil.OK(w, map[string]any{
			"ok":       true,
			"filename": filename,
			"caption":  caption,
			"href":     href,
		})
	}
}

func BannersFile(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		filename := r.PathValue("filename")
		if !httputil.IsSafeFilename(filename) {
			httputil.Error(w, http.StatusBadRequest, "Invalid filename")
			return
		}
		filePath := filepath.Join(cfg.BannersDir, filename)
		if _, err := os.Stat(filePath); err != nil {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		http.ServeFile(w, r, filePath)
	}
}

func BannersDelete(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		filename := r.PathValue("filename")
		if !httputil.IsSafeFilename(filename) {
			httputil.Error(w, http.StatusBadRequest, "Invalid filename")
			return
		}
		filePath := filepath.Join(cfg.BannersDir, filename)
		if _, err := os.Stat(filePath); err != nil {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		if err := os.Remove(filePath); err != nil {
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}
		meta := map[string]bannerMetaEntry{}
		_ = readMetaFile(metadataPath(cfg.BannersDir), &meta)
		delete(meta, filename)
		_ = writeMetaFile(metadataPath(cfg.BannersDir), meta)

		httputil.OK(w, map[string]any{"ok": true, "message": filename + " deleted"})
	}
}