package routes

import (
	"encoding/json"
	"net/http"

	"github.com/jackc/pgx/v5"

	"okiscape/go-api/db"
	"okiscape/go-api/internal/httputil"
	"okiscape/go-api/internal/urls"
)

var defaultAbout = json.RawMessage(`{
  "title": "not set yet",
  "aka": "not set yet",
  "contactUrl": "https://google.com/",
  "description": ["not set yet"],
  "links": [{"href": "https://github.com/", "name": "not set yet"}],
  "facts": []
}`)

func InfoGet(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	rows, err := db.Query(r.Context(), `SELECT about FROM site_info WHERE id = 1`)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	var about json.RawMessage
	if rows.Next() {
		if err := rows.Scan(&about); err != nil {
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}
	} else {
		about = defaultAbout
	}
	httputil.OK(w, map[string]any{"ok": true, "item": map[string]any{"about": json.RawMessage(about)}})
}

type aboutBody struct {
	Title       *string           `json:"title"`
	Aka         *string           `json:"aka"`
	ContactURL  *string           `json:"contactUrl"`
	Description []string          `json:"description"`
	Links       []map[string]any  `json:"links"`
	Facts       []map[string]any  `json:"facts"`
}

func InfoPatch(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	var body struct {
		About *aboutBody `json:"about"`
	}
	if err := httputil.DecodeJSON(r, &body); err != nil || body.About == nil {
		httputil.Error(w, http.StatusBadRequest, "Bad request")
		return
	}
	about := body.About
	if about.ContactURL != nil && *about.ContactURL != "" && !urls.IsAllowedHTTPURL(*about.ContactURL) {
		httputil.Error(w, http.StatusBadRequest, "contactUrl must be an http(s) or mailto URL")
		return
	}
	if about.Links != nil {
		for _, link := range about.Links {
			href, _ := link["href"].(string)
			if href == "" || !urls.IsAllowedHTTPURL(href) {
				httputil.Error(w, http.StatusBadRequest, "each link href must be an http(s) or mailto URL")
				return
			}
		}
	}

	rows, err := db.Query(r.Context(), `SELECT about FROM site_info WHERE id = 1`)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	var cur map[string]any
	existed := false
	if rows.Next() {
		existed = true
		var raw json.RawMessage
		if err := rows.Scan(&raw); err != nil {
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}
		_ = json.Unmarshal(raw, &cur)
	} else {
		_ = json.Unmarshal(defaultAbout, &cur)
	}
	merged := mergeAbout(cur, about)
	mergedJSON, _ := json.Marshal(merged)

	if !existed {
		rows, err = db.Query(r.Context(),
			`INSERT INTO site_info (about) VALUES ($1::jsonb) RETURNING about`,
			mergedJSON)
	} else {
		rows, err = db.Query(r.Context(),
			`UPDATE site_info SET about = $1::jsonb, updated_at = NOW() WHERE id = 1 RETURNING about`,
			mergedJSON)
	}
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowTo[*json.RawMessage])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "saved": map[string]any{"about": *saved}})
}

func mergeAbout(cur map[string]any, patch *aboutBody) map[string]any {
	if cur == nil {
		cur = map[string]any{}
	}
	if patch.Title != nil {
		cur["title"] = *patch.Title
	}
	if patch.Aka != nil {
		cur["aka"] = *patch.Aka
	}
	if patch.ContactURL != nil {
		cur["contactUrl"] = *patch.ContactURL
	}
	if patch.Description != nil {
		cur["description"] = patch.Description
	}
	if patch.Links != nil {
		cur["links"] = patch.Links
	}
	if patch.Facts != nil {
		cur["facts"] = patch.Facts
	}
	return cur
}