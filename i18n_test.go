package raccoonrally

import (
	"encoding/json"
	"io/fs"
	"regexp"
	"slices"
	"strings"
	"testing"
)

// Every text the client uses exists in both languages, with the same
// placeholders.
func TestTranslations(t *testing.T) {
	load := func(lang string) map[string]string {
		b, err := Web.ReadFile("web/i18n/" + lang + ".json")
		if err != nil {
			t.Fatal(err)
		}
		var raw map[string]any
		if err := json.Unmarshal(b, &raw); err != nil {
			t.Fatal(err)
		}
		flat := map[string]string{}
		var walk func(prefix string, v any)
		walk = func(prefix string, v any) {
			switch v := v.(type) {
			case map[string]any:
				for k, e := range v {
					walk(strings.TrimPrefix(prefix+"."+k, "."), e)
				}
			case string:
				flat[prefix] = v
			default:
				t.Errorf("%s: %s is not a text", lang, prefix)
			}
		}
		walk("", raw)
		return flat
	}
	en, sv := load("en"), load("sv")

	placeholder := regexp.MustCompile(`\{\w+\}`)
	holders := func(s string) []string {
		p := placeholder.FindAllString(s, -1)
		slices.Sort(p)
		return p
	}
	for k, text := range en {
		switch other, ok := sv[k]; {
		case !ok || strings.TrimSpace(other) == "":
			t.Errorf("no Swedish text for %q", k)
		case !slices.Equal(holders(text), holders(other)):
			t.Errorf("%q: placeholders differ: %q, %q", k, text, other)
		}
	}
	for k := range sv {
		if _, ok := en[k]; !ok {
			t.Errorf("no English text for %q", k)
		}
	}

	used := regexp.MustCompile(`\bt\('([\w.]+)'`)
	err := fs.WalkDir(Web, "web/js", func(path string, d fs.DirEntry, err error) error {
		if err != nil || !strings.HasSuffix(path, ".js") {
			return err
		}
		src, err := Web.ReadFile(path)
		for _, m := range used.FindAllSubmatch(src, -1) {
			if _, ok := en[string(m[1])]; !ok {
				t.Errorf("%s uses unknown text %q", path, m[1])
			}
		}
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
}
