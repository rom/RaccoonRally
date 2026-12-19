// Tiny i18n: JSON dictionaries per language with {placeholder} substitution.
// Missing keys fall back to English, then to the key itself.

const dicts = {};
let lang = 'en';
export const LANGS = ['en', 'sv'];

export async function loadLang(l) {
  if (!LANGS.includes(l)) l = 'en';
  for (const x of new Set(['en', l])) {
    if (!dicts[x]) {
      const r = await fetch(`i18n/${x}.json`, { cache: 'no-cache' });
      dicts[x] = await r.json();
    }
  }
  lang = l;
  document.documentElement.lang = l;
}

export function getLang() { return lang; }

export function t(key, vars) {
  let s = dicts[lang]?.[key] ?? dicts.en?.[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  return s;
}

export function has(key) { return dicts[lang]?.[key] != null || dicts.en?.[key] != null; }
