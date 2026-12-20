package routes

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"

	"okiscape/go-api/db"
	"okiscape/go-api/internal/auth"
	"okiscape/go-api/internal/httputil"
	"okiscape/go-api/internal/urls"
)

const articleSelect = `id, title, scores, banner, summary, content, tags, access, created_at, updated_at`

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
	ID                 int                 `json:"id"`
	Title              string              `json:"title"`
	Scores             json.RawMessage     `json:"scores"`
	Banner             *string             `json:"banner"`
	Summary            *string             `json:"summary"`
	ContentRaw         *string             `json:"-" db:"content"`
	Content            json.RawMessage     `json:"content" db:"-"`
	Tags               []string            `json:"tags"`
	DefaultLocale      string              `json:"default_locale" db:"-"`
	AvailableLocales   []string            `json:"available_locales" db:"-"`
	WordCount          int                 `json:"word_count" db:"-"`
	ReadingTimeSeconds int                 `json:"reading_time_seconds" db:"-"`
	CreatedAt          time.Time           `json:"created_at"`
	UpdatedAt          time.Time           `json:"updated_at"`
	AccessRaw          json.RawMessage     `json:"-" db:"access"`
	Private            bool                `json:"private" db:"-"`
	Access             []accessFieldPublic `json:"access,omitempty" db:"-"`
}

type accessFieldPublic struct {
	ID            string `json:"id"`
	Hint          string `json:"hint"`
	CaseSensitive bool   `json:"case_sensitive"`
}

type accessFieldStored struct {
	ID            string   `json:"id"`
	Hint          string   `json:"hint"`
	CaseSensitive bool     `json:"case_sensitive"`
	Hashes        []string `json:"hashes,omitempty"`
}

type accessFieldIn struct {
	ID            string   `json:"id"`
	Hint          string   `json:"hint"`
	CaseSensitive bool     `json:"case_sensitive"`
	Secrets       []string `json:"secrets"`
}

type articleBody struct {
	Title         *string          `json:"title"`
	Scores        []map[string]any `json:"scores"`
	Banner        *string          `json:"banner"`
	Summary       *string          `json:"summary"`
	Content       json.RawMessage  `json:"content"`
	Tags          []string         `json:"tags"`
	DefaultLocale *string          `json:"default_locale"`
	Access        *[]accessFieldIn `json:"access"`
}

func newAccessFieldID() string {
	var b [8]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}

func parseAccess(raw json.RawMessage) []accessFieldStored {
	if len(raw) == 0 || string(raw) == "null" {
		return nil
	}
	var fields []accessFieldStored
	if err := json.Unmarshal(raw, &fields); err != nil {
		return nil
	}
	return fields
}

func hashSecrets(secrets []string, caseSensitive bool) ([]string, error) {
	out := make([]string, 0, len(secrets))
	for _, s := range secrets {
		s = strings.TrimSpace(s)
		if s == "" {
			continue
		}
		if !caseSensitive {
			s = strings.ToLower(s)
		}
		h, err := bcrypt.GenerateFromPassword([]byte(s), bcrypt.DefaultCost)
		if err != nil {
			return nil, err
		}
		out = append(out, string(h))
	}
	return out, nil
}

func storeAccess(fields []accessFieldStored) json.RawMessage {
	if fields == nil {
		fields = []accessFieldStored{}
	}
	b, _ := json.Marshal(fields)
	return b
}

func publicAccess(fields []accessFieldStored) []accessFieldPublic {
	out := make([]accessFieldPublic, 0)
	for _, f := range fields {
		if len(f.Hashes) == 0 {
			continue
		}
		out = append(out, accessFieldPublic{
			ID:            f.ID,
			Hint:          f.Hint,
			CaseSensitive: f.CaseSensitive,
		})
	}
	return out
}

func accessIsPrivate(fields []accessFieldStored) bool {
	for _, f := range fields {
		if len(f.Hashes) > 0 {
			return true
		}
	}
	return false
}

func presentArticle(item *articleRow, reveal bool) {
	prepareArticle(item)
	fields := parseAccess(item.AccessRaw)
	item.Private = accessIsPrivate(fields)
	if item.Private {
		item.Access = publicAccess(fields)
	}
	if item.Private && !reveal {
		item.Content = nil
	}
}

func hidePrivateMeta(item *articleRow) {
	if !item.Private {
		return
	}
	item.Summary = nil
	item.Scores = json.RawMessage("[]")
	item.WordCount = 0
	item.ReadingTimeSeconds = 0
}

func isAdminRequest(r *http.Request) bool {
	return auth.BearerMatchesAdmin(r.Header.Get("Authorization"), os.Getenv("ADMIN_TOKEN"))
}

func mergeAccess(cur []accessFieldStored, incoming []accessFieldIn) ([]accessFieldStored, error) {
	byID := make(map[string]accessFieldStored, len(cur))
	for _, f := range cur {
		byID[f.ID] = f
	}
	out := make([]accessFieldStored, 0, len(incoming))
	for _, in := range incoming {
		id := strings.TrimSpace(in.ID)
		prev, hasPrev := byID[id]
		if id == "" || !hasPrev {
			id = newAccessFieldID()
			hasPrev = false
		}
		hashes, err := hashSecrets(in.Secrets, in.CaseSensitive)
		if err != nil {
			return nil, err
		}
		if len(hashes) == 0 {
			if !hasPrev || len(prev.Hashes) == 0 {
				continue
			}
			hashes = prev.Hashes
		}
		hint := strings.TrimSpace(in.Hint)
		if hint == "" {
			hint = "password"
		}
		out = append(out, accessFieldStored{
			ID:            id,
			Hint:          hint,
			CaseSensitive: in.CaseSensitive,
			Hashes:        hashes,
		})
	}
	return out, nil
}

func fieldMatches(f accessFieldStored, answer string) bool {
	answer = strings.TrimSpace(answer)
	if !f.CaseSensitive {
		answer = strings.ToLower(answer)
	}
	for _, h := range f.Hashes {
		if bcrypt.CompareHashAndPassword([]byte(h), []byte(answer)) == nil {
			return true
		}
	}
	return false
}

func answersUnlock(fields []accessFieldStored, answers map[string]string) bool {
	if !accessIsPrivate(fields) {
		return true
	}
	if answers == nil {
		return false
	}
	for _, f := range fields {
		if len(f.Hashes) == 0 {
			continue
		}
		if !fieldMatches(f, answers[f.ID]) {
			return false
		}
	}
	return true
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
		`SELECT `+articleSelect+` FROM articles ORDER BY created_at DESC`)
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
		presentArticle(&items[i], false)
		items[i].Access = nil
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
		`SELECT `+articleSelect+` FROM articles WHERE id = $1`, id)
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
	reveal := isAdminRequest(r)
	presentArticle(&item, reveal)
	if item.Private && !reveal {
		hidePrivateMeta(&item)
	}
	httputil.OK(w, map[string]any{"ok": true, "item": item})
}

func ArticlesUnlock(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	var body struct {
		Answers map[string]string `json:"answers"`
	}
	if err := httputil.DecodeJSON(r, &body); err != nil {
		httputil.Error(w, http.StatusBadRequest, "Bad request")
		return
	}
	rows, err := db.Query(r.Context(),
		`SELECT `+articleSelect+` FROM articles WHERE id = $1`, id)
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
		log.Printf("articles unlock scan: %v", err)
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	fields := parseAccess(item.AccessRaw)
	if !answersUnlock(fields, body.Answers) {
		httputil.Error(w, http.StatusForbidden, "wrong data")
		return
	}
	presentArticle(&item, true)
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

	var incomingAccess []accessFieldIn
	if body.Access != nil {
		incomingAccess = *body.Access
	}
	accessFields, err := mergeAccess(nil, incomingAccess)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	accessJSON := storeAccess(accessFields)

	rows, err := db.Query(r.Context(),
		`INSERT INTO articles (title, scores, banner, summary, content, tags, access)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)
		 RETURNING `+articleSelect,
		*body.Title, scoresJSON, banner, body.Summary, string(contentStored), body.Tags, accessJSON)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[articleRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	presentArticle(&saved, true)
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
		`SELECT `+articleSelect+` FROM articles WHERE id = $1`, id)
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
				doc.Locales = incoming.Locales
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
	accessJSON := cur.AccessRaw
	if body.Access != nil {
		merged, err := mergeAccess(parseAccess(cur.AccessRaw), *body.Access)
		if err != nil {
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}
		accessJSON = storeAccess(merged)
	}

	rows, err = db.Query(r.Context(),
		`UPDATE articles SET title = $1, scores = $2, banner = $3, summary = $4, content = $5, updated_at = NOW(), tags = $7, access = $8
		 WHERE id = $6
		 RETURNING `+articleSelect,
		title, scoresJSON, banner, summary, string(contentStored), id, tags, accessJSON)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[articleRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	presentArticle(&saved, true)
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
