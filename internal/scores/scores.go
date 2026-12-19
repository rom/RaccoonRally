// Package scores keeps the persistent top lists of Raccoon Rally, one per
// difficulty, in a single JSON file.
package scores

import (
	"cmp"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"
)

// Limits of a valid entry.
const (
	MaxScore    = 50_000_000
	MaxNameLen  = 16 // runes
	MaxLevel    = 40
	MaxXP       = 1_000_000_000
	fileVersion = 1
)

// Entry is one result.
type Entry struct {
	Name       string `json:"name"`
	Score      int64  `json:"score"`
	Level      int    `json:"level"`
	Difficulty string `json:"difficulty"`
	Raccoon    string `json:"raccoon"`
	XP         int64  `json:"xp"`
	Date       string `json:"date"` // RFC 3339, UTC
}

// ErrInvalid wraps every validation error.
var ErrInvalid = errors.New("invalid score")

var raccoonRe = regexp.MustCompile(`^[a-z0-9-]{1,24}$`)

// Store is a concurrency safe, file backed set of top lists.
type Store struct {
	mu           sync.Mutex
	path         string
	max          int
	difficulties []string
	lists        map[string][]Entry
	dirty        bool // memory differs from the file
	now          func() time.Time
}

type fileFormat struct {
	Version int                `json:"version"`
	Lists   map[string][]Entry `json:"lists"`
}

// Open loads the store from path (a missing file is an empty store).
// maxPerDifficulty entries are kept for each of the given difficulties.
func Open(path string, maxPerDifficulty int, difficulties []string) (*Store, error) {
	if maxPerDifficulty < 1 {
		return nil, errors.New("scores: maxPerDifficulty must be at least 1")
	}
	s := &Store{
		path: path, max: maxPerDifficulty, difficulties: slices.Clone(difficulties),
		lists: map[string][]Entry{}, now: time.Now,
	}
	b, err := os.ReadFile(path)
	switch {
	case errors.Is(err, os.ErrNotExist):
		return s, nil
	case err != nil:
		return nil, fmt.Errorf("scores: %w", err)
	}
	var f fileFormat
	if err := json.Unmarshal(b, &f); err != nil {
		return nil, fmt.Errorf("scores: %s: %w", path, err)
	}
	for d, l := range f.Lists {
		if !slices.Contains(s.difficulties, d) {
			continue // a difficulty that no longer exists
		}
		for _, e := range l {
			if ne, err := s.normalize(e); err == nil {
				ne.Date = e.Date
				if _, err := time.Parse(time.RFC3339, ne.Date); err != nil {
					ne.Date = time.Unix(0, 0).UTC().Format(time.RFC3339)
				}
				s.lists[d] = append(s.lists[d], ne)
			}
		}
		sortEntries(s.lists[d])
		if len(s.lists[d]) != len(l) {
			s.dirty = true // invalid entries dropped
		}
		if len(s.lists[d]) > s.max {
			s.lists[d] = s.lists[d][:s.max]
			s.dirty = true
		}
	}
	return s, nil
}

// SanitizeName cleans a player name: control and format characters
// (including bidi overrides) are removed, white space is collapsed and
// trimmed. The result must be 1..16 runes of letters, digits, spaces and
// - _ . ' (any script).
func SanitizeName(name string) (string, error) {
	if !utf8.ValidString(name) {
		return "", fmt.Errorf("%w: name is not valid UTF-8", ErrInvalid)
	}
	var b strings.Builder
	space := false
	for _, r := range name {
		switch {
		case unicode.IsSpace(r):
			space = true
			continue
		case unicode.Is(unicode.Cc, r) || unicode.Is(unicode.Cf, r) || unicode.Is(unicode.Co, r) ||
			unicode.Is(unicode.Cs, r) || r == utf8.RuneError:
			continue
		}
		if space && b.Len() > 0 {
			b.WriteByte(' ')
		}
		space = false
		b.WriteRune(r)
	}
	out := b.String()
	n := utf8.RuneCountInString(out)
	if n < 1 {
		return "", fmt.Errorf("%w: name is empty", ErrInvalid)
	}
	if n > MaxNameLen {
		return "", fmt.Errorf("%w: name is longer than %d characters", ErrInvalid, MaxNameLen)
	}
	for _, r := range out {
		if unicode.IsLetter(r) || unicode.IsDigit(r) || unicode.Is(unicode.Mn, r) || unicode.Is(unicode.Mc, r) {
			continue
		}
		if !strings.ContainsRune(" -_.'", r) {
			return "", fmt.Errorf("%w: name contains %q", ErrInvalid, r)
		}
	}
	return out, nil
}

// normalize validates e and returns the cleaned entry (Date not set).
func (s *Store) normalize(e Entry) (Entry, error) {
	name, err := SanitizeName(e.Name)
	if err != nil {
		return Entry{}, err
	}
	e.Name = name
	if e.Score < 0 || e.Score > MaxScore {
		return Entry{}, fmt.Errorf("%w: score must be 0..%d", ErrInvalid, MaxScore)
	}
	if e.Level < 1 || e.Level > MaxLevel {
		return Entry{}, fmt.Errorf("%w: level must be 1..%d", ErrInvalid, MaxLevel)
	}
	if !slices.Contains(s.difficulties, e.Difficulty) {
		return Entry{}, fmt.Errorf("%w: unknown difficulty %q", ErrInvalid, e.Difficulty)
	}
	if !raccoonRe.MatchString(e.Raccoon) {
		return Entry{}, fmt.Errorf("%w: raccoon must match [a-z0-9-]{1,24}", ErrInvalid)
	}
	if e.XP < 0 || e.XP > MaxXP {
		return Entry{}, fmt.Errorf("%w: xp must be 0..%d", ErrInvalid, MaxXP)
	}
	e.Date = ""
	return e, nil
}

// sortEntries orders by score (descending), then date (older first), then
// name for a stable result.
func sortEntries(l []Entry) {
	slices.SortStableFunc(l, func(a, b Entry) int {
		if c := cmp.Compare(b.Score, a.Score); c != 0 {
			return c
		}
		if c := cmp.Compare(a.Date, b.Date); c != 0 {
			return c
		}
		return cmp.Compare(a.Name, b.Name)
	})
}

// Add validates and records an entry. It returns the cleaned entry and its
// 1-based rank within its difficulty, or rank 0 when the entry is valid but
// did not make the kept list. The store is saved before Add returns.
func (s *Store) Add(e Entry) (Entry, int, error) {
	ne, err := s.normalize(e)
	if err != nil {
		return Entry{}, 0, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	ne.Date = s.now().UTC().Format(time.RFC3339)
	l := s.lists[ne.Difficulty]
	// Position after all entries that sort before it; ties go after the
	// existing (older) entries.
	pos, _ := slices.BinarySearchFunc(l, ne, func(a, b Entry) int {
		if a.Score > b.Score || (a.Score == b.Score && a.Date <= b.Date) {
			return -1
		}
		return 1
	})
	if pos >= s.max {
		return ne, 0, nil
	}
	l = slices.Insert(l, pos, ne)
	if len(l) > s.max {
		l = l[:s.max]
	}
	old := s.lists[ne.Difficulty]
	s.lists[ne.Difficulty] = l
	if err := s.saveLocked(); err != nil {
		s.lists[ne.Difficulty] = old
		return Entry{}, 0, err
	}
	return ne, pos + 1, nil
}

// Top returns up to limit entries of a difficulty, or of all difficulties
// merged when difficulty is "all". ok is false for an unknown difficulty.
func (s *Store) Top(difficulty string, limit int) (list []Entry, ok bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var out []Entry
	if difficulty == "all" {
		for _, d := range s.difficulties {
			out = append(out, s.lists[d]...)
		}
		sortEntries(out)
	} else {
		if !slices.Contains(s.difficulties, difficulty) {
			return nil, false
		}
		out = slices.Clone(s.lists[difficulty])
	}
	if limit >= 0 && len(out) > limit {
		out = out[:limit]
	}
	if out == nil {
		out = []Entry{}
	}
	return out, true
}

// Save writes the store to disk if it has unsaved changes. Add saves by
// itself, so this only matters after Open dropped or trimmed entries.
func (s *Store) Save() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.dirty {
		return nil
	}
	return s.saveLocked()
}

// saveLocked writes atomically: temporary file, fsync, rename, fsync of
// the directory.
func (s *Store) saveLocked() error {
	f := fileFormat{Version: fileVersion, Lists: s.lists}
	b, err := json.MarshalIndent(f, "", "  ")
	if err != nil {
		return err
	}
	dir := filepath.Dir(s.path)
	tmp, err := os.CreateTemp(dir, ".scores-*.tmp")
	if err != nil {
		return fmt.Errorf("scores: %w", err)
	}
	defer os.Remove(tmp.Name()) // no-op after a successful rename
	if err := tmp.Chmod(0o600); err != nil {
		tmp.Close()
		return fmt.Errorf("scores: %w", err)
	}
	if _, err := tmp.Write(append(b, '\n')); err != nil {
		tmp.Close()
		return fmt.Errorf("scores: %w", err)
	}
	if err := tmp.Sync(); err != nil {
		tmp.Close()
		return fmt.Errorf("scores: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("scores: %w", err)
	}
	if err := os.Rename(tmp.Name(), s.path); err != nil {
		return fmt.Errorf("scores: %w", err)
	}
	s.dirty = false
	if d, err := os.Open(dir); err == nil {
		_ = d.Sync()
		d.Close()
	}
	return nil
}
