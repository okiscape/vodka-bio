package routes

import (
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"okiscape/go-api/db"
	"okiscape/go-api/internal/httputil"
)

type donateRow struct {
	ID          int       `json:"id"`
	GroupName   string    `json:"group_name"`
	MethodName  string    `json:"method_name"`
	Content     string    `json:"content"`
	Qrtip       string    `json:"qrtip"`
	Description string    `json:"description"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type donateBody struct {
	Group       *string `json:"group"`
	Method      *string `json:"method"`
	Content     *string `json:"content"`
	Qrtip       *string `json:"qrtip"`
	Description *string `json:"description"`
}

func DonatesList(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	rows, err := db.Query(r.Context(),
		`SELECT id, group_name, method_name, content, qrtip, description, created_at, updated_at
		 FROM donate_methods ORDER BY group_name, id`)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	items, err := pgx.CollectRows(rows, pgx.RowToStructByName[donateRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	if items == nil {
		items = []donateRow{}
	}
	httputil.OK(w, map[string]any{"ok": true, "items": items})
}

func DonatesGet(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(),
		`SELECT id, group_name, method_name, content, qrtip, description, created_at, updated_at
		 FROM donate_methods WHERE id = $1`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	item, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[donateRow])
	if err != nil {
		httputil.Error(w, http.StatusNotFound, "Not found")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "item": item})
}

func DonatesCreate(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	var body donateBody
	if err := httputil.DecodeJSON(r, &body); err != nil {
		httputil.Error(w, http.StatusBadRequest, "Bad request")
		return
	}
	if body.Group == nil || body.Method == nil || body.Content == nil ||
		*body.Group == "" || *body.Method == "" || *body.Content == "" {
		httputil.Error(w, http.StatusBadRequest, "group, method and content are required")
		return
	}
	qrtip := ""
	if body.Qrtip != nil {
		qrtip = *body.Qrtip
	}
	description := ""
	if body.Description != nil {
		description = *body.Description
	}
	rows, err := db.Query(r.Context(),
		`INSERT INTO donate_methods (group_name, method_name, content, qrtip, description)
		 VALUES ($1, $2, $3, $4, $5)
		 RETURNING id, group_name, method_name, content, qrtip, description, created_at, updated_at`,
		*body.Group, *body.Method, *body.Content, qrtip, description)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[donateRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "saved": saved})
}

func DonatesPatch(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	var body donateBody
	if err := httputil.DecodeJSON(r, &body); err != nil {
		httputil.Error(w, http.StatusBadRequest, "Bad request")
		return
	}
	rows, err := db.Query(r.Context(),
		`SELECT id, group_name, method_name, content, qrtip, description FROM donate_methods WHERE id = $1`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	cur, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[donateRow])
	if err != nil {
		httputil.Error(w, http.StatusNotFound, "Not found")
		return
	}
	group := cur.GroupName
	if body.Group != nil {
		group = *body.Group
	}
	method := cur.MethodName
	if body.Method != nil {
		method = *body.Method
	}
	content := cur.Content
	if body.Content != nil {
		content = *body.Content
	}
	qrtip := cur.Qrtip
	if body.Qrtip != nil {
		qrtip = *body.Qrtip
	}
	description := cur.Description
	if body.Description != nil {
		description = *body.Description
	}
	rows, err = db.Query(r.Context(),
		`UPDATE donate_methods
		 SET group_name = $1, method_name = $2, content = $3, qrtip = $4, description = $5, updated_at = NOW()
		 WHERE id = $6
		 RETURNING id, group_name, method_name, content, qrtip, description, created_at, updated_at`,
		group, method, content, qrtip, description, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[donateRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "saved": saved})
}

func DonatesDelete(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(), `DELETE FROM donate_methods WHERE id = $1 RETURNING id`, id)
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
	httputil.OK(w, map[string]any{"ok": true, "message": "Donation method " + strconv.Itoa(deleted) + " deleted"})
}