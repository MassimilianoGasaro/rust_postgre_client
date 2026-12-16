import itJson from '../../../../public/i18n/it.json';
import enJson from '../../../../public/i18n/en.json';

type Tree = { [key: string]: string | Tree };

/** Appiattisce `landing.*` in coppie chiave puntata -> testo. */
function flatten(obj: Tree, prefix = ''): [string, string][] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'string' ? [[path, value] as [string, string]] : flatten(value, path);
  });
}

const LANGS: [string, { landing: Tree }][] = [
  ['it', itJson as unknown as { landing: Tree }],
  ['en', enJson as unknown as { landing: Tree }],
];

// claim che l'app non può sostenere (vedi la spec); "VO2maxxy" è il marchio e resta ammesso
const BANNED =
  /\b(CTL|ATL|TSS)\b|VO2 ?max(?!xy)|artificial intelligence|intelligenza artificiale|\bAI\b|gratis|\bfree\b/i;

const REQUIRED_KEYS = [
  'nav.login',
  'nav.register',
  'hero.title',
  'hero.subtitle',
  'hero.cta',
  ...['load', 'plan', 'import'].flatMap((s) => [
    `${s}.title`,
    `${s}.body1`,
    `${s}.body2`,
    `${s}.body3`,
  ]),
  'who.title',
  'who.body1',
  'who.body2',
  'how.title',
  ...[1, 2, 3].flatMap((n) => [`how.s${n}.title`, `how.s${n}.text`]),
  'faq.title',
  ...[1, 2, 3, 4, 5, 6].flatMap((n) => [`faq.q${n}`, `faq.a${n}`]),
  'closing.title',
  'closing.cta',
  'footer.privacy',
  'footer.login',
];

describe.each(LANGS)('landing copy (%s)', (_lang, json) => {
  const entries = flatten(json.landing ?? {});
  const byKey = new Map(entries);

  it('has every key the page uses, all non-empty', () => {
    for (const key of REQUIRED_KEYS) {
      expect(byKey.get(key)?.trim(), key).toBeTruthy();
    }
  });

  it('never makes a claim the app cannot back', () => {
    for (const [key, text] of entries) {
      expect(text, key).not.toMatch(BANNED);
    }
  });

  it('mentions Strava only in the FAQ answer about it', () => {
    for (const [key, text] of entries) {
      if (key === 'faq.q2' || key === 'faq.a2') continue;
      expect(text, key).not.toMatch(/\bStrava\b/i);
    }
    expect(byKey.get('faq.q2')).toMatch(/Strava/);
  });
});

describe('landing copy, coach access', () => {
  // il coach può anche pianificare allenamenti nel calendario dell'atleta: "sola lettura" da solo sarebbe falso
  it('says the coach can plan workouts in the calendar, in both languages', () => {
    for (const key of ['who.body2', 'faq.a6'] as const) {
      const [section, item] = key.split('.') as ['who' | 'faq', string];
      const it = (itJson.landing[section] as Record<string, string>)[item];
      const en = (enJson.landing[section] as Record<string, string>)[item];
      expect(it, key).toMatch(/calendario/i);
      expect(en, key).toMatch(/calendar/i);
    }
  });
});

describe('landing copy, pinned texts', () => {
  it('uses the agreed call to action', () => {
    expect(itJson.landing.hero.cta).toBe('Crea il tuo account');
    expect(enJson.landing.hero.cta).toBe('Create your account');
  });
});
