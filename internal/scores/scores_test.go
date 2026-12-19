package scores

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

var diffs = []string{"super-easy", "easy", "normal", "hard", "super-hard", "insane"}

func open(t *testing.T, max int) (*Store, string) {
	t.Helper()
	p := filepath.Join(t.TempDir(), "scores.json")
	s, err := Open(p, max, diffs)
	if err != nil {
		t.Fatal(err)
	}
	return s, p
}

// clock returns a fake time source that advances one second per call.
func clock() func() time.Time {
	var mu sync.Mutex
	t := time.Date(2026, 12, 19, 12, 0, 0, 0, time.UTC)
	return func() time.Time {
		mu.Lock()
		defer mu.Unlock()
		t = t.Add(time.Second)
		return t
	}
}

func entry(name string, score int64, diff string) Entry {
	return Entry{Name: name, Score: score, Level: 3, Difficulty: diff, Raccoon: "bandit", XP: 120}
}

func TestSanitizeName(t *testing.T) {
	ok := map[string]string{
		"Rocky":                    "Rocky",
		"  Trash   Panda  ":        "Trash Panda",
		"Åsa Öberg":                "Åsa Öberg",
		"räk-smörgås_1.0":          "räk-smörgås_1.0",
		"O'Malley":                 "O'Malley",
		"tab\there":                "tab here",
		"bidi\u202eevil":           "bidievil",
		"zero\u200bwidth":          "zerowidth",
		"ctrl\x07bell":             "ctrlbell",
		"Ёжик":                     "Ёжик",
		"浣熊":                       "浣熊",
		"1234567890123456":         "1234567890123456",
		"\u202e\u202d  Bandit \n ": "Bandit",
	}
	for in, want := range ok {
		got, err := SanitizeName(in)
		if err != nil || got != want {
			t.Errorf("SanitizeName(%q) = %q, %v; want %q", in, got, err, want)
		}
	}
	for _, in := range []string{"", "   ", "\u202e", "12345678901234567", "<script>", "a/b", "semi;colon", "emoji🦝", "a\"b", "x\xffy"} {
		if got, err := SanitizeName(in); err == nil {
			t.Errorf("SanitizeName(%q) = %q, want error", in, got)
		} else if !errors.Is(err, ErrInvalid) {
			t.Errorf("SanitizeName(%q): error %v does not wrap ErrInvalid", in, err)
		}
	}
}

func TestValidation(t *testing.T) {
	s, _ := open(t, 10)
	bad := []Entry{
		{Name: "a", Score: -1, Level: 1, Difficulty: "easy", Raccoon: "r"},
		{Name: "a", Score: MaxScore + 1, Level: 1, Difficulty: "easy", Raccoon: "r"},
		{Name: "a", Score: 1, Level: 0, Difficulty: "easy", Raccoon: "r"},
		{Name: "a", Score: 1, Level: 41, Difficulty: "easy", Raccoon: "r"},
		{Name: "a", Score: 1, Level: 1, Difficulty: "medium", Raccoon: "r"},
		{Name: "a", Score: 1, Level: 1, Difficulty: "all", Raccoon: "r"},
		{Name: "a", Score: 1, Level: 1, Difficulty: "easy", Raccoon: ""},
		{Name: "a", Score: 1, Level: 1, Difficulty: "easy", Raccoon: "Bandit"},
		{Name: "a", Score: 1, Level: 1, Difficulty: "easy", Raccoon: strings.Repeat("r", 25)},
		{Name: "a", Score: 1, Level: 1, Difficulty: "easy", Raccoon: "r", XP: -5},
		{Name: "", Score: 1, Level: 1, Difficulty: "easy", Raccoon: "r"},
	}
	for _, e := range bad {
		if _, _, err := s.Add(e); !errors.Is(err, ErrInvalid) {
			t.Errorf("Add(%+v) = %v, want ErrInvalid", e, err)
		}
	}
	if _, _, err := s.Add(Entry{Name: "max", Score: MaxScore, Level: 40, Difficulty: "insane", Raccoon: "mega-boss-1"}); err != nil {
		t.Fatal(err)
	}
}

func TestOrderingRankAndTrim(t *testing.T) {
	s, _ := open(t, 3)
	s.now = clock()
	steps := []struct {
		name  string
		score int64
		rank  int
	}{
		{"a", 100, 1},
		{"b", 300, 1},
		{"c", 200, 2},
		{"d", 200, 3}, // tie: the older entry stays ahead
		{"e", 50, 0},  // list full, too low
		{"f", 1000, 1},
	}
	for _, st := range steps {
		e, rank, err := s.Add(entry(st.name, st.score, "normal"))
		if err != nil {
			t.Fatal(err)
		}
		if rank != st.rank {
			t.Fatalf("%s: rank %d, want %d", st.name, rank, st.rank)
		}
		if _, err := time.Parse(time.RFC3339, e.Date); err != nil || !strings.HasSuffix(e.Date, "Z") {
			t.Fatalf("date %q is not RFC 3339 UTC", e.Date)
		}
	}
	top, ok := s.Top("normal", 10)
	if !ok {
		t.Fatal("normal unknown")
	}
	var names []string
	for _, e := range top {
		names = append(names, e.Name)
	}
	if got := strings.Join(names, ","); got != "f,b,c" {
		t.Fatalf("top list %s, want f,b,c", got)
	}
	if l, _ := s.Top("normal", 1); len(l) != 1 || l[0].Name != "f" {
		t.Fatalf("limit: %+v", l)
	}
	if l, ok := s.Top("easy", 10); !ok || l == nil || len(l) != 0 {
		t.Fatalf("empty difficulty: %v %v", l, ok)
	}
	if _, ok := s.Top("medium", 10); ok {
		t.Fatal("unknown difficulty accepted")
	}
}

func TestAllMergesDifficulties(t *testing.T) {
	s, _ := open(t, 5)
	s.now = clock()
	for i, d := range diffs {
		if _, _, err := s.Add(entry(fmt.Sprintf("p%d", i), int64(100*(i+1)), d)); err != nil {
			t.Fatal(err)
		}
	}
	if _, _, err := s.Add(entry("tie", 600, "easy")); err != nil { // same score as p5, but newer
		t.Fatal(err)
	}
	all, _ := s.Top("all", 3)
	if len(all) != 3 || all[0].Name != "p5" || all[1].Name != "tie" || all[2].Name != "p4" {
		t.Fatalf("all: %+v", all)
	}
	for i := 1; i < len(all); i++ {
		if all[i].Score > all[i-1].Score {
			t.Fatal("not sorted")
		}
	}
}

func TestPersistence(t *testing.T) {
	s, p := open(t, 10)
	s.now = clock()
	if _, _, err := s.Add(entry("Åke", 4242, "hard")); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Add(entry("Bea", 99, "hard")); err != nil {
		t.Fatal(err)
	}
	st, err := os.Stat(p)
	if err != nil {
		t.Fatal(err)
	}
	if st.Mode().Perm() != 0o600 {
		t.Fatalf("file mode %v", st.Mode().Perm())
	}
	// no temporary files left behind
	ents, _ := os.ReadDir(filepath.Dir(p))
	if len(ents) != 1 {
		t.Fatalf("directory holds %d files", len(ents))
	}

	s2, err := Open(p, 10, diffs)
	if err != nil {
		t.Fatal(err)
	}
	a, _ := s.Top("hard", 10)
	b, _ := s2.Top("hard", 10)
	if fmt.Sprint(a) != fmt.Sprint(b) {
		t.Fatalf("round trip:\n%v\n%v", a, b)
	}

	// reopening with a smaller maximum trims
	s3, err := Open(p, 1, diffs)
	if err != nil {
		t.Fatal(err)
	}
	if l, _ := s3.Top("hard", 10); len(l) != 1 || l[0].Name != "Åke" {
		t.Fatalf("trim on load: %+v", l)
	}
	// Save on a clean store is a no-op; the trimmed store is written
	if err := s2.Save(); err != nil {
		t.Fatal(err)
	}
	if err := s3.Save(); err != nil {
		t.Fatal(err)
	}
	s4, err := Open(p, 10, diffs)
	if err != nil {
		t.Fatal(err)
	}
	if l, _ := s4.Top("hard", 10); len(l) != 1 {
		t.Fatalf("trimmed store not flushed: %+v", l)
	}

	// corrupt file is an error, not silently discarded
	if err := os.WriteFile(p, []byte("{nope"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := Open(p, 10, diffs); err == nil {
		t.Fatal("corrupt file accepted")
	}
}

func TestConcurrentAdds(t *testing.T) {
	s, p := open(t, 50)
	var wg sync.WaitGroup
	for g := 0; g < 8; g++ {
		wg.Add(1)
		go func(g int) {
			defer wg.Done()
			for i := 0; i < 20; i++ {
				if _, _, err := s.Add(entry(fmt.Sprintf("g%d-%d", g, i), int64(g*1000+i), diffs[i%len(diffs)])); err != nil {
					t.Error(err)
				}
				s.Top("all", 10)
			}
		}(g)
	}
	wg.Wait()
	total := 0
	for _, d := range diffs {
		l, _ := s.Top(d, 1000)
		total += len(l)
	}
	if total != 160 {
		t.Fatalf("%d entries kept, want 160", total)
	}
	s2, err := Open(p, 50, diffs)
	if err != nil {
		t.Fatal(err)
	}
	l1, _ := s.Top("all", 1000)
	l2, _ := s2.Top("all", 1000)
	if len(l1) != len(l2) || len(l1) != 160 {
		t.Fatalf("persisted %d of %d", len(l2), len(l1))
	}
}
