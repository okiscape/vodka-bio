package routes

import (
	"encoding/json"
	"testing"
)

func raw(v any) json.RawMessage {
	b, _ := json.Marshal(v)
	return b
}

func ans(m map[string]any) map[string]json.RawMessage {
	out := make(map[string]json.RawMessage, len(m))
	for k, v := range m {
		out[k] = raw(v)
	}
	return out
}

func qDef() qDefinition {
	return qDefinition{
		Outcomes: []qOutcome{{ID: "A", Title: "alpha"}, {ID: "B", Title: "beta"}},
		Questions: []qQuestion{
			{
				ID:     "r1",
				Format: "radio",
				Options: []qOption{
					{ID: "o1", Weights: map[string]int{"A": 2}},
					{ID: "o2", Weights: map[string]int{"B": 5}},
				},
			},
			{
				ID:     "c1",
				Format: "checkbox",
				Options: []qOption{
					{ID: "x", Weights: map[string]int{"A": 3}},
					{ID: "y", Weights: map[string]int{"B": 1}},
				},
			},
			{
				ID:     "s1",
				Format: "slider",
				StepLabels: []qStepLabel{
					{From: 0, To: 2, Weights: map[string]int{"A": 4}},
					{From: 3, To: 5, Weights: map[string]int{"B": 4}},
				},
			},
			{ID: "t1", Format: "text"},
		},
	}
}

func TestValidateAnswers(t *testing.T) {
	def := qDef()
	ok := ans(map[string]any{"r1": "o1", "c1": []string{"x"}, "s1": 2})
	if !validateAnswers(def, ok) {
		t.Fatal("complete answers")
	}
	if !validateAnswers(def, ans(map[string]any{"r1": "o1", "c1": []string{"x"}, "s1": 1, "t1": "hi"})) {
		t.Fatal("text is optional extra")
	}
	if validateAnswers(def, ans(map[string]any{"c1": []string{"x"}, "s1": 1})) {
		t.Fatal("missing radio")
	}
	if validateAnswers(def, ans(map[string]any{"r1": "", "c1": []string{"x"}, "s1": 1})) {
		t.Fatal("empty radio")
	}
	if validateAnswers(def, ans(map[string]any{"r1": "o1", "c1": []string{}, "s1": 1})) {
		t.Fatal("empty checkbox")
	}
	if validateAnswers(def, ans(map[string]any{"r1": "o1", "c1": []string{"x"}, "s1": "nope"})) {
		t.Fatal("bad slider")
	}
	if !validateAnswers(def, ans(map[string]any{"r1": "o1", "c1": []string{"x"}, "s1": 0})) {
		t.Fatal("slider int 0")
	}
}

func TestScoreTest(t *testing.T) {
	def := qDef()
	winner, scores := scoreTest(def, ans(map[string]any{
		"r1": "o2",
		"c1": []string{"y"},
		"s1": 4,
	}))
	if winner != "B" {
		t.Fatalf("winner %s", winner)
	}
	if scores["B"] != 100 {
		t.Fatalf("B score %v", scores["B"])
	}
	if scores["A"] != 0 {
		t.Fatalf("A score %v", scores["A"])
	}

	winner, scores = scoreTest(def, ans(map[string]any{
		"r1": "o1",
		"c1": []string{"x"},
		"s1": 1,
	}))
	if winner != "A" {
		t.Fatalf("winner %s", winner)
	}
	if scores["A"] != 100 {
		t.Fatalf("A score %v", scores["A"])
	}

	winner, scores = scoreTest(def, map[string]json.RawMessage{})
	if scores["A"] != 0 || scores["B"] != 0 {
		t.Fatalf("empty answers scores %+v", scores)
	}
	if winner != "A" && winner != "B" {
		t.Fatalf("tie winner %s", winner)
	}

	tie := qDefinition{
		Outcomes: []qOutcome{{ID: "A", Title: "alpha"}, {ID: "B", Title: "beta"}},
		Questions: []qQuestion{
			{
				ID:     "r1",
				Format: "radio",
				Options: []qOption{
					{ID: "o1", Weights: map[string]int{"A": 3, "B": 3}},
				},
			},
		},
	}
	_, scores = scoreTest(tie, ans(map[string]any{"r1": "o1"}))
	if scores["A"] != 50 || scores["B"] != 50 {
		t.Fatalf("equal weights scores %+v", scores)
	}
	if scores["A"]+scores["B"] != 100 {
		t.Fatalf("two-outcome sum %v", scores["A"]+scores["B"])
	}
}

func TestNormalizeNickname(t *testing.T) {
	if normalizeNickname(nil) != nil {
		t.Fatal("nil")
	}
	empty := "   "
	if normalizeNickname(&empty) != nil {
		t.Fatal("blank")
	}
	n := "  bob  "
	got := normalizeNickname(&n)
	if got == nil || *got != "bob" {
		t.Fatalf("trim %v", got)
	}
	long := "абвгдеёжзийклмнопрстuvwxyz"
	got = normalizeNickname(&long)
	if got == nil || len([]rune(*got)) != 20 {
		t.Fatalf("truncate %q", ptrStr(got))
	}
}

func ptrStr(s *string) string {
	if s == nil {
		return "<nil>"
	}
	return *s
}

func TestStatsApplyAndAverages(t *testing.T) {
	def := qDef()
	st := parseStats(nil)
	answers := ans(map[string]any{"r1": "o1", "c1": []string{"x", "y"}, "s1": 2, "t1": "hello"})
	statsApplySubmission(&st, def, "test", answers, "A", map[string]float64{"A": 100, "B": 10}, 1)
	if st.Completions != 1 {
		t.Fatalf("completions %d", st.Completions)
	}
	if st.OutcomeWins["A"] != 1 {
		t.Fatal("wins")
	}
	avg := communityAverages(st, def)
	if avg["A"] != 100 || avg["B"] != 10 {
		t.Fatalf("avg %+v", avg)
	}

	var radio map[string]any
	_ = json.Unmarshal(st.QuestionStats["r1"], &radio)
	counts, _ := radio["counts"].(map[string]any)
	if counts["o1"].(float64) != 1 {
		t.Fatalf("radio counts %+v", counts)
	}

	var box map[string]any
	_ = json.Unmarshal(st.QuestionStats["c1"], &box)
	cc, _ := box["counts"].(map[string]any)
	if cc["x"].(float64) != 1 || cc["y"].(float64) != 1 {
		t.Fatalf("checkbox counts %+v", cc)
	}

	var sl map[string]any
	_ = json.Unmarshal(st.QuestionStats["s1"], &sl)
	if sl["avg"].(float64) != 2 {
		t.Fatalf("slider avg %v", sl["avg"])
	}

	var tx map[string]any
	_ = json.Unmarshal(st.QuestionStats["t1"], &tx)
	recent, _ := tx["recent"].([]any)
	if len(recent) != 1 || recent[0] != "hello" {
		t.Fatalf("text recent %+v", recent)
	}

	statsApplySubmission(&st, def, "test", answers, "A", map[string]float64{"A": 100, "B": 10}, -1)
	if st.Completions != 0 {
		t.Fatalf("unapply completions %d", st.Completions)
	}
	if st.OutcomeWins["A"] != 0 {
		t.Fatalf("unapply wins %d", st.OutcomeWins["A"])
	}

	zero := communityAverages(parseStats(nil), def)
	if zero["A"] != 0 || zero["B"] != 0 {
		t.Fatalf("zero avg %+v", zero)
	}
}

func TestPresentQuestionnairePrivate(t *testing.T) {
	def := json.RawMessage(`{"questions":[{"id":"q1","prompt":"secret","format":"text"}],"outcomes":[]}`)
	item := questionnaireRow{
		Definition: def,
		Summary:    strPtr("sum"),
		AccessRaw:  json.RawMessage(`[{"id":"f1","hint":"pw","case_sensitive":true,"hashes":["abc"]}]`),
	}
	presentQuestionnaire(&item, false)
	if !item.Private {
		t.Fatal("expected private")
	}
	if item.Definition != nil {
		t.Fatal("definition leaked")
	}
	hidePrivateQuestionnaireMeta(&item)
	if item.Summary != nil {
		t.Fatal("summary leaked")
	}

	item2 := questionnaireRow{
		Definition: def,
		AccessRaw:  json.RawMessage(`[{"id":"f1","hint":"pw","case_sensitive":true,"hashes":["abc"]}]`),
	}
	presentQuestionnaire(&item2, true)
	if item2.Definition == nil {
		t.Fatal("admin should see definition")
	}
	if item2.QuestionCount != 1 {
		t.Fatalf("question_count %d", item2.QuestionCount)
	}
}

func TestParseDefinitionAndKind(t *testing.T) {
	d := parseDefinition(nil)
	if d.Questions == nil || d.Outcomes == nil {
		t.Fatal("nil slices")
	}
	if normalizeKind("TEST") != "test" {
		t.Fatal("test kind")
	}
	if normalizeKind("whatever") != "survey" {
		t.Fatal("default survey")
	}
}

func TestFindOutcomeAndNicknameCap(t *testing.T) {
	def := qDef()
	id := "A"
	o := findOutcome(def, &id)
	if o == nil || o.Title != "alpha" {
		t.Fatal("find A")
	}
	if findOutcome(def, nil) != nil {
		t.Fatal("nil id")
	}
	miss := "nope"
	if findOutcome(def, &miss) != nil {
		t.Fatal("missing")
	}
	if nullableOutcome("") != nil {
		t.Fatal("empty outcome")
	}
	p := nullableOutcome("A")
	if p == nil || *p != "A" {
		t.Fatal("nullable")
	}
}

func strPtr(s string) *string { return &s }
