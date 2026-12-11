package routes

import (
	"encoding/json"
	"log"
	"net/http"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"okiscape/go-api/db"
	"okiscape/go-api/internal/httputil"
	"okiscape/go-api/internal/urls"
)

const articleWordsPerMinute = 160

var (
	htmlTagRe    = regexp.MustCompile(`<[^>]*>`)
	fencedCodeRe = regexp.MustCompile("(?s)```(?:\\w*)\\n?.*?```")
	inlineCodeRe = regexp.MustCompile("`[^`]+`")
	mdLinkRe     = regexp.MustCompile(`!\[([^\]]*)\]\([^)]*\)|\[([^\]]*)\]\([^)]*\)`)
	mdDecorRe    = regexp.MustCompile(`(?m)^#{1,4}\s+|^>\s?|^(?:[-*+]|\d+\.)\s+`)
	mdMarkerRe   = regexp.MustCompile(`[*_~+\\|]+`)
)

func markdownPlainText(content string) string {
	s := content
	s = fencedCodeRe.ReplaceAllString(s, " ")
	s = inlineCodeRe.ReplaceAllString(s, " ")
	s = mdLinkRe.ReplaceAllString(s, "$1$2")
	s = htmlTagRe.ReplaceAllString(s, " ")
	s = mdDecorRe.ReplaceAllString(s, " ")
	s = strings.ReplaceAll(s, "|", " ")
	s = mdMarkerRe.ReplaceAllString(s, " ")
	return strings.TrimSpace(s)
}

type articleContentDoc struct {
	Default string            `json:"default"`
	Locales map[string]string `json:"locales"`
}

func (d *articleContentDoc) UnmarshalJSON(data []byte) error {
	var aux struct {
		Default string                     `json:"default"`
		Locales map[string]json.RawMessage `json:"locales"`
	}
	if err := json.Unmarshal(data, &aux); err != nil {
		return err
	}
	d.Default = aux.Default
	d.Locales = make(map[string]string, len(aux.Locales))
	for k, v := range aux.Locales {
		text := ""
		if len(v) > 0 && v[0] == '"' {
			_ = json.Unmarshal(v, &text)
		} else {
			var obj struct {
				Body    *string `json:"body"`
				Content *string `json:"content"`
			}
			if json.Unmarshal(v, &obj) == nil {
				if obj.Body != nil {
					text = *obj.Body
				} else if obj.Content != nil {
					text = *obj.Content
				}
			}
		}
		d.Locales[k] = text
	}
	return nil
}

type articleRow struct {
	ID                 int             `json:"id"`
	Title              string          `json:"title"`
	Scores             json.RawMessage `json:"scores"`
	Banner             *string         `json:"banner"`
	Summary            *string         `json:"summary"`
	ContentRaw         *string         `json:"-" db:"content"`
	Content            json.RawMessage `json:"content" db:"-"`
	Tags               []string        `json:"tags"`
	DefaultLocale      string          `json:"default_locale" db:"-"`
	AvailableLocales   []string        `json:"available_locales" db:"-"`
	WordCount          int             `json:"word_count" db:"-"`
	ReadingTimeSeconds int             `json:"reading_time_seconds" db:"-"`
	CreatedAt          time.Time       `json:"created_at"`
	UpdatedAt          time.Time       `json:"updated_at"`
}

type articleBody struct {
	Title         *string         `json:"title"`
	Scores        []map[string]any `json:"scores"`
	Banner        *string         `json:"banner"`
	Summary       *string         `json:"summary"`
	Content       json.RawMessage `json:"content"`
	Tags          []string        `json:"tags"`
	DefaultLocale *string         `json:"default_locale"`
}

func parseArticleContent(raw *string) articleContentDoc {
	if raw == nil || strings.TrimSpace(*raw) == "" {
		return articleContentDoc{Default: "en", Locales: map[string]string{}}
	}
	trimmed := strings.TrimSpace(*raw)
	if strings.HasPrefix(trimmed, "{") {
		var doc articleContentDoc
		if json.Unmarshal([]byte(trimmed), &doc) == nil && len(doc.Locales) > 0 {
			if doc.Default == "" {
				for k := range doc.Locales {
					doc.Default = k
					break
				}
			}
			if doc.Locales == nil {
				doc.Locales = map[string]string{}
			}
			return doc
		}
	}
	return articleContentDoc{Default: "en", Locales: map[string]string{"en": trimmed}}
}

func prepareArticle(item *articleRow) {
	doc := parseArticleContent(item.ContentRaw)
	if doc.Default == "" {
		doc.Default = "en"
	}
	keys := make([]string, 0, len(doc.Locales))
	for k := range doc.Locales {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	item.DefaultLocale = doc.Default
	item.AvailableLocales = keys
	item.Content, _ = json.Marshal(doc)

	body := doc.Locales[doc.Default]
	if body == "" && len(keys) > 0 {
		body = doc.Locales[keys[0]]
	}
	plain := markdownPlainText(body)
	item.WordCount = len(strings.Fields(plain))
	if item.WordCount > 0 {
		item.ReadingTimeSeconds = (item.WordCount*60 + articleWordsPerMinute - 1) / articleWordsPerMinute
	}
}

func ArticlesList(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	short := r.URL.Query().Has("short")
	rows, err := db.Query(r.Context(),
		`SELECT id, title, banner, summary, scores, content, tags, created_at, updated_at
		 FROM articles ORDER BY created_at DESC`)
	if err != nil {
		log.Printf("articles list query: %v", err)
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	defer rows.Close()

	items, err := pgx.CollectRows(rows, pgx.RowToStructByName[articleRow])
	if err != nil {
		log.Printf("articles list scan: %v", err)
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	if items == nil {
		items = []articleRow{}
	}
	for i := range items {
		prepareArticle(&items[i])
		if short {
			items[i].Content = nil
		}
	}
	httputil.OK(w, map[string]any{"ok": true, "items": items})
}

func ArticlesGet(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(),
		`SELECT id, title, scores, banner, summary, content, created_at, updated_at, tags
		 FROM articles WHERE id = $1`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	item, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[articleRow])
	if err != nil {
		if err == pgx.ErrNoRows {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		log.Printf("articles get scan: %v", err)
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	prepareArticle(&item)
	httputil.OK(w, map[string]any{"ok": true, "item": item})
}

func ArticlesCreate(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	var body articleBody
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

	doc := articleContentDoc{Default: "en", Locales: map[string]string{}}
	if body.DefaultLocale != nil && strings.TrimSpace(*body.DefaultLocale) != "" {
		doc.Default = strings.TrimSpace(*body.DefaultLocale)
	}
	if len(body.Content) > 0 {
		if body.Content[0] == '"' {
			var md string
			if json.Unmarshal(body.Content, &md) == nil {
				doc.Locales[doc.Default] = md
			}
		} else {
			var incoming articleContentDoc
			if json.Unmarshal(body.Content, &incoming) == nil {
				if incoming.Default != "" {
					doc.Default = incoming.Default
				}
				doc.Locales = incoming.Locales
			}
		}
	}
	if len(doc.Locales) == 0 {
		doc.Locales[doc.Default] = ""
	}
	contentStored, _ := json.Marshal(doc)

	rows, err := db.Query(r.Context(),
		`INSERT INTO articles (title, scores, banner, summary, content, tags)
		 VALUES ($1, $2, $3, $4, $5, $6)
		 RETURNING id, title, scores, banner, summary, content, created_at, updated_at, tags`,
		*body.Title, scoresJSON, banner, body.Summary, string(contentStored), body.Tags)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[articleRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	prepareArticle(&saved)
	httputil.OK(w, map[string]any{"ok": true, "saved": saved})
}

func ArticlesPatch(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	var body articleBody
	if err := httputil.DecodeJSON(r, &body); err != nil {
		httputil.Error(w, http.StatusBadRequest, "Bad request")
		return
	}

	rows, err := db.Query(r.Context(),
		`SELECT id, title, scores, banner, summary, content, tags, created_at, updated_at
		 FROM articles WHERE id = $1`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	cur, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[articleRow])
	if err != nil {
		if err == pgx.ErrNoRows {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		log.Printf("articles patch load: %v", err)
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}

	doc := parseArticleContent(cur.ContentRaw)
	if body.DefaultLocale != nil && strings.TrimSpace(*body.DefaultLocale) != "" {
		doc.Default = strings.TrimSpace(*body.DefaultLocale)
	}
	if len(body.Content) > 0 {
		if body.Content[0] == '"' {
			var md string
			if json.Unmarshal(body.Content, &md) == nil {
				if doc.Locales == nil {
					doc.Locales = map[string]string{}
				}
				doc.Locales[doc.Default] = md
			}
		} else {
			var incoming articleContentDoc
			if json.Unmarshal(body.Content, &incoming) == nil && len(incoming.Locales) > 0 {
				if incoming.Default != "" {
					doc.Default = incoming.Default
				}
				if doc.Locales == nil {
					doc.Locales = map[string]string{}
				}
				for k, text := range incoming.Locales {
					doc.Locales[k] = text
				}
			}
		}
	}
	if doc.Default == "" {
		doc.Default = "en"
	}
	if doc.Locales == nil {
		doc.Locales = map[string]string{}
	}
	contentStored, _ := json.Marshal(doc)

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
	tags := cur.Tags
	if body.Tags != nil {
		tags = body.Tags
	}

	rows, err = db.Query(r.Context(),
		`UPDATE articles SET title = $1, scores = $2, banner = $3, summary = $4, content = $5, updated_at = NOW(), tags = $7
		 WHERE id = $6
		 RETURNING id, title, scores, banner, summary, content, created_at, updated_at, tags`,
		title, scoresJSON, banner, summary, string(contentStored), id, tags)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[articleRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	prepareArticle(&saved)
	httputil.OK(w, map[string]any{"ok": true, "saved": saved})
}

func ArticlesDelete(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(), `DELETE FROM articles WHERE id = $1 RETURNING id`, id)
	if err != nil {
		httputil.Internal(w, err)
		return
	}
	defer rows.Close()

	var deletedID int
	if !rows.Next() {
		httputil.Error(w, http.StatusNotFound, "Not found")
		return
	}
	if err := rows.Scan(&deletedID); err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	httputil.OK(w, map[string]any{"ok": true, "message": "Article " + strconv.Itoa(deletedID) + " deleted"})
}