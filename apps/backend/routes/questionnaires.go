package routes

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"log"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"okiscape/go-api/db"
	"okiscape/go-api/internal/httputil"
	"okiscape/go-api/internal/urls"
)

const questionnaireSelect = `id, title, summary, banner, tags, kind, definition, access, stats, created_at, updated_at`

type questionnaireRow struct {
	ID            int                 `json:"id"`
	Title         string              `json:"title"`
	Summary       *string             `json:"summary"`
	Banner        *string             `json:"banner"`
	Tags          []string            `json:"tags"`
	Kind          string              `json:"kind"`
	Definition    json.RawMessage     `json:"definition"`
	AccessRaw     json.RawMessage     `json:"-" db:"access"`
	StatsRaw      json.RawMessage     `json:"-" db:"stats"`
	CreatedAt     time.Time           `json:"created_at"`
	UpdatedAt     time.Time           `json:"updated_at"`
	Private       bool                `json:"private" db:"-"`
	Access        []accessFieldPublic `json:"access,omitempty" db:"-"`
	QuestionCount int                 `json:"question_count" db:"-"`
	OutcomeCount  int                 `json:"outcome_count" db:"-"`
	EstMinutes    int                 `json:"est_minutes" db:"-"`
}

type qDefinition struct {
	Outcomes  []qOutcome  `json:"outcomes"`
	Questions []qQuestion `json:"questions"`
}

type qOutcome struct {
	ID          string             `json:"id"`
	Title       string             `json:"title"`
	Description string             `json:"description"`
	Image       *string            `json:"image,omitempty"`
	Radar       map[string]float64 `json:"radar,omitempty"`
}

type qQuestion struct {
	ID          string       `json:"id"`
	Prompt      string       `json:"prompt"`
	Format      string       `json:"format"`
	Options     []qOption    `json:"options,omitempty"`
	Min         *int         `json:"min,omitempty"`
	Max         *int         `json:"max,omitempty"`
	LeftLabel   string       `json:"leftLabel,omitempty"`
	RightLabel  string       `json:"rightLabel,omitempty"`
	StepLabels  []qStepLabel `json:"stepLabels,omitempty"`
	Placeholder string       `json:"placeholder,omitempty"`
}

type qOption struct {
	ID      string         `json:"id"`
	Label   string         `json:"label"`
	Weights map[string]int `json:"weights,omitempty"`
}

type qStepLabel struct {
	From    int            `json:"from"`
	To      int            `json:"to"`
	Label   string         `json:"label"`
	Weights map[string]int `json:"weights,omitempty"`
}

type questionnaireBody struct {
	Title      *string          `json:"title"`
	Summary    *string          `json:"summary"`
	Banner     *string          `json:"banner"`
	Tags       []string         `json:"tags"`
	Kind       *string          `json:"kind"`
	Definition json.RawMessage  `json:"definition"`
	Access     *[]accessFieldIn `json:"access"`
}

type existingSubmission struct {
	ID            int             `db:"id"`
	ShareToken    string          `db:"share_token"`
	Answers       json.RawMessage `db:"answers"`
	OutcomeID     *string         `db:"outcome_id"`
	OutcomeScores json.RawMessage `db:"outcome_scores"`
}

type statsSubmission struct {
	ID         int             `json:"id" db:"id"`
	Nickname   *string         `json:"nickname" db:"nickname"`
	Answers    json.RawMessage `json:"answers" db:"answers"`
	OutcomeID  *string         `json:"outcome_id" db:"outcome_id"`
	ShareToken string          `json:"share_token" db:"share_token"`
	CreatedAt  time.Time       `json:"created_at" db:"created_at"`
	UpdatedAt  time.Time       `json:"updated_at" db:"updated_at"`
}

func parseDefinition(raw json.RawMessage) qDefinition {
	var def qDefinition
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &def)
	}
	if def.Questions == nil {
		def.Questions = []qQuestion{}
	}
	if def.Outcomes == nil {
		def.Outcomes = []qOutcome{}
	}
	return def
}

func enrichQuestionnaire(item *questionnaireRow) {
	def := parseDefinition(item.Definition)
	item.QuestionCount = len(def.Questions)
	item.OutcomeCount = len(def.Outcomes)
	if item.QuestionCount > 0 {
		item.EstMinutes = int(math.Max(1, math.Ceil(float64(item.QuestionCount)*0.5)))
	}
	fields := parseAccess(item.AccessRaw)
	item.Private = accessIsPrivate(fields)
	if item.Private {
		item.Access = publicAccess(fields)
	}
}

func presentQuestionnaire(item *questionnaireRow, reveal bool) {
	enrichQuestionnaire(item)
	if item.Private && !reveal {
		item.Definition = nil
	}
}

func hidePrivateQuestionnaireMeta(item *questionnaireRow) {
	if !item.Private {
		return
	}
	item.Summary = nil
}

func normalizeKind(k string) string {
	k = strings.ToLower(strings.TrimSpace(k))
	if k == "test" {
		return "test"
	}
	return "survey"
}

func newShareToken() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}

func normalizeNickname(s *string) *string {
	if s == nil {
		return nil
	}
	n := strings.TrimSpace(*s)
	if n == "" {
		return nil
	}
	runes := []rune(n)
	if len(runes) > 20 {
		n = string(runes[:20])
	}
	return &n
}

func scoreTest(def qDefinition, answers map[string]json.RawMessage) (winnerID string, scores map[string]float64) {
	totals := make(map[string]int)
	for _, o := range def.Outcomes {
		if o.ID != "" {
			totals[o.ID] = 0
		}
	}
	for _, q := range def.Questions {
		raw, ok := answers[q.ID]
		if !ok {
			continue
		}
		switch q.Format {
		case "radio":
			var optID string
			if json.Unmarshal(raw, &optID) != nil {
				continue
			}
			for _, opt := range q.Options {
				if opt.ID == optID {
					for oid, w := range opt.Weights {
						totals[oid] += w
					}
				}
			}
		case "checkbox":
			var ids []string
			if json.Unmarshal(raw, &ids) != nil {
				continue
			}
			for _, optID := range ids {
				for _, opt := range q.Options {
					if opt.ID == optID {
						for oid, w := range opt.Weights {
							totals[oid] += w
						}
					}
				}
			}
		case "slider":
			var val float64
			if json.Unmarshal(raw, &val) != nil {
				var iv int
				if json.Unmarshal(raw, &iv) != nil {
					continue
				}
				val = float64(iv)
			}
			iv := int(math.Round(val))
			for _, step := range q.StepLabels {
				if iv >= step.From && iv <= step.To {
					for oid, w := range step.Weights {
						totals[oid] += w
					}
					break
				}
			}
		}
	}
	maxTotal := 0
	sum := 0
	for _, v := range totals {
		sum += v
		if v > maxTotal {
			maxTotal = v
		}
	}
	ids := make([]string, 0, len(totals))
	for _, o := range def.Outcomes {
		if _, ok := totals[o.ID]; ok && o.ID != "" {
			ids = append(ids, o.ID)
		}
	}
	scores = make(map[string]float64, len(totals))
	if maxTotal <= 0 {
		for oid := range totals {
			scores[oid] = 0
		}
	} else if len(ids) == 2 {
		a, b := ids[0], ids[1]
		scores[a] = math.Round(float64(totals[a])/float64(sum)*1000) / 10
		scores[b] = math.Round((100-scores[a])*10) / 10
	} else {
		for oid, v := range totals {
			scores[oid] = math.Round(float64(v)/float64(maxTotal)*1000) / 10
		}
	}
	winnerID = ""
	best := math.Inf(-1)
	for oid, pct := range scores {
		if pct > best {
			best = pct
			winnerID = oid
		}
	}
	return winnerID, scores
}

func validateAnswers(def qDefinition, answers map[string]json.RawMessage) bool {
	for _, q := range def.Questions {
		raw, ok := answers[q.ID]
		if q.Format == "text" {
			continue
		}
		if !ok {
			return false
		}
		switch q.Format {
		case "radio":
			var s string
			if json.Unmarshal(raw, &s) != nil || s == "" {
				return false
			}
		case "checkbox":
			var ids []string
			if json.Unmarshal(raw, &ids) != nil || len(ids) == 0 {
				return false
			}
		case "slider":
			var v float64
			if json.Unmarshal(raw, &v) != nil {
				var i int
				if json.Unmarshal(raw, &i) != nil {
					return false
				}
			}
		}
	}
	return true
}

type qStats struct {
	Completions   int                        `json:"completions"`
	OutcomeWins   map[string]int             `json:"outcome_wins,omitempty"`
	OutcomeSums   map[string]float64         `json:"outcome_sums,omitempty"`
	QuestionStats map[string]json.RawMessage `json:"questions,omitempty"`
}

func parseStats(raw json.RawMessage) qStats {
	var s qStats
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &s)
	}
	if s.OutcomeWins == nil {
		s.OutcomeWins = map[string]int{}
	}
	if s.OutcomeSums == nil {
		s.OutcomeSums = map[string]float64{}
	}
	if s.QuestionStats == nil {
		s.QuestionStats = map[string]json.RawMessage{}
	}
	return s
}

func statsApplySubmission(stats *qStats, def qDefinition, kind string, answers map[string]json.RawMessage, outcomeID string, outcomeScores map[string]float64, delta int) {
	if delta == 0 {
		return
	}
	stats.Completions += delta
	if stats.Completions < 0 {
		stats.Completions = 0
	}
	if kind == "test" && outcomeID != "" {
		stats.OutcomeWins[outcomeID] += delta
		if stats.OutcomeWins[outcomeID] < 0 {
			stats.OutcomeWins[outcomeID] = 0
		}
		for oid, pct := range outcomeScores {
			stats.OutcomeSums[oid] += pct * float64(delta)
		}
	}
	for _, q := range def.Questions {
		raw, ok := answers[q.ID]
		if !ok {
			continue
		}
		var qs map[string]any
		if prev, ok := stats.QuestionStats[q.ID]; ok && len(prev) > 0 {
			_ = json.Unmarshal(prev, &qs)
		}
		if qs == nil {
			qs = map[string]any{}
		}
		switch q.Format {
		case "radio":
			qs["format"] = "radio"
			counts, _ := qs["counts"].(map[string]any)
			if counts == nil {
				counts = map[string]any{}
			}
			var optID string
			_ = json.Unmarshal(raw, &optID)
			if optID != "" {
				n, _ := counts[optID].(float64)
				counts[optID] = n + float64(delta)
				if counts[optID].(float64) < 0 {
					counts[optID] = float64(0)
				}
			}
			qs["counts"] = counts
			resp, _ := qs["responses"].(float64)
			qs["responses"] = resp + float64(delta)
		case "checkbox":
			qs["format"] = "checkbox"
			counts, _ := qs["counts"].(map[string]any)
			if counts == nil {
				counts = map[string]any{}
			}
			var ids []string
			_ = json.Unmarshal(raw, &ids)
			for _, optID := range ids {
				n, _ := counts[optID].(float64)
				counts[optID] = n + float64(delta)
				if counts[optID].(float64) < 0 {
					counts[optID] = float64(0)
				}
			}
			qs["counts"] = counts
			resp, _ := qs["responses"].(float64)
			qs["responses"] = resp + float64(delta)
		case "slider":
			qs["format"] = "slider"
			var val float64
			_ = json.Unmarshal(raw, &val)
			sum, _ := qs["sum"].(float64)
			qs["sum"] = sum + val*float64(delta)
			resp, _ := qs["responses"].(float64)
			newResp := resp + float64(delta)
			qs["responses"] = newResp
			if newResp > 0 {
				qs["avg"] = qs["sum"].(float64) / newResp
			}
		case "text":
			qs["format"] = "text"
			var text string
			_ = json.Unmarshal(raw, &text)
			text = strings.TrimSpace(text)
			if text != "" && delta > 0 {
				var recent []string
				if prev, ok := qs["recent"].([]any); ok {
					for _, x := range prev {
						if s, ok := x.(string); ok {
							recent = append(recent, s)
						}
					}
				}
				recent = append([]string{text}, recent...)
				if len(recent) > 30 {
					recent = recent[:30]
				}
				qs["recent"] = recent
			}
			resp, _ := qs["responses"].(float64)
			qs["responses"] = resp + float64(delta)
		}
		b, _ := json.Marshal(qs)
		stats.QuestionStats[q.ID] = b
	}
}

func communityAverages(stats qStats, def qDefinition) map[string]float64 {
	out := make(map[string]float64)
	n := float64(stats.Completions)
	if n <= 0 {
		for _, o := range def.Outcomes {
			out[o.ID] = 0
		}
		return out
	}
	for _, o := range def.Outcomes {
		sum := stats.OutcomeSums[o.ID]
		out[o.ID] = math.Round(sum/n*10) / 10
	}
	return out
}

func nullableOutcome(id string) *string {
	if id == "" {
		return nil
	}
	return &id
}

func findOutcome(def qDefinition, id *string) *qOutcome {
	if id == nil {
		return nil
	}
	for i := range def.Outcomes {
		if def.Outcomes[i].ID == *id {
			return &def.Outcomes[i]
		}
	}
	return nil
}

func QuestionnairesList(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	short := r.URL.Query().Has("short")
	rows, err := db.Query(r.Context(),
		`SELECT `+questionnaireSelect+` FROM questionnaires ORDER BY created_at DESC`)
	if err != nil {
		log.Printf("questionnaires list: %v", err)
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	defer rows.Close()
	items, err := pgx.CollectRows(rows, pgx.RowToStructByName[questionnaireRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	if items == nil {
		items = []questionnaireRow{}
	}
	for i := range items {
		presentQuestionnaire(&items[i], false)
		items[i].Access = nil
		if short {
			items[i].Definition = nil
		}
	}
	httputil.OK(w, map[string]any{"ok": true, "items": items})
}

func QuestionnairesGet(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(),
		`SELECT `+questionnaireSelect+` FROM questionnaires WHERE id = $1`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	item, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[questionnaireRow])
	if err != nil {
		if err == pgx.ErrNoRows {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	reveal := isAdminRequest(r)
	presentQuestionnaire(&item, reveal)
	if item.Private && !reveal {
		hidePrivateQuestionnaireMeta(&item)
	}
	httputil.OK(w, map[string]any{"ok": true, "item": item})
}

func QuestionnairesUnlock(w http.ResponseWriter, r *http.Request) {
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
		`SELECT `+questionnaireSelect+` FROM questionnaires WHERE id = $1`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	item, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[questionnaireRow])
	if err != nil {
		if err == pgx.ErrNoRows {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	fields := parseAccess(item.AccessRaw)
	if !answersUnlock(fields, body.Answers) {
		httputil.Error(w, http.StatusForbidden, "wrong data")
		return
	}
	presentQuestionnaire(&item, true)
	httputil.OK(w, map[string]any{"ok": true, "item": item})
}

func QuestionnairesSubmit(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	qid := r.PathValue("id")
	var body struct {
		Answers  map[string]json.RawMessage `json:"answers"`
		Nickname *string                    `json:"nickname"`
	}
	if err := httputil.DecodeJSON(r, &body); err != nil || body.Answers == nil {
		httputil.Error(w, http.StatusBadRequest, "Bad request")
		return
	}
	ip := httputil.ClientIP(r)
	if ip == "" {
		httputil.Error(w, http.StatusBadRequest, "could not determine client")
		return
	}
	nickname := normalizeNickname(body.Nickname)

	rows, err := db.Query(r.Context(),
		`SELECT `+questionnaireSelect+` FROM questionnaires WHERE id = $1`, qid)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	item, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[questionnaireRow])
	if err != nil {
		if err == pgx.ErrNoRows {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	fields := parseAccess(item.AccessRaw)
	if accessIsPrivate(fields) {
		httputil.Error(w, http.StatusForbidden, "unlock required")
		return
	}
	def := parseDefinition(item.Definition)
	if !validateAnswers(def, body.Answers) {
		httputil.Error(w, http.StatusBadRequest, "incomplete answers")
		return
	}
	answersJSON, _ := json.Marshal(body.Answers)

	var outcomeID string
	var outcomeScores map[string]float64
	if item.Kind == "test" {
		outcomeID, outcomeScores = scoreTest(def, body.Answers)
	}
	scoresJSON, _ := json.Marshal(outcomeScores)

	existingRows, err := db.Query(r.Context(),
		`SELECT id, share_token, answers, outcome_id, outcome_scores
		 FROM questionnaire_submissions WHERE questionnaire_id = $1 AND ip_address = $2`,
		qid, ip)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	existing, exErr := pgx.CollectOneRow(existingRows, pgx.RowToStructByName[existingSubmission])
	isUpdate := exErr == nil

	stats := parseStats(item.StatsRaw)
	token := ""
	if isUpdate {
		var oldAnswers map[string]json.RawMessage
		_ = json.Unmarshal(existing.Answers, &oldAnswers)
		var oldScores map[string]float64
		_ = json.Unmarshal(existing.OutcomeScores, &oldScores)
		oldOutcome := ""
		if existing.OutcomeID != nil {
			oldOutcome = *existing.OutcomeID
		}
		statsApplySubmission(&stats, def, item.Kind, oldAnswers, oldOutcome, oldScores, -1)

		upRows, err := db.Query(r.Context(),
			`UPDATE questionnaire_submissions
			 SET answers = $1, nickname = $2, outcome_id = $3, outcome_scores = $4, updated_at = NOW()
			 WHERE id = $5`,
			string(answersJSON), nickname, nullableOutcome(outcomeID), string(scoresJSON), existing.ID)
		if err != nil {
			log.Printf("questionnaires submit update: %v", err)
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}
		upRows.Close()
		token = existing.ShareToken
	} else {
		token = newShareToken()
		insRows, err := db.Query(r.Context(),
			`INSERT INTO questionnaire_submissions
			 (questionnaire_id, ip_address, nickname, answers, outcome_id, outcome_scores, share_token)
			 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
			qid, ip, nickname, string(answersJSON), nullableOutcome(outcomeID), string(scoresJSON), token)
		if err != nil {
			log.Printf("questionnaires submit insert: %v", err)
			httputil.Error(w, http.StatusInternalServerError, "Internal server error")
			return
		}
		insRows.Close()
	}

	statsApplySubmission(&stats, def, item.Kind, body.Answers, outcomeID, outcomeScores, 1)
	statsJSON, _ := json.Marshal(stats)
	upStats, _ := db.Query(r.Context(),
		`UPDATE questionnaires SET stats = $1, updated_at = NOW() WHERE id = $2`, string(statsJSON), qid)
	if upStats != nil {
		upStats.Close()
	}

	resp := map[string]any{
		"ok":      true,
		"token":   token,
		"kind":    item.Kind,
		"updated": isUpdate,
	}
	if item.Kind == "test" {
		resp["outcome_id"] = outcomeID
		resp["outcome_scores"] = outcomeScores
	}
	httputil.OK(w, resp)
}

func QuestionnairesResult(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	qid := r.PathValue("id")
	token := r.PathValue("token")
	rows, err := db.Query(r.Context(),
		`SELECT `+questionnaireSelect+` FROM questionnaires WHERE id = $1`, qid)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	item, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[questionnaireRow])
	if err != nil {
		if err == pgx.ErrNoRows {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	subRows, err := db.Query(r.Context(),
		`SELECT nickname, answers, outcome_id, outcome_scores, created_at, updated_at
		 FROM questionnaire_submissions
		 WHERE questionnaire_id = $1 AND share_token = $2`, qid, token)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	sub, err := pgx.CollectOneRow(subRows, pgx.RowToStructByName[struct {
		Nickname      *string         `json:"nickname"`
		Answers       json.RawMessage `json:"answers"`
		OutcomeID     *string         `json:"outcome_id"`
		OutcomeScores json.RawMessage `json:"outcome_scores"`
		CreatedAt     time.Time       `json:"created_at"`
		UpdatedAt     time.Time       `json:"updated_at"`
	}])
	if err != nil {
		if err == pgx.ErrNoRows {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	presentQuestionnaire(&item, true)
	def := parseDefinition(item.Definition)
	stats := parseStats(item.StatsRaw)
	comm := communityAverages(stats, def)

	var scores map[string]float64
	_ = json.Unmarshal(sub.OutcomeScores, &scores)
	outcome := findOutcome(def, sub.OutcomeID)

	httputil.OK(w, map[string]any{
		"ok":                 true,
		"item":               item,
		"submission":         sub,
		"outcome":            outcome,
		"outcome_scores":     scores,
		"community_averages": comm,
	})
}

func QuestionnairesStats(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	if !isAdminRequest(r) {
		httputil.Error(w, http.StatusUnauthorized, "Unauthorized")
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(),
		`SELECT `+questionnaireSelect+` FROM questionnaires WHERE id = $1`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	item, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[questionnaireRow])
	if err != nil {
		if err == pgx.ErrNoRows {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	stats := parseStats(item.StatsRaw)
	def := parseDefinition(item.Definition)

	subRows, err := db.Query(r.Context(),
		`SELECT id, nickname, answers, outcome_id, share_token, created_at, updated_at
		 FROM questionnaire_submissions
		 WHERE questionnaire_id = $1
		 ORDER BY created_at DESC`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	defer subRows.Close()
	subs, err := pgx.CollectRows(subRows, pgx.RowToStructByName[statsSubmission])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	if subs == nil {
		subs = []statsSubmission{}
	}

	httputil.OK(w, map[string]any{
		"ok":                 true,
		"item":               item,
		"stats":              stats,
		"community_averages": communityAverages(stats, def),
		"completions":        subs,
	})
}

func QuestionnairesSubmissionDelete(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	qid := r.PathValue("id")
	sid := r.PathValue("sid")

	qRows, err := db.Query(r.Context(),
		`SELECT `+questionnaireSelect+` FROM questionnaires WHERE id = $1`, qid)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	item, err := pgx.CollectOneRow(qRows, pgx.RowToStructByName[questionnaireRow])
	if err != nil {
		if err == pgx.ErrNoRows {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}

	subRows, err := db.Query(r.Context(),
		`SELECT id, share_token, answers, outcome_id, outcome_scores
		 FROM questionnaire_submissions
		 WHERE questionnaire_id = $1 AND id = $2`, qid, sid)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	sub, err := pgx.CollectOneRow(subRows, pgx.RowToStructByName[existingSubmission])
	if err != nil {
		if err == pgx.ErrNoRows {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}

	var answers map[string]json.RawMessage
	_ = json.Unmarshal(sub.Answers, &answers)
	var scores map[string]float64
	_ = json.Unmarshal(sub.OutcomeScores, &scores)
	outcomeID := ""
	if sub.OutcomeID != nil {
		outcomeID = *sub.OutcomeID
	}

	stats := parseStats(item.StatsRaw)
	def := parseDefinition(item.Definition)
	statsApplySubmission(&stats, def, item.Kind, answers, outcomeID, scores, -1)
	statsJSON, _ := json.Marshal(stats)

	delRows, err := db.Query(r.Context(),
		`DELETE FROM questionnaire_submissions WHERE id = $1 AND questionnaire_id = $2 RETURNING id`,
		sid, qid)
	if err != nil {
		httputil.Internal(w, err)
		return
	}
	defer delRows.Close()
	var deleted int
	if !delRows.Next() {
		httputil.Error(w, http.StatusNotFound, "Not found")
		return
	}
	if err := delRows.Scan(&deleted); err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}

	upStats, err := db.Query(r.Context(),
		`UPDATE questionnaires SET stats = $1, updated_at = NOW() WHERE id = $2`, string(statsJSON), qid)
	if err != nil {
		log.Printf("questionnaires submission delete stats: %v", err)
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	upStats.Close()

	httputil.OK(w, map[string]any{"ok": true, "message": "Completion " + strconv.Itoa(deleted) + " deleted"})
}

func QuestionnairesCreate(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	var body questionnaireBody
	if err := httputil.DecodeJSON(r, &body); err != nil || body.Title == nil || strings.TrimSpace(*body.Title) == "" {
		httputil.Error(w, http.StatusBadRequest, "title is required")
		return
	}
	banner, err := urls.ValidateOptionalURL(body.Banner, "banner")
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	kind := "survey"
	if body.Kind != nil {
		kind = normalizeKind(*body.Kind)
	}
	defJSON := body.Definition
	if len(defJSON) == 0 {
		defJSON = json.RawMessage(`{"questions":[],"outcomes":[]}`)
	}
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
		`INSERT INTO questionnaires (title, summary, banner, tags, kind, definition, access)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)
		 RETURNING `+questionnaireSelect,
		*body.Title, body.Summary, banner, body.Tags, kind, string(defJSON), accessJSON)
	if err != nil {
		log.Printf("questionnaires create: %v", err)
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[questionnaireRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	presentQuestionnaire(&saved, true)
	httputil.OK(w, map[string]any{"ok": true, "saved": saved})
}

func QuestionnairesPatch(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	var body questionnaireBody
	if err := httputil.DecodeJSON(r, &body); err != nil {
		httputil.Error(w, http.StatusBadRequest, "Bad request")
		return
	}
	rows, err := db.Query(r.Context(),
		`SELECT `+questionnaireSelect+` FROM questionnaires WHERE id = $1`, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	cur, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[questionnaireRow])
	if err != nil {
		if err == pgx.ErrNoRows {
			httputil.Error(w, http.StatusNotFound, "Not found")
			return
		}
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	title := cur.Title
	if body.Title != nil {
		title = *body.Title
	}
	summary := cur.Summary
	if body.Summary != nil {
		summary = body.Summary
	}
	banner := cur.Banner
	if body.Banner != nil {
		banner, err = urls.ValidateOptionalURL(body.Banner, "banner")
		if err != nil {
			httputil.Error(w, http.StatusBadRequest, err.Error())
			return
		}
	}
	tags := cur.Tags
	if body.Tags != nil {
		tags = body.Tags
	}
	kind := cur.Kind
	if body.Kind != nil {
		kind = normalizeKind(*body.Kind)
	}
	defJSON := cur.Definition
	if len(body.Definition) > 0 {
		defJSON = body.Definition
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
		`UPDATE questionnaires SET title=$1, summary=$2, banner=$3, tags=$4, kind=$5, definition=$6, access=$7, updated_at=NOW()
		 WHERE id=$8 RETURNING `+questionnaireSelect,
		title, summary, banner, tags, kind, string(defJSON), accessJSON, id)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	saved, err := pgx.CollectOneRow(rows, pgx.RowToStructByName[questionnaireRow])
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "Internal server error")
		return
	}
	presentQuestionnaire(&saved, true)
	httputil.OK(w, map[string]any{"ok": true, "saved": saved})
}

func QuestionnairesDelete(w http.ResponseWriter, r *http.Request) {
	if !requireDB(w, r) {
		return
	}
	id := r.PathValue("id")
	rows, err := db.Query(r.Context(), `DELETE FROM questionnaires WHERE id = $1 RETURNING id`, id)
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
	httputil.OK(w, map[string]any{"ok": true, "message": "Questionnaire " + strconv.Itoa(deletedID) + " deleted"})
}
