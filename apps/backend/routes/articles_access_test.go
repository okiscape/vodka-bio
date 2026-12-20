package routes

import "testing"

func TestAnswersUnlock(t *testing.T) {
	fields, err := mergeAccess(nil, []accessFieldIn{
		{Hint: "password", CaseSensitive: true, Secrets: []string{"Alpha", "Beta"}},
		{Hint: "year", CaseSensitive: false, Secrets: []string{"2024"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !accessIsPrivate(fields) {
		t.Fatal("expected private")
	}
	a, b := fields[0].ID, fields[1].ID
	if !answersUnlock(fields, map[string]string{a: "Alpha", b: "2024"}) {
		t.Fatal("Alpha + 2024")
	}
	if !answersUnlock(fields, map[string]string{a: "Beta", b: "2024"}) {
		t.Fatal("Beta + 2024")
	}
	if !answersUnlock(fields, map[string]string{a: "Beta", b: "2024"}) {
		t.Fatal("year case")
	}
	if answersUnlock(fields, map[string]string{a: "alpha", b: "2024"}) {
		t.Fatal("password should be case-sensitive")
	}
	if answersUnlock(fields, map[string]string{a: "Alpha", b: "2023"}) {
		t.Fatal("wrong year")
	}
	kept, err := mergeAccess(fields, []accessFieldIn{
		{ID: a, Hint: "password", CaseSensitive: true},
		{ID: b, Hint: "year", CaseSensitive: false},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !answersUnlock(kept, map[string]string{a: "Alpha", b: "2024"}) {
		t.Fatal("empty secrets should keep hashes")
	}
}
