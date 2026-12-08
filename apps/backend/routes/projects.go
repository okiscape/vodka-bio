package routes

import (
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"okiscape/go-api/db"
	"okiscape/go-api/internal/httputil"
	"okiscape/go-api/internal/urls"
)

type projectRow struct {
	ID          int       `json:"id"`
	Title       string    `json:"title"`
	Description string    `json:"description"`
	URL         *string   `json:"url"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type projectBody struct {
	Title       *string `json:"title"`
	Description *string `json:"description"`
	URL         *string `json:"url"`
}

func ProjectsList(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	rows, err := db.Query(r.Context(),
		`SELECT id, title, description, url, created_at, updated_at FROM projects ORDER BY created_at DESC`)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	items, err := pgx.CollectRows(rows, pgx.RowToStructByName[projectRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	if items == nil {
		items = []projectRow{}
	}
	httputil.OK(w, map[string]any{"ok": true, "items": items})
}

func ProjectsGet(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(),
		`SELECT id, title, description, url, created_at, updated_at FROM projects WHERE id = $1`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	item, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[projectRow])
	if err != nil {
		httputil.Error(w, http.StatusNotFound, "Not found")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "item": item})
}

func ProjectsCreate(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	var body projectBody
	if err := httputil.DecodeJSON(r, &body); err != nil || body.Title == nil || *body.Title == "" {
		httputil.Error(w, http.StatusBadRequest, "title is required")
		return
	}
	projectURL, err := urls.ValidateOptionalURL(body.URL, "url")
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	desc := ""
	if body.Description != nil {
		desc = *body.Description
	}
	rows, err := db.Query(r.Context(),
		`INSERT INTO projects (title, description, url)
		 VALUES ($1, $2, $3)
		 RETURNING id, title, description, url, created_at, updated_at`,
		*body.Title, desc, projectURL)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[projectRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "saved": saved})
}

func ProjectsPatch(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	var body projectBody
	if err := httputil.DecodeJSON(r, &body); err != nil {
		httputil.Error(w, http.StatusBadRequest, "Bad request")
		return
	}
	rows, err := db.Query(r.Context(), `SELECT id, title, description, url FROM projects WHERE id = $1`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	cur, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[projectRow])
	if err != nil {
		httputil.Error(w, http.StatusNotFound, "Not found")
		return
	}
	title := cur.Title
	if body.Title != nil {
		title = *body.Title
	}
	description := cur.Description
	if body.Description != nil {
		description = *body.Description
	}
	projectURL := cur.URL
	if body.URL != nil {
		projectURL, err = urls.ValidateOptionalURL(body.URL, "url")
		if err != nil {
			httputil.Error(w, http.StatusBadRequest, err.Error())
			return
		}
	}
	rows, err = db.Query(r.Context(),
		`UPDATE projects SET title = $1, description = $2, url = $3, updated_at = NOW()
		 WHERE id = $4
		 RETURNING id, title, description, url, created_at, updated_at`,
		title, description, projectURL, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[projectRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "saved": saved})
}

func ProjectsDelete(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(), `DELETE FROM projects WHERE id = $1 RETURNING id`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	var deleted int
	if !rows.Next() {
		httputil.Error(w, http.StatusNotFound, "Not found")
		return
	}
	if err := rows.Scan(&deleted); err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "message": "Project " + strconv.Itoa(deleted) + " deleted"})
}