package routes

import (
	"math"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"

	"okiscape/go-api/db"
	"okiscape/go-api/internal/auth"
	"okiscape/go-api/internal/config"
	"okiscape/go-api/internal/httputil"
)

type shoutPublic struct {
	ID        int       `json:"id"`
	ModelName string    `json:"model_name"`
	Details   string    `json:"details"`
	Content   string    `json:"content"`
	CreatedAt time.Time `json:"created_at"`
}

type shoutAdmin struct {
	ID        int       `json:"id"`
	ModelName string    `json:"model_name"`
	Details   string    `json:"details"`
	Content   string    `json:"content"`
	CreatedAt time.Time `json:"created_at"`
	Approved  bool      `json:"approved"`
}

var (
	shoutCooldownMu sync.Mutex
	shoutCooldowns  = map[string]int64{}
)

func ShoutsList(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !requireDB(w, r) {
			return
		}
		pageNum := parseIntDefault(r.URL.Query().Get("page"), 1)
		if pageNum < 1 {
			pageNum = 1
		}
		limitNum := parseIntDefault(r.URL.Query().Get("limit"), 50)
		limitNum = int(math.Min(100, math.Max(1, float64(limitNum))))
		offset := (pageNum - 1) * limitNum

		admin := auth.BearerMatchesAdmin(r.Header.Get("Authorization"), cfg.AdminToken)

		var total int
		if admin {
			if err := db.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM shouts`).Scan(&total); err != nil {
				httputil.Internal(w, err)
				return
			}
		} else {
			if err := db.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM shouts WHERE approved = true`).Scan(&total); err != nil {
				httputil.Internal(w, err)
				return
			}
		}

		totalPages := int(math.Ceil(float64(total) / float64(limitNum)))
		pagination := map[string]any{
			"page":       pageNum,
			"limit":      limitNum,
			"total":      total,
			"totalPages": totalPages,
		}

		if admin {
			rows, err := db.Query(r.Context(),
				`SELECT id, model_name, details, content, created_at, approved
				 FROM shouts ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
				limitNum, offset)
			if err != nil {
				httputil.Internal(w, err)
				return
			}
			defer rows.Close()

			items, err := pgx.CollectRows(rows, pgx.RowToStructByName[shoutAdmin])
			if err != nil {
				httputil.Internal(w, err)
				return
			}
			if items == nil {
				items = []shoutAdmin{}
			}
			httputil.OK(w, map[string]any{"ok": true, "items": items, "pagination": pagination})
			return
		}

		rows, err := db.Query(r.Context(),
			`SELECT id, model_name, details, content, created_at
			 FROM shouts WHERE approved = true ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
			limitNum, offset)
		if err != nil {
			httputil.Internal(w, err)
			return
		}
		defer rows.Close()

		items, err := pgx.CollectRows(rows, pgx.RowToStructByName[shoutPublic])
		if err != nil {
			httputil.Internal(w, err)
			return
		}
		if items == nil {
			items = []shoutPublic{}
		}
		httputil.OK(w, map[string]any{"ok": true, "items": items, "pagination": pagination})
	}
}

func ShoutsCreate(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !requireDB(w, r) {
			return
		}
		var body struct {
			ModelName string `json:"model_name"`
			Details   string `json:"details"`
			Content   string `json:"content"`
		}
		if err := httputil.DecodeJSON(r, &body); err != nil || strings.TrimSpace(body.Content) == "" {
			httputil.Error(w, http.StatusBadRequest, "content is required")
			return
		}
		if len(body.ModelName) > 50 {
			httputil.Error(w, http.StatusBadRequest, "model_name is too large")
			return
		}
		if len(body.Details) > 50 {
			httputil.Error(w, http.StatusBadRequest, "details is too large")
			return
		}
		if len(body.Content) > 250 {
			httputil.Error(w, http.StatusBadRequest, "content is too large")
			return
		}

		ip := httputil.ClientIP(r)
		now := time.Now().UnixMilli()
		shoutCooldownMu.Lock()
		last := shoutCooldowns[ip]
		if last > 0 && now-last < cfg.ShoutCooldownMS {
			remaining := int(math.Ceil(float64(cfg.ShoutCooldownMS-(now-last)) / 1000))
			shoutCooldownMu.Unlock()
			httputil.Error(w, http.StatusTooManyRequests, "wait "+strconv.Itoa(remaining)+"s before next shout")
			return
		}
		shoutCooldowns[ip] = now
		shoutCooldownMu.Unlock()

		rows, err := db.Query(r.Context(),
			`INSERT INTO shouts (model_name, details, content, ip_address)
			 VALUES ($1, $2, $3, $4)
			 RETURNING id, model_name, details, content, created_at`,
			body.ModelName, body.Details, strings.TrimSpace(body.Content), ip)
		if err != nil {
			httputil.Internal(w, err)
			return
		}
		saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[shoutPublic])
		if err != nil {
			httputil.Internal(w, err)
			return
		}
		httputil.OK(w, map[string]any{"ok": true, "saved": saved})
	}
}

func ShoutsApprove(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(),
		`UPDATE shouts SET approved = true WHERE id = $1 RETURNING id, approved`, id)
	if err != nil {
		httputil.Internal(w, err)
		return
	}
	type row struct {
		ID       int  `json:"id"`
		Approved bool `json:"approved"`
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[row])
	if err != nil {
		if err == pgx.ErrNoRows {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		httputil.Internal(w, err)
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "saved": saved})
}

func ShoutsDelete(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(), `DELETE FROM shouts WHERE id = $1 RETURNING id`, id)
	if err != nil {
		httputil.Internal(w, err)
		return
	}
	defer rows.Close()

	var deleted int
	if !rows.Next() {
		httputil.Error(w, http.StatusNotFound, "Not found")
		return
	}
	if err := rows.Scan(&deleted); err != nil {
		httputil.Internal(w, err)
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "message": "Shout " + strconv.Itoa(deleted) + " deleted"})
}

func parseIntDefault(s string, def int) int {
	if s == "" {
		return def
	}
	n, err := strconv.Atoi(s)
	if err != nil {
		return def
	}
	return n
}