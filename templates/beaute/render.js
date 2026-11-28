/**
 * DigiHunt — moteur commun des 5 gabarits Beauté (verneto, laca, nailora, spavelle, lushy).
 * Fonction pure : aucune dépendance, aucun accès réseau ou disque.
 * Copiable telle quelle dans un node Code n8n :
 *   const html = renderDemo($json.data, $json.templateHtml);
 */

const U = (id) => 'https://images.unsplash.com/photo-' + id + '?auto=format&fit=crop&w=1600&q=80';

// Banques de secours par SOUS-NICHE du prospect (URLs vérifiées, ne pas en ajouter d'autres).
const FALLBACKS_BY_NICHE = {
  coiffure: [
    U('1560066984-138dadb4c035'), U('1562322140-8baeececf3df'), U('1522336572468-97b06e8ef143'),
    U('1519699047748-de8e457a634e'), U('1522338140262-f46f5913618a')
  ],
  ongles: [
    U('1604654894610-df63bc536371'), U('1519014816548-bf5fe059798b'), U('1632345031435-8727f6897d53'),
    U('1610992015732-2449b76344bc'), U('1522337660859-02fbefca4702')
  ],
  soins: [
    U('1516975080664-ed2fc6a32937'), U('1540555700478-4be289fbecef'), U('1570172619644-dfd03ed5d881'),
    U('1560750588-73207b1ef5b8'), U('1515377905703-c4788e51af15')
  ],
  multi: [
    U('1560066984-138dadb4c035'), U('1522337360788-8b13dee7a37e'), U('1604654894610-df63bc536371'),
    U('1487412947147-5cebf100ffc2'), U('1540555700478-4be289fbecef')
  ]
};
const FALLBACK_PHOTOS = FALLBACKS_BY_NICHE.coiffure;
const TEMPLATE_IDS = ['lushy', 'spavelle', 'nailora', 'laca', 'verneto'];

function norm(v) {
  return String(v == null ? '' : v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const KW = {
  hair: ['coiffure', 'coiffeu', 'rallonge', 'tresse', 'hair', 'barbier', 'extension', 'chevelure'],
  nails: ['ongle', 'manucure', 'pedicure', 'nail'],
  lash: ['cils', 'cil ', 'sourcil', 'lash', 'brow'],
  skin: ['visage', 'clinique', 'esthetique', 'esthetic', 'soin', 'facial', 'laser', 'microneedling', 'micro-needling', 'med spa', 'medspa', 'peau', 'epilation']
};

function families(text) {
  const t = ' ' + norm(text) + ' ';
  const out = {};
  Object.keys(KW).forEach((k) => { out[k] = KW[k].some((w) => t.indexOf(w) !== -1); });
  return out;
}

function profile(data) {
  data = data && typeof data === 'object' ? data : {};
  const sub = norm(data.subNiche).trim();
  let f = sub ? families(sub) : null;
  if (!f || !Object.keys(f).some((k) => f[k])) {
    f = families([data.categoryLabel, data.businessName, data.tagline].join(' '));
  }
  const text = norm([data.subNiche, data.categoryLabel, data.businessName].join(' '));
  return { f, institut: text.indexOf('institut') !== -1 };
}

function inferNiche(data) {
  data = data && typeof data === 'object' ? data : {};
  const sub = norm(data.subNiche).trim();
  if (Object.prototype.hasOwnProperty.call(FALLBACKS_BY_NICHE, sub)) return sub;
  const { f, institut } = profile(data);
  const groups = [f.hair, f.nails || f.lash, f.skin].filter(Boolean).length;
  if (groups >= 2 || (institut && groups !== 1)) return 'multi';
  if (f.hair) return 'coiffure';
  if (f.nails || f.lash) return 'ongles';
  if (f.skin) return 'soins';
  return 'coiffure';
}

function chooseTemplateId(data) {
  data = data && typeof data === 'object' ? data : {};
  const manual = norm(data.templateId).trim();
  if (TEMPLATE_IDS.indexOf(manual) !== -1) return manual;
  const { f, institut } = profile(data);
  const groups = [f.hair, f.nails || f.lash, f.skin].filter(Boolean).length;
  if (groups >= 2) return 'verneto';
  if (f.hair) return 'lushy';
  if (f.lash) return 'laca';
  if (f.nails) return 'nailora';
  if (f.skin) return 'spavelle';
  return institut ? 'verneto' : 'verneto';
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function str(v) {
  // « __ » neutralisé : jamais de faux placeholder dans la sortie
  return typeof v === 'string' ? v.trim().replace(/_{2,}/g, '_') : '';
}

function isNum(v) {
  return typeof v === 'number' && isFinite(v);
}

// Retourne l'URL (http/https seulement) ou '' si invalide.
function safeUrl(v) {
  const s = str(v);
  // Eviter `new URL` : absent ou incomplet dans certains runtimes n8n, ce qui rejetait les photos Google.
  if (!/^https?:\/\/[^\s<>"']+$/i.test(s)) return '';
  return s;
}

// Variantes de taille d'une photo Google (googleusercontent / ggpht / lh3.google), plus grande d'abord.
// Retire le suffixe de taille apres le dernier "=" (ex. =w408-h544-k-no). URL non-Google : [url].
function googlePhotoSizeVariants(url) {
  const s = safeUrl(url);
  if (!s) return [];
  const m = /^https?:\/\/([^\/?#:]+)/i.exec(s);
  const host = m ? m[1].toLowerCase() : '';
  const isGoogle = /(^|\.)(googleusercontent\.com|ggpht\.com)$/.test(host) || host === 'lh3.google.com';
  if (!isGoogle) return [s];
  const base = s.replace(/=[^=\/?#]*$/, '');
  const out = [];
  [base + '=w2400', base + '=w1600', base + '=w1600-k-no', base + '=s1600', s, base].forEach((u) => {
    if (out.indexOf(u) === -1) out.push(u);
  });
  return out;
}

function formatPhone(raw) {
  const s = str(raw);
  if (!s) return { display: '', tel: '' };
  let digits = s.replace(/\D/g, '');
  if (digits.length === 11 && digits[0] === '1') digits = digits.slice(1);
  if (digits.length === 10) {
    return {
      display: '(' + digits.slice(0, 3) + ') ' + digits.slice(3, 6) + '-' + digits.slice(6),
      tel: '+1' + digits
    };
  }
  const all = s.replace(/[^\d+]/g, '');
  return { display: s, tel: all };
}

function formatNumberFr(n) {
  const [int, dec] = String(n).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return dec ? grouped + ',' + dec : grouped;
}

function starsHtml(rating) {
  const r = Math.max(0, Math.min(5, rating));
  const pct = Math.round((r / 5) * 1000) / 10;
  const label = 'Note : ' + formatNumberFr(r) + ' sur 5';
  return '<span class="stars" role="img" aria-label="' + escapeHtml(label) +
    '"><span class="stars-fill" aria-hidden="true" style="--pct:' + pct + '%">★★★★★</span></span>';
}

function cleanSlug(v) {
  return str(v).toLowerCase().replace(/[^a-z0-9_-]/g, '').replace(/-{2,}/g, '-');
}

const COLOR_KEYS = {
  bg: '--color-bg', ink: '--color-ink', muted: '--color-muted', accent: '--color-accent',
  accentInk: '--color-accent-ink', cream: '--color-cream', line: '--color-line',
  paper: '--color-paper', strong: '--color-strong'
};
const ALLOWED_VARS = new Set(Object.values(COLOR_KEYS));

function colorOverrides(colors) {
  if (!colors || typeof colors !== 'object') return '';
  const decls = [];
  Object.keys(colors).forEach((k) => {
    const name = COLOR_KEYS[k] || k;
    const val = str(colors[k]);
    if (!ALLOWED_VARS.has(name) || !val || val.length > 160) return;
    if (!/^[#a-zA-Z0-9\s,.()%'"\-]+$/.test(val)) return;
    decls.push(name + ':' + val + ';');
  });
  return decls.length ? ':root{' + decls.join('') + '}' : '';
}

// Blocs conditionnels : <!-- IF_X --> ... <!-- ENDIF_X -->
function applyIfs(html, flags) {
  const re = /<!-- IF_(\w+) -->([\s\S]*?)<!-- ENDIF_\1 -->/g;
  let prev;
  let out = html;
  let guard = 0;
  do {
    prev = out;
    out = out.replace(re, (m, name, inner) => (flags[name] ? inner : ''));
  } while (out !== prev && ++guard < 12);
  return out;
}

// Remplacement en une seule passe : les valeurs injectées ne sont jamais ré-analysées.
function fill(html, map) {
  return html.replace(/__([A-Z0-9_]+)__/g, (m, key) =>
    Object.prototype.hasOwnProperty.call(map, key) ? map[key] : ''
  );
}

function removeSection(html, name) {
  const re = new RegExp('[ \\t]*<section\\b[^>]*data-section="' + name + '"[^>]*>[\\s\\S]*?</section>\\s*', 'g');
  return html.replace(re, '');
}

function renderDemo(data, templateHtml) {
  data = data && typeof data === 'object' ? data : {};
  const E = escapeHtml;

  const name = str(data.businessName) || 'Salon';
  const city = str(data.city);
  const category = str(data.categoryLabel);
  const address = str(data.address);
  const email = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(str(data.email)) ? str(data.email) : '';
  const phone = formatPhone(data.phone);
  const hasPhone = !!phone.tel;
  const mapsUrl = safeUrl(data.mapsUrl);
  const mapsEmbed = safeUrl(data.mapsEmbedUrl); // optionnel : URL « embed » explicite
  const slug = cleanSlug(data.slug);

  const services = (Array.isArray(data.services) ? data.services : [])
    .filter((s) => s && str(s.name));
  const hours = (Array.isArray(data.hours) ? data.hours : [])
    .filter((h) => h && str(h.day) && str(h.hours));
  const reviews = (Array.isArray(data.reviews) ? data.reviews : [])
    .filter((r) => r && str(r.text));
  const hasRating = isNum(data.rating) && data.rating > 0 && data.rating <= 5;
  const hasCount = isNum(data.reviewCount) && data.reviewCount > 0;
  const aboutText = str(data.aboutText);

  const photos = data.photos && typeof data.photos === 'object' ? data.photos : {};
  const bank = FALLBACKS_BY_NICHE[inferNiche(data)] || FALLBACK_PHOTOS;
  const userHero = safeUrl(photos.hero);
  const heroImage = userHero || bank[0];
  const heroFallback = bank[0]; // secours si l'image du prospect ne charge pas (onerror)
  const galleryIn = (Array.isArray(photos.gallery) ? photos.gallery : [])
    .map((g) => (typeof g === 'string' ? { url: g } : g || {}))
    .map((g) => ({ url: safeUrl(g.url), alt: str(g.alt) }))
    .filter((g) => g.url);
  const usingFallbackGallery = galleryIn.length === 0;
  const gallery = usingFallbackGallery
    ? bank.slice(1, 5).map((u) => ({ url: u, alt: '' }))
    : galleryIn.slice(0, 8);
  const usingFallbackHero = !userHero;
  const illustrationAlt = 'Photo d’illustration — ' + name;

  const previewBadge = str(data.previewBadge);
  const place = [category, city].filter(Boolean).join(' · ');
  const defaultSub = category
    ? category + (city ? ' à ' + city : '')
    : (city ? 'À ' + city : '');
  const heroTitle = str(data.heroTitle) || name;
  const heroSub = str(data.heroSubtitle) || str(data.tagline) || defaultSub;

  // CTA principal : appel si numéro, sinon courriel, sinon rien.
  let ctaHref = '';
  let ctaLabel = '';
  if (hasPhone) {
    ctaHref = 'tel:' + phone.tel;
    ctaLabel = str(data.ctaLabel) || 'Appeler';
  } else if (email) {
    ctaHref = 'mailto:' + email;
    ctaLabel = str(data.ctaLabel) || 'Nous écrire';
  }

  // Sections présentes
  const has = {
    services: services.length > 0,
    about: !!aboutText,
    reviews: hasRating || hasCount || reviews.length > 0,
    contact: hasPhone || !!address || !!email || !!mapsUrl || hours.length > 0,
    hours: hours.length > 0,
    cta: !!ctaHref
  };

  let html = String(templateHtml == null ? '' : templateHtml);
  Object.keys(has).forEach((k) => { if (!has[k]) html = removeSection(html, k); });

  // Listes : rendues puis mises de côté (jetons) pour ne pas être ré-analysées.
  const stash = [];
  function repeat(blockName, items, build) {
    const re = new RegExp('<!-- BEGIN_' + blockName + ' -->([\\s\\S]*?)<!-- END_' + blockName + ' -->', 'g');
    html = html.replace(re, (m, tpl) => {
      const out = items.map((it, i) => build(tpl, it, i)).join('');
      stash.push(out);
      return '\u0001' + (stash.length - 1) + '\u0002';
    });
  }

  repeat('SERVICES', services, (tpl, s, i) => {
    const desc = str(s.description);
    return fill(applyIfs(tpl, { SERVICE_DESC: !!desc }), {
      SERVICE_INDEX: (i < 9 ? '0' : '') + (i + 1),
      SERVICE_NAME: E(str(s.name)),
      SERVICE_DESCRIPTION: E(desc)
    });
  });

  repeat('REVIEWS', reviews, (tpl, r) => {
    const rating = isNum(r.rating) && r.rating > 0 ? Math.min(5, r.rating) : 0;
    const date = str(r.date);
    return fill(applyIfs(tpl, { REVIEW_RATING: !!rating, REVIEW_DATE: !!date }), {
      REVIEW_STARS: rating ? starsHtml(rating) : '',
      REVIEW_TEXT: E(str(r.text)),
      REVIEW_AUTHOR: E(str(r.author) || 'Client Google'),
      REVIEW_DATE: E(date)
    });
  });

  repeat('HOURS', hours, (tpl, h) =>
    fill(tpl, { HOURS_DAY: E(str(h.day)), HOURS_TIME: E(str(h.hours)) })
  );

  repeat('GALLERY', gallery, (tpl, g, i) =>
    fill(tpl, {
      GALLERY_URL: E(g.url),
      GALLERY_FALLBACK: E(bank[(i + 1) % bank.length]),
      GALLERY_ALT: E(g.alt || (usingFallbackGallery ? illustrationAlt : 'Photo — ' + name))
    })
  );

  // Blocs conditionnels globaux
  html = applyIfs(html, {
    NAV_SERVICES: has.services,
    NAV_ABOUT: has.about,
    NAV_REVIEWS: has.reviews,
    NAV_CONTACT: has.contact,
    PHONE: hasPhone,
    EMAIL: !!email,
    ADDRESS: !!address,
    MAPS: !!mapsUrl,
    MAPS_EMBED: !!mapsEmbed,
    HOURS: hours.length > 0,
    GALLERY: gallery.length > 0,
    SUMMARY: hasRating || hasCount,
    RATING: hasRating,
    COUNT: hasCount,
    COUNT_ONLY: hasCount && !hasRating,
    REVIEWS_LIST: reviews.length > 0,
    EYEBROW: !!place,
    HERO_SUB: !!heroSub,
    CTA_PRIMARY: !!ctaHref,
    YEAR: isNum(data.year),
    CITY: !!city,
    CATEGORY: !!category,
    PREVIEW_BADGE: !!previewBadge,
    HERO_ILLUSTRATION: usingFallbackHero,
    GALLERY_ILLUSTRATION: usingFallbackGallery
  });

  const aboutParagraphs = aboutText
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => '<p>' + E(p) + '</p>')
    .join('\n        ');

  const pageTitle = name + (category ? ' — ' + category : '') + (city ? ' à ' + city : '');
  const metaDesc = str(data.tagline) || heroSub || name;

  html = fill(html, {
    PAGE_TITLE: E(pageTitle),
    META_DESCRIPTION: E(metaDesc),
    SLUG: E(slug),
    COLOR_OVERRIDES: colorOverrides(data.colors),
    BUSINESS_NAME: E(name),
    EYEBROW: E(place),
    HERO_TITLE: E(heroTitle),
    HERO_SUBTITLE: E(heroSub),
    HERO_IMAGE: E(heroImage),
    HERO_FALLBACK: E(heroFallback),
    HERO_ALT: E(usingFallbackHero ? illustrationAlt : name + (category ? ', ' + category : '')),
    CITY: E(city),
    CATEGORY: E(category),
    PREVIEW_BADGE: E(previewBadge),
    CTA_HREF: E(ctaHref),
    CTA_LABEL: E(ctaLabel),
    ABOUT_TITLE: E(str(data.aboutTitle) || 'À propos'),
    ABOUT_PARAGRAPHS: aboutParagraphs,
    RATING: hasRating ? E(formatNumberFr(data.rating)) : '',
    RATING_STARS: hasRating ? starsHtml(data.rating) : '',
    REVIEW_COUNT: hasCount ? E(formatNumberFr(Math.round(data.reviewCount))) : '',
    PHONE_DISPLAY: E(phone.display),
    PHONE_TEL: E(phone.tel),
    EMAIL: E(email),
    ADDRESS: E(address),
    MAPS_URL: E(mapsUrl),
    MAPS_EMBED_URL: E(mapsEmbed),
    YEAR: isNum(data.year) ? E(String(Math.round(data.year))) : ''
  });

  // Restauration des listes
  html = html.replace(/\u0001(\d+)\u0002/g, (m, i) => stash[Number(i)] || '');

  return html;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    renderDemo, escapeHtml, FALLBACK_PHOTOS, FALLBACKS_BY_NICHE, TEMPLATE_IDS, inferNiche, chooseTemplateId,
    googlePhotoSizeVariants
  };
}
