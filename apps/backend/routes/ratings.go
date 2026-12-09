package routes

import (
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"okiscape/go-api/db"
	"okiscape/go-api/internal/httputil"
	"okiscape/go-api/internal/urls"
)

type ratingRow struct {
	ID          int             `json:"id"`
	Title       string          `json:"title"`
	Scores      json.RawMessage `json:"scores"`
	Banner      *string         `json:"banner"`
	Summary     *string         `json:"summary"`
	Description *string         `json:"description"`
	Tags        []string        `json:"tags"`
	CreatedAt   time.Time       `json:"created_at"`
	UpdatedAt   time.Time       `json:"updated_at"`
}

type ratingBody struct {
	Title       *string           `json:"title"`
	Scores      []map[string]any  `json:"scores"`
	Banner      *string           `json:"banner"`
	Summary     *string           `json:"summary"`
	Description *string           `json:"description"`
	Tags        []string          `json:"tags"`
}

func RatingsList(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	rows, err := db.Query(r.Context(),
		`SELECT id, title, banner, summary, scores, description, tags, created_at, updated_at
		 FROM ratings ORDER BY created_at DESC`)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	defer rows.Close()

	items, err := pgx.CollectRows(rows, pgx.RowToStructByName[ratingRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	if items == nil {
		items = []ratingRow{}
	}
	httputil.OK(w, map[string]any{"ok": true, "items": items})
}

func RatingsGet(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(),
		`SELECT id, title, scores, banner, summary, description, created_at, updated_at, tags
		 FROM ratings WHERE id = $1`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	item, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[ratingRow])
	if err != nil {
		httputil.Error(w, http.StatusNotFound, "Not found")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "item": item})
}

func RatingsCreate(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	var body ratingBody
	if err := httputil.DecodeJSON(r, &body); err != nil || body.Title == nil || *body.Title == "" {
		httputil.Error(w, http.StatusBadRequest, "title is required")
		return
	}
	banner, err := urls.ValidateOptionalURL(body.Banner, "banner")
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	scores := body.Scores
	if scores == nil {
		scores = []map[string]any{}
	}
	scoresJSON, _ := json.Marshal(scores)

	rows, err := db.Query(r.Context(),
		`INSERT INTO ratings (title, scores, banner, summary, description, tags)
		 VALUES ($1, $2, $3, $4, $5, $6)
		 RETURNING id, title, scores, banner, summary, description, created_at, updated_at, tags`,
		*body.Title, scoresJSON, banner, body.Summary, body.Description, body.Tags)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[ratingRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "saved": saved})
}

func RatingsPatch(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	var body ratingBody
	if err := httputil.DecodeJSON(r, &body); err != nil {
		httputil.Error(w, http.StatusBadRequest, "Bad request")
		return
	}

	rows, err := db.Query(r.Context(),
		`SELECT id, title, scores, banner, tags, summary, description FROM ratings WHERE id = $1`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	cur, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[ratingRow])
	if err != nil {
		httputil.Error(w, http.StatusNotFound, "Not found")
		return
	}

	title := cur.Title
	if body.Title != nil {
		title = *body.Title
	}
	var scoresJSON json.RawMessage = cur.Scores
	if body.Scores != nil {
		scoresJSON, _ = json.Marshal(body.Scores)
	}
	banner := cur.Banner
	if body.Banner != nil {
		banner, err = urls.ValidateOptionalURL(body.Banner, "banner")
		if err != nil {
			httputil.Error(w, http.StatusBadRequest, err.Error())
			return
		}
	}
	summary := cur.Summary
	if body.Summary != nil {
		summary = body.Summary
	}
	description := cur.Description
	if body.Description != nil {
		description = body.Description
	}
	tags := cur.Tags
	if body.Tags != nil {
		tags = body.Tags
	}

	rows, err = db.Query(r.Context(),
		`UPDATE ratings SET title = $1, scores = $2, banner = $3, summary = $4, description = $5, updated_at = NOW(), tags = $7
		 WHERE id = $6
		 RETURNING id, title, scores, banner, summary, description, created_at, updated_at, tags`,
		title, scoresJSON, banner, summary, description, id, tags)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[ratingRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "saved": saved})
}

func RatingsDelete(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(), `DELETE FROM ratings WHERE id = $1 RETURNING id`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	var deletedID int
	if !rows.Next() {
		httputil.Error(w, http.StatusNotFound, "Not found")
		return
	}
	if err := rows.Scan(&deletedID); err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "message": "Rating " + strconv.Itoa(deletedID) + " deleted"})
}