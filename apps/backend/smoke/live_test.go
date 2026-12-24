package smoke_test

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"
)

func TestLiveAPI(t *testing.T) {
	base := smokeBaseURL(t)
	client := &http.Client{Timeout: 30 * time.Second}

	t.Run("ping", func(t *testing.T) {
		var body struct {
			OK      bool   `json:"ok"`
			Message string `json:"message"`
		}
		status := getJSON(t, client, base+"/ping", &body)
		if status != http.StatusOK {
			t.Fatalf("GET /ping: status %d", status)
		}
		if !body.OK || body.Message != "pong" {
			t.Fatalf("GET /ping: unexpected body %+v", body)
		}
	})

	readPaths := []string{
		"/shouts?page=1&limit=1",
		"/gallery",
		"/banners",
		"/info",
		"/projects",
		"/donates",
		"/articles",
		"/articles?short",
		"/status",
		"/questionnaires",
		"/questionnaires?short",
		"/last_update",
		"/scrobbles/nowplaying",
	}

	skipLastUpdate := os.Getenv("SMOKE_SKIP_LAST_UPDATE") == "1"

	for _, path := range readPaths {
		path := path
		if skipLastUpdate && strings.HasPrefix(path, "/last_update") {
			continue
		}
		t.Run(strings.TrimPrefix(strings.Split(path, "?")[0], "/"), func(t *testing.T) {
			var body struct {
				OK bool `json:"ok"`
			}
			status := getJSON(t, client, base+path, &body)
			if status != http.StatusOK {
				t.Fatalf("GET %s: status %d", path, status)
			}
			if !body.OK {
				t.Fatalf("GET %s: ok is false", path)
			}
		})
	}

	t.Run("gallery_file_when_present", func(t *testing.T) {
		var list struct {
			OK    bool `json:"ok"`
			Items []struct {
				Source string `json:"source"`
			} `json:"items"`
		}
		if getJSON(t, client, base+"/gallery", &list) != http.StatusOK || !list.OK || len(list.Items) == 0 {
			t.Skip("no gallery items to probe")
		}
		src := list.Items[0].Source
		if src == "" || src[0] != '/' {
			t.Fatalf("unexpected gallery source %q", src)
		}
		fileURL := base + src

		res, err := client.Get(fileURL)
		if err != nil {
			t.Fatalf("GET gallery file: %v", err)
		}
		defer res.Body.Close()
		if res.StatusCode != http.StatusOK {
			t.Fatalf("GET %s: status %d", fileURL, res.StatusCode)
		}
	})

	t.Run("admin_check_rejects_anonymous", func(t *testing.T) {
		res, err := client.Get(base + "/admin/check")
		if err != nil {
			t.Fatalf("GET /admin/check: %v", err)
		}
		defer res.Body.Close()
		if res.StatusCode != http.StatusUnauthorized {
			t.Fatalf("GET /admin/check without token: want 401, got %d", res.StatusCode)
		}
	})

	if token := os.Getenv("SMOKE_ADMIN_TOKEN"); token != "" {
		t.Run("admin_check_accepts_token", func(t *testing.T) {
			req, err := http.NewRequest(http.MethodGet, base+"/admin/check", nil)
			if err != nil {
				t.Fatal(err)
			}
			req.Header.Set("Authorization", "Bearer "+token)
			res, err := client.Do(req)
			if err != nil {
				t.Fatalf("GET /admin/check: %v", err)
			}
			defer res.Body.Close()
			var body struct {
				OK bool `json:"ok"`
			}
			decodeBody(t, res, &body)
			if res.StatusCode != http.StatusOK || !body.OK {
				t.Fatalf("admin check: status %d ok=%v", res.StatusCode, body.OK)
			}
		})
	}
}

func smokeBaseURL(t *testing.T) string {
	t.Helper()
	raw := strings.TrimSpace(os.Getenv("SMOKE_BASE_URL"))
	if raw == "" {
		t.Skip("SMOKE_BASE_URL not set")
	}
	return strings.TrimRight(raw, "/")
}

func getJSON(t *testing.T, client *http.Client, url string, dst any) int {
	t.Helper()
	res, err := client.Get(url)
	if err != nil {
		t.Fatalf("GET %s: %v", url, err)
	}
	defer res.Body.Close()
	decodeBody(t, res, dst)
	return res.StatusCode
}

func decodeBody(t *testing.T, res *http.Response, dst any) {
	t.Helper()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	if err := json.Unmarshal(raw, dst); err != nil {
		preview := string(raw)
		if len(preview) > 200 {
			preview = preview[:200] + "…"
		}
		t.Fatalf("decode JSON (status %d): %v; body: %s", res.StatusCode, err, preview)
	}
}
