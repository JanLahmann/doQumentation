import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import {familyFooterColumn} from './family-footer';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {remarkContentFixes, fixTablesPreprocessor, parseFrontMatter} from './plugins/content-fixes';
import {collectFallbackRoutes, isIndexedRoute} from './plugins/hreflang';
import upstreamFileMeta from './src/config/upstreamFileMeta.json';

/** Route → date its English source last changed ("guides/x.mdx" → "/guides/x"). */
function pageDates(): Map<string, string> {
  const files = upstreamFileMeta.files as Record<string, {en_date?: string}>;
  return new Map(Object.entries(files)
    .filter(([, m]) => m.en_date)
    .map(([file, m]) => ['/' + file.replace(/\.(mdx?|ipynb)$/, '').replace(/(^|\/)index$/, ''), m.en_date!]));
}

// Umami analytics, unless the build is for an offline image
// (Dockerfile.jupyter sets DOQ_ANALYTICS=0 for jupyter-local).
const ANALYTICS = process.env.DOQ_ANALYTICS !== '0';

const config: Config = {
  title: 'doQumentation',
  tagline: 'Interactive IBM Quantum tutorials and courses',
  favicon: 'img/logo.svg',

  url: process.env.DQ_LOCALE_URL || 'https://doqumentation.org',
  baseUrl: '/',

  // GitHub pages deployment config
  organizationName: 'JanLahmann',
  projectName: 'doQumentation',
  trailingSlash: false,

  onBrokenLinks: 'warn',
  // i18n MDX files reference image paths from when each translation was
  // promoted. Upstream sometimes renames a page (image dir renames with it)
  // or regenerates a notebook (image hashes change). The locale file isn't
  // updated until the next translation pass, so its image references go
  // stale. Warn rather than fail so locale builds keep shipping while the
  // re-translation queue catches up.
  markdown: {
    // Upstream writes a paragraph straight after a table's last row; GFM then
    // swallows it into the table. See plugins/content-fixes.
    preprocessor: fixTablesPreprocessor,
    // Upstream ships `keywords: []`, which Docusaurus rejects. See plugins/content-fixes.
    parseFrontMatter,
    hooks: {
      onBrokenMarkdownImages: 'warn',
    },
  },

  headTags: [
    // Home-screen icon (iOS); /favicon.ico is in static/ for clients that ask for it.
    {
      tagName: 'link',
      attributes: { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
    },
    // Hide the beta notice / translation-feedback banners before first paint
    // when they were dismissed this session. They are in the static HTML so
    // they don't shift the page when they appear (src/components/BetaNotice).
    {
      tagName: 'script',
      attributes: {},
      innerHTML: "(function(){try{var d=document.documentElement,s=sessionStorage;if(s.getItem('dq-beta-notice-dismissed')==='1')d.setAttribute('data-dq-beta-dismissed','');if(s.getItem('dq-translation-feedback')==='1')d.setAttribute('data-dq-tf-dismissed','')}catch(e){}})();",
    },
    // Self-hosted fonts (static/vendor/fonts): preload the Latin IBM Plex Sans
    // file every page uses, so text swaps to it before first paint.
    {
      tagName: 'link',
      attributes: {
        rel: 'preload',
        href: '/vendor/fonts/ibm-plex-sans-latin-var.woff2',
        as: 'font',
        type: 'font/woff2',
        crossorigin: 'anonymous',
      },
    },
    // Umami Analytics preconnect — the tracking script itself is registered once in
    // `scripts` below (shared Fun with Quantum family property).
    ...(ANALYTICS ? [{
      tagName: 'link',
      attributes: { rel: 'preconnect', href: 'https://cloud.umami.is' },
    }] : []),
    // Robots meta — max-snippet:-1 recommended for AI search
    {
      tagName: 'meta',
      attributes: {
        name: 'robots',
        content: 'index, follow, max-snippet:-1, max-image-preview:large',
      },
    },
    // Organization schema
    {
      tagName: 'script',
      attributes: { type: 'application/ld+json' },
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'doQumentation',
        url: 'https://doqumentation.org',
        logo: 'https://doqumentation.org/img/logo.svg',
        description:
          'Open-source frontend for IBM Quantum tutorials, courses, and documentation with live code execution.',
        sameAs: ['https://github.com/JanLahmann/doQumentation'],
      }),
    },
    // WebPage schema
    {
      tagName: 'script',
      attributes: { type: 'application/ld+json' },
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: 'doQumentation',
        description:
          'doQumentation adds a feature-rich, user-friendly, open-source frontend to IBM Quantum tutorials, courses, and documentation.',
        url: 'https://doqumentation.org',
        isPartOf: {
          '@type': 'WebSite',
          name: 'doQumentation',
          url: 'https://doqumentation.org',
        },
      }),
    },
    // SoftwareApplication schema
    {
      tagName: 'script',
      attributes: { type: 'application/ld+json' },
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'doQumentation',
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Web, Docker, Raspberry Pi',
        description:
          'Open-source frontend for IBM Quantum documentation with live Jupyter code execution, simulator mode, and offline support.',
        url: 'https://doqumentation.org',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        license: 'https://www.apache.org/licenses/LICENSE-2.0',
      }),
    },
  ],

  i18n: {
    defaultLocale: 'en',
    // Order matters: the language-selector dropdown renders in THIS order
    // (it filters i18n.locales, it does not re-sort by visibleLocales).
    locales: ['en', 'de', 'es', 'fr', 'it', 'pt', 'ja', 'tl', 'ar', 'he', 'ms', 'id', 'th', 'ko', 'pl', 'ro', 'uk', 'cs'],
    localeConfigs: {
      en: { label: 'English', url: 'https://doqumentation.org' },
      de: { label: 'Deutsch', url: 'https://de.doqumentation.org' },
      es: { label: 'Español', url: 'https://es.doqumentation.org' },
      uk: { label: 'Українська (Ukrainian)', url: 'https://uk.doqumentation.org' },
      fr: { label: 'Français', url: 'https://fr.doqumentation.org' },
      it: { label: 'Italiano', url: 'https://it.doqumentation.org' },
      pt: { label: 'Português', url: 'https://pt.doqumentation.org' },
      ja: { label: '日本語 (Japanese)', url: 'https://ja.doqumentation.org' },
      tl: { label: 'Filipino', url: 'https://tl.doqumentation.org' },
      ar: { label: 'العربية (Arabic)', direction: 'rtl', url: 'https://ar.doqumentation.org' },
      he: { label: 'עברית (Hebrew)', direction: 'rtl', url: 'https://he.doqumentation.org' },
      ms: { label: 'Bahasa Melayu', url: 'https://ms.doqumentation.org' },
      id: { label: 'Bahasa Indonesia', url: 'https://id.doqumentation.org' },
      th: { label: 'ไทย (Thai)', url: 'https://th.doqumentation.org' },
      ko: { label: '한국어 (Korean)', url: 'https://ko.doqumentation.org' },
      pl: { label: 'Polski', url: 'https://pl.doqumentation.org' },
      ro: { label: 'Română', url: 'https://ro.doqumentation.org' },
      cs: { label: 'Čeština', url: 'https://cs.doqumentation.org' },
    },
  },

  // Locales shown in the language selector dropdown.
  // All locales in i18n.locales are still built and deployed — this only controls UI visibility.
  // Remove or set to undefined to show all locales.
  // This is the set of 17 maintained locales (EN + 16 others).
  customFields: {
    visibleLocales: [
      'en', 'de', 'es', 'fr', 'it', 'pt', 'ja', 'tl', 'ar',
      'he', 'ms', 'id', 'th', 'ko', 'pl', 'ro', 'uk', 'cs',
    ],
    // SHA-256 hash of ADMIN_PASSWORD env var, injected at build time.
    // If not set, admin page is unprotected (local dev convenience).
    adminPasswordHash: process.env.ADMIN_PASSWORD
      ? require('crypto').createHash('sha256').update(process.env.ADMIN_PASSWORD).digest('hex')
      : '',
  },

  scripts: [
    // Settings the container sets at start (docker-entrypoint.sh writes it,
    // e.g. LAB_ENABLED=false); the site ships an empty default. Loaded
    // synchronously, before the app reads window.__DOQ_RUNTIME__.
    { src: '/runtime-config.js' },
    // thebelab (code execution, static/vendor/thebelab/) is not listed here:
    // src/components/ExecutableCode/loadThebelab.ts loads it when a session
    // starts, so pages that never run code don't download and parse it.
    // Umami analytics — shared Fun with Quantum family property. Left out of
    // offline builds (DOQ_ANALYTICS=0, the jupyter-local image). The family's
    // standard filter (static/umami-before-send.js) loads first: it drops
    // headless browsers and bots, and ?notrack / ?track switch tracking off
    // and on for this browser.
    ...(ANALYTICS ? [
      { src: '/umami-before-send.js' },
      {
        src: 'https://cloud.umami.is/script.js',
        defer: true,
        'data-website-id': '97f347ac-e7ba-4be3-b26f-ab4b328bdbf2',
        'data-domains': 'doqumentation.org',
        'data-before-send': 'fwqUmamiBeforeSend',
      },
    ] : []),
  ],

  // KaTeX CSS for math rendering: the version rehype-katex renders with,
  // served from the site (static/vendor/README.md).
  stylesheets: [
    {
      href: '/vendor/katex/katex.min.css',
      type: 'text/css',
    },
    // Web fonts (IBM Plex Sans/Mono, Noto Sans Arabic/Hebrew), served from
    // the site rather than Google Fonts (static/vendor/README.md).
    {
      href: '/vendor/fonts/fonts.css',
      type: 'text/css',
    },
  ],

  clientModules: [
    require.resolve('./src/clientModules/pageTracker.ts'),
    require.resolve('./src/clientModules/displayPrefs.ts'),
    require.resolve('./src/clientModules/onboarding.ts'),
    require.resolve('./src/clientModules/outboundTracker.ts'),
  ],

  plugins: [
    // Exposes per-page upstream/EN/translation-base dates via globalData.
    // Read by src/theme/DocItem/Footer to render the source-date block.
    './plugins/page-dates',
    // Noindexes untranslated-fallback pages and points robots.txt at the
    // build's own sitemap (Docusaurus itself emits the hreflang alternates).
    './plugins/hreflang',
    // Static redirect pages for retired routes (retiredPages.json), so
    // crawlers get a redirect instead of a 404.
    './plugins/retired-redirects',
    // Bundles src/kernel/*.py (kernel patches) as strings.
    './plugins/python-source',
    // Keeps src/config/pageIndex.json (the append-only page list behind the
    // compact progress cookies) in step with the docs. DQ_PAGE_INDEX=write|check.
    './plugins/page-index',
    // Course catalogue page at /learning/courses (src/data/courses.json +
    // localized sidebar labels and course descriptions).
    './plugins/course-catalogue',
  ],

  themes: [
    [
      '@easyops-cn/docusaurus-search-local',
      {
        hashed: true,
        indexBlog: false,
        docsRouteBasePath: '/',
        // Search index languages. This is a SUBSET of i18n.locales, gated by
        // lunr-languages module availability — a locale not listed here still
        // builds and deploys, but its search falls back to the default English
        // analyzer (tokenization/stemming is wrong, so results degrade).
        //   • Listed: every locale with a real lunr-languages stemmer.
        //   • Omitted on purpose (NO lunr module): uk, tl.
        //   • Omitted, lower-value (degraded search accepted for now): ms, id,
        //     th, pl, ro, cs. Add here if/when a stemmer is available.
        language: ['en', 'de', 'es', 'fr', 'it', 'pt', 'ja', 'ar', 'he', 'ko'],
      },
    ],
  ],

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          routeBasePath: '/', // Serve docs at root
          breadcrumbs: true,
          // Dead link forms and very wide images; see plugins/content-fixes.
          beforeDefaultRemarkPlugins: [remarkContentFixes],
          remarkPlugins: [remarkMath],
          rehypePlugins: [rehypeKatex],
          editUrl: 'https://github.com/JanLahmann/doQumentation/tree/main/',
        },
        blog: false, // Disable blog
        theme: {
          customCss: './src/css/custom.css',
        },
        sitemap: {
          // Google ignores changefreq and priority; leave them out.
          changefreq: null,
          priority: null,
          // Keep noindex/utility pages out of the sitemap. The admin page is
          // password-gated and Disallow-ed in robots.txt; the search page,
          // Docusaurus' tag pages and the Settings page add no search value.
          // The workshop guides are landing pages (see
          // src/components/LandingPage) and stay in.
          ignorePatterns: ['/admin', '/admin/**', '/search', '/tags/**', '/404*',
            '/jupyter-settings'],
          filename: 'sitemap.xml',
          // A locale build serves EN content (noindex) for pages not yet
          // translated in that language; list only pages meant for indexing.
          // The locale is read from the item URLs' host (each locale is built
          // with its own subdomain as site url). <lastmod> is the date the
          // page's English source last changed upstream (upstreamFileMeta.json,
          // written by sync-content.py), the same for every locale; git
          // history is no use here, as the deploy checkout is shallow.
          createSitemapItems: async ({defaultCreateSitemapItems, ...params}) => {
            const items = await defaultCreateSitemapItems(params);
            if (items.length === 0) return items;
            const host = new URL(items[0].url).hostname;
            const locale = Object.entries(config.i18n?.localeConfigs ?? {})
              .find(([, c]) => c?.url && new URL(c.url).hostname === host)?.[0];
            const fallbacks: Set<string> = collectFallbackRoutes(__dirname, locale);
            const dates = pageDates();
            return items
              .filter((item) => {
                const route = new URL(item.url).pathname.replace(/\/$/, '') || '/';
                return !fallbacks.has(route) && isIndexedRoute(route, locale);
              })
              .map((item) => {
                const date = dates.get(new URL(item.url).pathname.replace(/\/$/, '') || '/');
                return date ? {...item, lastmod: date} : item;
              });
          },
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    // Social card (og:image and twitter:image on every page, in every locale)
    image: 'img/doqumentation-social-card.png',

    // Global meta tags for social sharing and SEO
    metadata: [
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: 'doQumentation' },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'doQumentation: run Qiskit tutorials and courses right in your browser, in 18 languages' },
      // No site-wide twitter:title/description: they would override every
      // page's own og:title/og:description in link previews.
      { name: 'theme-color', content: '#161616' },
    ],

    navbar: {
      title: 'doQumentation',
      logo: {
        alt: 'doQumentation Logo',
        src: 'img/logo.svg',
      },
      items: [
        // Plain links with activeBaseRegex: one sidebar holds the whole site, so a
        // `docSidebar` item lit "Tutorials" on every page (and the search plugin
        // copies the active item into every result's breadcrumb).
        {
          to: '/tutorials',
          label: 'Tutorials',
          position: 'left',
          activeBaseRegex: '^/tutorials(/|$)',
        },
        {
          to: '/guides',
          label: 'Guides',
          position: 'left',
          activeBaseRegex: '^/guides(/|$)',
        },
        {
          to: '/learning/courses',
          label: 'Courses',
          position: 'left',
          activeBaseRegex: '^/learning/courses(/|$)',
        },
        {
          to: '/learning/modules/computer-science',
          label: 'Modules',
          position: 'left',
          activeBaseRegex: '^/learning/modules/',
        },
        // Qiskit Addons are temporarily hidden from the navbar.
        // Pages remain accessible via direct URL (/qiskit-addons and /qiskit-addons/<slug>/...).
        {
          href: 'https://quantum.cloud.ibm.com/docs/en/api',
          label: 'API Reference',
          position: 'left',
        },
        {
          type: 'localeDropdown',
          position: 'right',
          className: 'navbar-locale-dropdown',
        },
        {
          href: '/jupyter-settings',
          label: 'Settings',
          position: 'right',
          className: 'header-settings-link',
          'aria-label': 'Settings',
        },
        // Dark mode toggle is auto-placed here by Docusaurus (CSS order: 3)
        {
          href: 'https://github.com/JanLahmann/doQumentation',
          label: 'GitHub',
          position: 'right',
          className: 'header-github-link',
          'aria-label': 'GitHub repository',
        },
      ],
    },
    
    footer: {
      style: 'dark',
      links: [
        {
          title: 'doQumentation',
          items: [
            {
              label: 'Features',
              to: '/features',
            },
            {
              label: 'Settings',
              to: '/jupyter-settings',
            },
            {
              label: 'GitHub',
              href: 'https://github.com/JanLahmann/doQumentation',
            },
            {
              label: 'Discussions',
              href: 'https://github.com/JanLahmann/doQumentation/discussions',
            },
            {
              label: 'Legal & Privacy',
              to: '/legal',
            },
          ],
        },
        {
          title: 'RasQberry',
          items: [
            {
              label: 'RasQberry',
              href: 'https://rasqberry.org',
            },
            {
              label: 'Offline workshop guide',
              to: '/workshop-offline',
            },
            {
              label: 'RasQberry GitHub',
              href: 'https://github.com/JanLahmann/RasQberry-Two',
            },
          ],
        },
        {
          title: 'IBM Quantum & Qiskit',
          items: [
            {
              label: 'IBM Quantum Platform',
              href: 'https://quantum.cloud.ibm.com',
            },
            {
              label: 'IBM Quantum',
              href: 'https://ibm.com/quantum',
            },
            {
              label: 'Qiskit Documentation',
              href: 'https://quantum.cloud.ibm.com/docs/en/guides',
            },
            {
              label: 'Qiskit Docs GitHub',
              href: 'https://github.com/Qiskit/documentation',
            },
            {
              label: 'Qiskit Slack',
              href: 'https://qisk.it/join-slack',
            },
          ],
        },
        // + "Fun with Quantum family" column, appended by createConfig() below from the shared manifest.
      ],
      copyright: `<a href="https://github.com/Qiskit/documentation">Qiskit documentation</a> content © IBM Corp. Code is licensed under Apache 2.0; content (tutorials, courses, media) under CC BY-SA 4.0.<br/>IBM, IBM Quantum, and Qiskit are trademarks of IBM Corporation.<br/>doQumentation is part of the <a href="https://rasqberry.org/">RasQberry</a> project and is not affiliated with, endorsed by, or sponsored by IBM Corporation.`,
    },
    
    prism: {
      // GitHub's token colours on its #f6f8fa background are as low as 2.6:1;
      // axe wants 4.5:1. Same theme, each low colour darkened to pass.
      theme: {
        ...prismThemes.github,
        styles: prismThemes.github.styles.map((s) => {
          const darker: Record<string, string> = {
            '#999988': '#57606a', // comment 2.7 -> 6.0
            '#e3116c': '#c4105f', // string 4.3 -> 5.5
            '#36acaa': '#1a7a78', // number, boolean, constant 2.6 -> 4.8
            '#00a4db': '#0074a6', // keyword, at-rule 2.7 -> 4.9
            '#d73a49': '#c22d3c', // function, tag 4.3 -> 5.3
          };
          const color = s.style.color && darker[s.style.color.toLowerCase()];
          return color ? {...s, style: {...s.style, color}} : s;
        }),
      },
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['python', 'bash', 'json', 'shell-session', 'yaml', 'toml', 'diff', 'markup'],
    },

    // Custom config for Jupyter integration
    // This is read by our ExecutableCode component
    customFields: {
      jupyter: {
        // Default Jupyter server URL (overridden at runtime)
        defaultUrl: 'http://localhost:8888',
        defaultToken: 'rasqberry',
        // Binder URL for GitHub Pages fallback. Points at the canonical IBM
        // upstream (the same repo the upstream-docs submodule tracks). The live
        // execution paths use the QuBins image / CE backend (see
        // src/config/jupyter.ts); this is only the static-site fallback.
        binderUrl: 'https://mybinder.org/v2/gh/Qiskit/documentation/main',
      },
    },
  } satisfies Preset.ThemeConfig,
};

// Async config: the family footer column comes from the shared manifest at build time
// (family/family.json in JanLahmann/Fun-with-Quantum; vendored fallback ./fwq-family.json).
export default async function createConfig(): Promise<Config> {
  const themeConfig = config.themeConfig as {footer: {links: unknown[]}};
  themeConfig.footer.links.push(await familyFooterColumn('doqumentation'));

  // Umami only tracks hostnames listed in data-domains (exact match). Derive the list from the
  // locale configs so every locale site (de.doqumentation.org, ja.…) is tracked, and a new locale
  // is picked up automatically. Local and preview builds stay excluded.
  const localeHosts = Object.values(config.i18n?.localeConfigs ?? {})
    .map((c) => (c as {url?: string}).url)
    .filter((u): u is string => Boolean(u))
    .map((u) => new URL(u).hostname);
  const umamiDomains = [...new Set(['doqumentation.org', ...localeHosts])].join(',');
  for (const script of config.scripts ?? []) {
    if (typeof script === 'object' && script['data-website-id'] === '97f347ac-e7ba-4be3-b26f-ab4b328bdbf2') {
      script['data-domains'] = umamiDomains;
    }
  }
  return config;
}
