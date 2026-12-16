package routes

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"okiscape/go-api/internal/config"
	"okiscape/go-api/internal/httputil"
)

type ghPackageVersion struct {
	UpdatedAt string `json:"updated_at"`
}

func LastUpdate(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if cfg.GitHubToken == "" || cfg.GitHubUsername == "" ||
			cfg.GitHubFrontendContainerName == "" || cfg.GitHubBackendContainerName == "" {
			httputil.Error(w, http.StatusBadGateway, "GitHub Packages API error")
			return
		}

		frontendURL := fmt.Sprintf(
			"https://api.github.com/users/%s/packages/container/%s/versions?per_page=1",
			cfg.GitHubUsername, cfg.GitHubFrontendContainerName,
		)
		backendURL := fmt.Sprintf(
			"https://api.github.com/users/%s/packages/container/%s/versions?per_page=1",
			cfg.GitHubUsername, cfg.GitHubBackendContainerName,
		)

		client := &http.Client{Timeout: 15 * time.Second}
		frontendTS, err1 := fetchGHUpdatedUnix(client, frontendURL, cfg.GitHubToken)
		backendTS, err2 := fetchGHUpdatedUnix(client, backendURL, cfg.GitHubToken)
		if err1 != nil || err2 != nil {
			httputil.JSON(w, http.StatusBadGateway, map[string]any{"error": "GitHub Packages API error"})
			return
		}

		httputil.OK(w, map[string]any{
			"ok": true,
			"lastUpdates": map[string]int64{
				"frontend": frontendTS,
				"backend":  backendTS,
			},
		})
	}
}

func fetchGHUpdatedUnix(client *http.Client, url, token string) (int64, error) {
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return 0, err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("X-GitHub-Api-Version", "2022-11-28")

	res, err := client.Do(req)
	if err != nil {
		return 0, err
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		_, _ = io.Copy(io.Discard, res.Body)
		return 0, fmt.Errorf("github status %d", res.StatusCode)
	}

	var versions []ghPackageVersion
	if err := json.NewDecoder(res.Body).Decode(&versions); err != nil {
		return 0, err
	}
	if len(versions) == 0 || versions[0].UpdatedAt == "" {
		return 0, fmt.Errorf("empty versions")
	}
	t, err := time.Parse(time.RFC3339, versions[0].UpdatedAt)
	if err != nil {
		return 0, err
	}
	return t.Unix(), nil
}
