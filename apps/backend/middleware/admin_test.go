package middleware

import "testing"

func TestIsQuestionnairePublicPost(t *testing.T) {
	ok := []string{
		"/api/questionnaires/12/submit",
		"/api/questionnaires/12/unlock",
	}
	for _, p := range ok {
		if !isQuestionnairePublicPost(p) {
			t.Fatalf("want public %s", p)
		}
	}
	no := []string{
		"/api/questionnaires",
		"/api/questionnaires/12",
		"/api/questionnaires/12/stats",
		"/api/questionnaires/12/results/tok",
		"/api/articles/12/unlock",
	}
	for _, p := range no {
		if isQuestionnairePublicPost(p) {
			t.Fatalf("want private %s", p)
		}
	}
}
