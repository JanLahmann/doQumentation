/**
 * Jupyter Configuration
 *
 * Handles runtime detection of the execution environment and provides
 * appropriate Jupyter server configuration for:
 * - GitHub Pages (static, optional Binder fallback)
 * - RasQberry Pi (local Jupyter server)
 * - Custom user-configured server
 *
 * Storage is backed by cookies (cross-subdomain) + localStorage via storage.ts,
 * except the IBM Quantum API key, CRN and their saved-at time: those stay in
 * this language site's localStorage only (storage.ts LOCAL_ONLY_KEYS).
 */

import { translate } from '@docusaurus/Translate';
import { getItem, setItem, removeItem } from './storage';

export interface JupyterConfig {
  enabled: boolean;
  baseUrl: string;
  wsUrl: string;
  token: string;
  thebeEnabled: boolean;
  labEnabled: boolean;
  // Environment image — used for both thebelab and the "Open in JupyterLab"
  // CTA. Notebook content is pulled in at launch via nbgitpuller from the
  // locale's satellite repo (or this repo's notebooks branch for EN).
  binderUrl?: string;
  environment: 'github-pages' | 'code-engine' | 'rasqberry' | 'custom' | 'unknown';
}

const STORAGE_KEY_URL = 'rasqberry_jupyter_url';
const STORAGE_KEY_TOKEN = 'rasqberry_jupyter_token';

const STORAGE_KEY_IBM_TOKEN = 'doqumentation_ibm_token';
const STORAGE_KEY_IBM_CRN = 'doqumentation_ibm_crn';
const STORAGE_KEY_IBM_SAVED_AT = 'doqumentation_ibm_saved_at';
const STORAGE_KEY_SIM_MODE = 'doqumentation_simulator_mode';
const STORAGE_KEY_SIM_BACKEND = 'doqumentation_simulator_backend';
const STORAGE_KEY_FAKE_DEVICE = 'doqumentation_fake_device';
const STORAGE_KEY_FAKE_BACKENDS_CACHE = 'doqumentation_fake_backends';
const STORAGE_KEY_ACTIVE_MODE = 'doqumentation_active_mode'; // deprecated — migrated to EXECUTION_MODE
const STORAGE_KEY_EXECUTION_MODE = 'doqumentation_execution_mode';

const STORAGE_KEY_IBM_TTL_DAYS = 'doqumentation_ibm_ttl_days';
const STORAGE_KEY_SUPPRESS_WARNINGS = 'doqumentation_suppress_warnings';
const DEFAULT_TTL_DAYS = 1;

// Max random delay (ms) before a workshop client opens its build SSE. Spreads a
// synchronized "everyone clicks Run at once" connect-storm over a window so it
// doesn't trip the /build/ nginx rate limit (all clients share one NAT IP).
const STAGGER_MAX_MS = 3000;

// Code Engine credential storage
const STORAGE_KEY_CE_URL = 'doqumentation_ce_url';
const STORAGE_KEY_CE_TOKEN = 'doqumentation_ce_token';
const STORAGE_KEY_CE_SAVED_AT = 'doqumentation_ce_saved_at';

// Backend override (user-selected execution backend)
const STORAGE_KEY_BACKEND_OVERRIDE = 'doqumentation_backend_override';

// Qiskit version for the Binder (github-pages) backend. Selects which
// pre-built QuBins image tag (https://github.com/QuBins-org/qiskit-images) the
// mybinder URL points at. Only affects the Binder tier; CE/local are baked
// in / user-controlled. null = use the default (current) tag.
const STORAGE_KEY_QISKIT_VERSION = 'doqumentation_qiskit_version';
// Allow-list of exposed QuBins image tags (current + 2 prior, -xl size, plus
// the current minor's light -small image). Pre-2.0 Qiskit APIs differ enough
// that the tutorials won't run, so we don't expose older.
export const SUPPORTED_QISKIT_TAGS = ['2.5-xl', '2.5-small', '2.4-xl', '2.3-xl'] as const;
export type QiskitTag = typeof SUPPORTED_QISKIT_TAGS[number];
// The light image (QuBins versions/2.5-small/requirements.txt): qiskit,
// qiskit-aer and an unpinned qiskit-ibm-runtime only, so it ships the newest
// runtime (0.50.0 as of 2026-10-10) while 2.5-xl is held below 0.50 by
// qiskit-serverless (QuBins#148). No addons, no matplotlib/pylatexenc, no
// graphviz, and no nbgitpuller or git (see qiskitTagHasNbgitpuller). Offered
// to pages that need a newer runtime than the default image has
// (src/config/pageRequirements.json).
export const LIGHT_QISKIT_TAG: QiskitTag = '2.5-small';
/** Lowest qiskit-ibm-runtime LIGHT_QISKIT_TAG ships (unpinned there, so it only rises). */
export const LIGHT_QISKIT_RUNTIME = '0.50';
/** QuBins -small images ship neither nbgitpuller nor git, so "Open in JupyterLab" cannot git-pull into them. */
export function qiskitTagHasNbgitpuller(tag: QiskitTag): boolean {
  return !tag.endsWith('-small');
}
// Default Binder image tag = current Qiskit level. MUST stay in lockstep with
// the QuBins tag Dockerfile.jupyter builds the CE/Docker image FROM.
// A CI guard (ci.yml "qiskit-lockstep") fails the build if they diverge, so a
// bump of one can't silently leave the other on an older Qiskit.
// QuBins-org/qiskit-images keeps this image warm on mybinder (at least daily) by
// naming the tag in its own warm list; doQumentation has no warm-up of its
// own since 2026-10. Before changing the default, ask QuBins to warm the new
// tag. The other SUPPORTED_QISKIT_TAGS are not guaranteed warm; the Settings
// page says so.
export const DEFAULT_QISKIT_TAG: QiskitTag = '2.5-xl';

// Workshop pool (multiple CE instances for classroom use)
const STORAGE_KEY_WORKSHOP_POOL = 'doqumentation_workshop_pool';
const SESSION_KEY_WORKSHOP_ASSIGNED = 'dq-workshop-assigned';
const SESSION_KEY_WORKSHOP_POOL_VERSION = 'dq-workshop-pool-version';

// IBM Quantum plan type
const STORAGE_KEY_IBM_PLAN = 'doqumentation_ibm_plan';
const VALID_IBM_PLANS = ['open', 'payg', 'premium'] as const;
export type IBMQuantumPlan = typeof VALID_IBM_PLANS[number];

/** All Jupyter storage keys, exported for migration. */
export const ALL_JUPYTER_KEYS = [
  STORAGE_KEY_URL, STORAGE_KEY_TOKEN,
  STORAGE_KEY_IBM_TOKEN, STORAGE_KEY_IBM_CRN, STORAGE_KEY_IBM_SAVED_AT,
  STORAGE_KEY_IBM_TTL_DAYS, STORAGE_KEY_SIM_MODE, STORAGE_KEY_SIM_BACKEND,
  STORAGE_KEY_FAKE_DEVICE, STORAGE_KEY_FAKE_BACKENDS_CACHE,
  STORAGE_KEY_ACTIVE_MODE, STORAGE_KEY_EXECUTION_MODE, STORAGE_KEY_SUPPRESS_WARNINGS,
  STORAGE_KEY_CE_URL, STORAGE_KEY_CE_TOKEN, STORAGE_KEY_CE_SAVED_AT,
  STORAGE_KEY_BACKEND_OVERRIDE, STORAGE_KEY_IBM_PLAN,
  STORAGE_KEY_WORKSHOP_POOL, STORAGE_KEY_QISKIT_VERSION,
];

/** Metadata for an available backend shown in the backend selector UI. */
export interface AvailableBackend {
  environment: JupyterConfig['environment'];
  label: string;
  detail?: string;
}

const VALID_OVERRIDE_ENVIRONMENTS: JupyterConfig['environment'][] = [
  'custom', 'code-engine', 'github-pages', 'rasqberry',
];

/**
 * Get or set the user's backend override (preferred execution backend).
 * null means auto-detect (default priority: Custom > CE > Binder > Local).
 */
export function getBackendOverride(): JupyterConfig['environment'] | null {
  if (typeof window === 'undefined') return null;
  const val = getItem(STORAGE_KEY_BACKEND_OVERRIDE);
  if (val && VALID_OVERRIDE_ENVIRONMENTS.includes(val as JupyterConfig['environment'])) {
    return val as JupyterConfig['environment'];
  }
  return null;
}

export function setBackendOverride(env: JupyterConfig['environment'] | null): void {
  if (typeof window === 'undefined') return;
  if (env === null) {
    removeItem(STORAGE_KEY_BACKEND_OVERRIDE);
  } else {
    setItem(STORAGE_KEY_BACKEND_OVERRIDE, env);
  }
}

/**
 * Get/set the user's chosen Qiskit version (QuBins image tag) for the Binder
 * backend. null = use DEFAULT_QISKIT_TAG (the current version, kept in lockstep
 * with Dockerfile.jupyter's QuBins base). Validated against SUPPORTED_QISKIT_TAGS
 * so a stale/invalid stored value can never produce a broken Binder URL.
 */
export function getQiskitTag(): QiskitTag {
  if (typeof window === 'undefined') return DEFAULT_QISKIT_TAG;
  const val = getItem(STORAGE_KEY_QISKIT_VERSION);
  if (val && (SUPPORTED_QISKIT_TAGS as readonly string[]).includes(val)) {
    return val as QiskitTag;
  }
  return DEFAULT_QISKIT_TAG;
}

export function setQiskitTag(tag: QiskitTag | null): void {
  if (typeof window === 'undefined') return;
  if (tag === null || tag === DEFAULT_QISKIT_TAG) {
    removeItem(STORAGE_KEY_QISKIT_VERSION);
  } else {
    setItem(STORAGE_KEY_QISKIT_VERSION, tag);
  }
}

/**
 * Returns all backends that are currently available (have credentials or match hostname).
 * Used by the settings page to show the backend selector when multiple are available.
 */
export function getAvailableBackends(): AvailableBackend[] {
  if (typeof window === 'undefined') return [];
  const backends: AvailableBackend[] = [];
  const hostname = window.location.hostname;

  // Custom server?
  const customUrl = getItem(STORAGE_KEY_URL);
  if (customUrl && /^https?:\/\//i.test(customUrl)) {
    backends.push({ environment: 'custom', label: 'Custom Server', detail: customUrl });
  }

  // Code Engine? Workshop pool takes priority over single URL.
  const workshop = getWorkshopPool();
  if (workshop && workshop.pool.length > 0) {
    backends.push({
      environment: 'code-engine',
      label: 'Code Engine',
      detail: `Workshop (${workshop.pool.length} instances)`,
    });
  } else {
    checkCEExpiry();
    const ceUrl = getItem(STORAGE_KEY_CE_URL);
    if (ceUrl) {
      backends.push({ environment: 'code-engine', label: 'Code Engine', detail: ceUrl });
    }
  }

  // GitHub Pages / doqumentation.org?
  if (isGitHubPagesHostname(hostname)) {
    backends.push({ environment: 'github-pages', label: 'Binder', detail: 'mybinder.org' });
  }

  // Local / RasQberry? (A self-hosted container says so itself.)
  if (getRuntimeConfig().selfHosted === true || isLocalHostname(hostname)) {
    backends.push({ environment: 'rasqberry', label: 'Local / RasQberry' });
  }

  return backends;
}

function isGitHubPagesHostname(hostname: string): boolean {
  return (
    hostname.includes('github.io') ||
    hostname.includes('githubusercontent.com') ||
    hostname.endsWith('doqumentation.org')
  );
}

/** Fallback guess for a site that is not a self-hosted container (e.g. a
 *  local Jupyter on :8888 next to a dev server). Kept in step with the LAN
 *  hosts nginx.conf accepts: loopback, single-label names, router suffixes
 *  (.local, .lan, .home, .internal, .home.arpa), private and link-local IPv4. */
function isLocalHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname.includes('rasqberry') ||
    /\.(local|lan|home|internal|home\.arpa)$/.test(hostname) ||
    (hostname !== '' && !hostname.includes('.') && !hostname.includes(':')) ||
    hostname.startsWith('192.168.') ||
    hostname.startsWith('10.') ||
    hostname.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
  );
}

interface RuntimeConfig {
  /** Set by the offline container: Jupyter is behind this same origin (/api/). */
  selfHosted?: boolean;
  labEnabled?: boolean;
}

/** Settings a self-hosted container sets at start: docker-entrypoint.sh serves
 *  /runtime-config.js (static/runtime-config.js is the empty default, so the
 *  public site and the Code Engine image never claim to be self-hosted). */
function getRuntimeConfig(): RuntimeConfig {
  const rc = (window as unknown as { __DOQ_RUNTIME__?: RuntimeConfig }).__DOQ_RUNTIME__;
  return rc && typeof rc === 'object' ? rc : {};
}

/**
 * Build a JupyterConfig for a specific environment, or null if that
 * environment's prerequisites are not met (e.g. credentials expired).
 */
function buildConfigFor(env: JupyterConfig['environment']): JupyterConfig | null {
  switch (env) {
    case 'custom': {
      const customUrl = getItem(STORAGE_KEY_URL);
      if (!customUrl || !/^https?:\/\//i.test(customUrl)) return null;
      return {
        enabled: true,
        baseUrl: customUrl,
        wsUrl: customUrl.replace(/^http(s?):\/\//, 'ws$1://'),
        token: getItem(STORAGE_KEY_TOKEN) || '',
        thebeEnabled: true,
        labEnabled: true,
        environment: 'custom',
      };
    }
    case 'code-engine': {
      // Workshop pool takes priority over single CE URL
      const wsPool = getWorkshopPool();
      if (wsPool && wsPool.pool.length > 0) {
        const assigned = assignWorkshopInstance();
        if (assigned) {
          return {
            enabled: true,
            baseUrl: assigned,
            wsUrl: assigned.replace(/^http(s?):\/\//, 'ws$1://'),
            token: wsPool.token,
            thebeEnabled: true,
            labEnabled: true,
            binderUrl: assigned + '/build/gh/placeholder',
            environment: 'code-engine',
          };
        }
      }
      // Fall through to single CE URL
      const ceUrl = getItem(STORAGE_KEY_CE_URL);
      if (!ceUrl || !/^https?:\/\//i.test(ceUrl)) return null;
      checkCEExpiry();
      const ceUrlAfterCheck = getItem(STORAGE_KEY_CE_URL);
      if (!ceUrlAfterCheck) return null;
      const ceBase = ceUrlAfterCheck.replace(/\/+$/, '');
      return {
        enabled: true,
        baseUrl: ceBase,
        wsUrl: ceBase.replace(/^http(s?):\/\//, 'ws$1://'),
        token: getItem(STORAGE_KEY_CE_TOKEN) || '',
        thebeEnabled: true,
        labEnabled: true,
        binderUrl: ceBase + '/build/gh/placeholder',
        environment: 'code-engine',
      };
    }
    case 'github-pages': {
      if (!isGitHubPagesHostname(window.location.hostname)) return null;
      return {
        enabled: true,
        baseUrl: '',
        wsUrl: '',
        token: '',
        thebeEnabled: true,
        labEnabled: false,
        // QuBins pre-built image (https://github.com/QuBins-org/qiskit-images).
        // Tag = the user's chosen Qiskit version (Settings) or DEFAULT_QISKIT_TAG,
        // which is kept in lockstep with Dockerfile.jupyter's QuBins base
        // (CI-enforced). getQiskitTag() validates against the
        // allow-list, so this URL is always well-formed.
        binderUrl: `https://mybinder.org/v2/gh/QuBins-org/qiskit-images/${getQiskitTag()}`,
        environment: 'github-pages',
      };
    }
    case 'rasqberry': {
      const hostname = window.location.hostname;
      // The offline container declares itself in /runtime-config.js: then
      // Jupyter is always behind this origin, whatever the host name or port
      // (quantum-pi:8080, a .lan name, port 80, a TLS proxy on 443).
      const selfHosted = getRuntimeConfig().selfHosted === true;
      if (!selfHosted && !isLocalHostname(hostname)) return null;
      // Fallback guess without it: a non-standard port means the container's
      // nginx; otherwise a bare Jupyter on :8888 with the RasQberry token.
      const port = window.location.port;
      const isDocker = selfHosted || (port && port !== '80' && port !== '443' && port !== '8888');
      const origin = window.location.origin;
      return {
        enabled: true,
        baseUrl: isDocker ? origin : `http://${hostname}:8888`,
        wsUrl: isDocker ? origin.replace(/^http(s?):\/\//, 'ws$1://') : `ws://${hostname}:8888`,
        token: isDocker ? '' : 'rasqberry',
        thebeEnabled: true,
        // A workshop server hides "Open in Lab" from participants (LAB_ENABLED=false).
        labEnabled: getRuntimeConfig().labEnabled !== false,
        environment: 'rasqberry',
      };
    }
    default:
      return null;
  }
}

/**
 * Detect the current environment and return appropriate Jupyter config.
 * Respects user's backend override if set and still valid.
 */
export function detectJupyterConfig(): JupyterConfig {
  if (typeof window === 'undefined') {
    return getDisabledConfig('unknown');
  }

  // Check user override first
  const override = getBackendOverride();
  if (override) {
    const config = buildConfigFor(override);
    if (config) return config;
    // Override no longer valid (e.g. CE credentials expired) — clear it
    setBackendOverride(null);
  }

  // Auto-detect: Custom > Code Engine > GitHub Pages > Local
  return buildConfigFor('custom')
    ?? buildConfigFor('code-engine')
    ?? buildConfigFor('github-pages')
    ?? buildConfigFor('rasqberry')
    ?? getDisabledConfig('unknown');
}

function getDisabledConfig(environment: JupyterConfig['environment']): JupyterConfig {
  return {
    enabled: false,
    baseUrl: '',
    wsUrl: '',
    token: '',
    thebeEnabled: false,
    labEnabled: false,
    environment,
  };
}

/**
 * Save custom Jupyter server configuration
 */
export function saveJupyterConfig(url: string, token: string): void {
  if (typeof window === 'undefined') return;

  if (url) {
    setItem(STORAGE_KEY_URL, url);
    setItem(STORAGE_KEY_TOKEN, token);
  } else {
    removeItem(STORAGE_KEY_URL);
    removeItem(STORAGE_KEY_TOKEN);
  }
}

/**
 * Clear custom Jupyter server configuration
 */
export function clearJupyterConfig(): void {
  if (typeof window === 'undefined') return;

  removeItem(STORAGE_KEY_URL);
  removeItem(STORAGE_KEY_TOKEN);
}

// ── IBM Quantum credential storage ──

export function getSuppressWarnings(): boolean {
  if (typeof window === 'undefined') return true;
  const stored = getItem(STORAGE_KEY_SUPPRESS_WARNINGS);
  return stored === null ? true : stored === 'true';
}

export function setSuppressWarnings(suppress: boolean): void {
  if (typeof window === 'undefined') return;
  setItem(STORAGE_KEY_SUPPRESS_WARNINGS, String(suppress));
}

export function getCredentialTTLDays(): number {
  if (typeof window === 'undefined') return DEFAULT_TTL_DAYS;
  const stored = getItem(STORAGE_KEY_IBM_TTL_DAYS);
  if (!stored) return DEFAULT_TTL_DAYS;
  const n = Number(stored);
  return isFinite(n) && n >= 1 && n <= 365 ? n : DEFAULT_TTL_DAYS;
}

export function setCredentialTTLDays(days: number): void {
  if (typeof window === 'undefined') return;
  setItem(STORAGE_KEY_IBM_TTL_DAYS, String(days));
}

export function getIBMQuantumPlan(): IBMQuantumPlan {
  if (typeof window === 'undefined') return 'open';
  const stored = getItem(STORAGE_KEY_IBM_PLAN);
  return stored && (VALID_IBM_PLANS as readonly string[]).includes(stored)
    ? (stored as IBMQuantumPlan)
    : 'open';
}

export function setIBMQuantumPlan(plan: IBMQuantumPlan): void {
  if (typeof window === 'undefined') return;
  setItem(STORAGE_KEY_IBM_PLAN, plan);
}

function getCredentialTTLMs(): number {
  return getCredentialTTLDays() * 24 * 60 * 60 * 1000;
}

/** Check if credentials have expired. Auto-clears if expired. */
function checkCredentialExpiry(): boolean {
  const savedAt = getItem(STORAGE_KEY_IBM_SAVED_AT);
  if (!savedAt) return false;
  if (Date.now() - Number(savedAt) > getCredentialTTLMs()) {
    clearIBMQuantumCredentials();
    return true;
  }
  return false;
}

export function getIBMQuantumToken(): string {
  if (typeof window === 'undefined') return '';
  checkCredentialExpiry();
  return getItem(STORAGE_KEY_IBM_TOKEN) || '';
}

export function getIBMQuantumCRN(): string {
  if (typeof window === 'undefined') return '';
  checkCredentialExpiry();
  return getItem(STORAGE_KEY_IBM_CRN) || '';
}

export function getCredentialDaysRemaining(): number {
  if (typeof window === 'undefined') return -1;
  const savedAt = getItem(STORAGE_KEY_IBM_SAVED_AT);
  if (!savedAt) return -1;
  const remaining = getCredentialTTLMs() - (Date.now() - Number(savedAt));
  return Math.max(0, Math.ceil(remaining / (24 * 60 * 60 * 1000)));
}

export function saveIBMQuantumCredentials(token: string, crn: string): void {
  if (typeof window === 'undefined') return;
  setItem(STORAGE_KEY_IBM_TOKEN, token);
  setItem(STORAGE_KEY_IBM_CRN, crn);
  setItem(STORAGE_KEY_IBM_SAVED_AT, String(Date.now()));
}

export function clearIBMQuantumCredentials(): void {
  if (typeof window === 'undefined') return;
  removeItem(STORAGE_KEY_IBM_TOKEN);
  removeItem(STORAGE_KEY_IBM_CRN);
  removeItem(STORAGE_KEY_IBM_SAVED_AT);
}

// ── Code Engine credential storage ──

/** Check if CE credentials have expired. Auto-clears if expired. Uses same TTL as IBM credentials. */
function checkCEExpiry(): boolean {
  const savedAt = getItem(STORAGE_KEY_CE_SAVED_AT);
  if (!savedAt) return false;
  if (Date.now() - Number(savedAt) > getCredentialTTLMs()) {
    clearCodeEngineCredentials();
    return true;
  }
  return false;
}

export function getCodeEngineUrl(): string {
  if (typeof window === 'undefined') return '';
  checkCEExpiry();
  return getItem(STORAGE_KEY_CE_URL) || '';
}

export function getCodeEngineToken(): string {
  if (typeof window === 'undefined') return '';
  checkCEExpiry();
  return getItem(STORAGE_KEY_CE_TOKEN) || '';
}

export function saveCodeEngineCredentials(url: string, token: string): void {
  if (typeof window === 'undefined') return;
  setItem(STORAGE_KEY_CE_URL, url.replace(/\/+$/, ''));
  setItem(STORAGE_KEY_CE_TOKEN, token);
  setItem(STORAGE_KEY_CE_SAVED_AT, String(Date.now()));
}

export function clearCodeEngineCredentials(): void {
  if (typeof window === 'undefined') return;
  removeItem(STORAGE_KEY_CE_URL);
  removeItem(STORAGE_KEY_CE_TOKEN);
  removeItem(STORAGE_KEY_CE_SAVED_AT);
}

export function getCEDaysRemaining(): number {
  if (typeof window === 'undefined') return -1;
  const savedAt = getItem(STORAGE_KEY_CE_SAVED_AT);
  if (!savedAt) return -1;
  const remaining = getCredentialTTLMs() - (Date.now() - Number(savedAt));
  return Math.max(0, Math.ceil(remaining / (24 * 60 * 60 * 1000)));
}

// ── Workshop pool (multi-instance Code Engine for classrooms) ──

export interface WorkshopPool {
  pool: string[];
  token: string;
  version: number;
}

/** Save a workshop pool configuration. Validates that all URLs are https. */
export function saveWorkshopPool(pool: string[], token: string): void {
  if (typeof window === 'undefined') return;
  const validated = pool
    .map(u => u.replace(/\/+$/, ''))
    .filter(u => /^https:\/\//i.test(u));
  if (validated.length === 0) return;
  const existing = getWorkshopPool();
  const version = existing ? existing.version + 1 : 1;
  setItem(STORAGE_KEY_WORKSHOP_POOL, JSON.stringify({ pool: validated, token, version }));
}

/** Read the current workshop pool, or null if not configured. */
export function getWorkshopPool(): WorkshopPool | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = getItem(STORAGE_KEY_WORKSHOP_POOL);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.pool) && parsed.pool.length > 0) return parsed;
    return null;
  } catch {
    return null;
  }
}

/** Clear the workshop pool and session assignment. */
export function clearWorkshopPool(): void {
  if (typeof window === 'undefined') return;
  removeItem(STORAGE_KEY_WORKSHOP_POOL);
  try {
    sessionStorage.removeItem(SESSION_KEY_WORKSHOP_ASSIGNED);
    sessionStorage.removeItem(SESSION_KEY_WORKSHOP_POOL_VERSION);
  } catch { /* ignore */ }
}

/**
 * Get or assign an instance from the workshop pool for this tab.
 * Sticky via sessionStorage — once assigned, this tab stays on the same instance.
 * Re-assigns if the pool version has changed or the assigned URL is no longer in the pool.
 */
export function assignWorkshopInstance(): string | null {
  if (typeof window === 'undefined') return null;
  const pool = getWorkshopPool();
  if (!pool || pool.pool.length === 0) return null;

  try {
    const current = sessionStorage.getItem(SESSION_KEY_WORKSHOP_ASSIGNED);
    const savedVersion = sessionStorage.getItem(SESSION_KEY_WORKSHOP_POOL_VERSION);

    // Keep current assignment if still valid and pool version matches
    if (current && pool.pool.includes(current) && savedVersion === String(pool.version)) {
      return current;
    }

    // Assign: pick random instance
    const idx = Math.floor(Math.random() * pool.pool.length);
    const assigned = pool.pool[idx];
    sessionStorage.setItem(SESSION_KEY_WORKSHOP_ASSIGNED, assigned);
    sessionStorage.setItem(SESSION_KEY_WORKSHOP_POOL_VERSION, String(pool.version));
    return assigned;
  } catch {
    // sessionStorage unavailable — pick random without sticking
    return pool.pool[Math.floor(Math.random() * pool.pool.length)];
  }
}

/** Get the currently assigned workshop instance for this tab, without assigning a new one. */
export function getWorkshopAssignment(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return sessionStorage.getItem(SESSION_KEY_WORKSHOP_ASSIGNED);
  } catch {
    return null;
  }
}

/** Stats for a single workshop instance, returned by the /stats endpoint. */
export type InstanceStats = {
  url: string;
  kernels: number;
  kernelsBusy: number;
  connections: number;
  uptimeSeconds: number;
  memoryMb: number | null;
  memoryTotalMb: number | null;
  peakKernels: number;
  peakConnections: number;
  totalSseConnections: number;
  status: 'online' | 'starting' | 'offline';
};

const OFFLINE_STATS: Omit<InstanceStats, 'url' | 'status'> = {
  kernels: 0, kernelsBusy: 0, connections: 0, uptimeSeconds: 0,
  memoryMb: null, memoryTotalMb: null,
  peakKernels: 0, peakConnections: 0, totalSseConnections: 0,
};

/**
 * Query /stats on each instance in the pool. Returns enriched stats per instance.
 * Used by the organizer dashboard and optionally for load-aware assignment.
 */
export async function getWorkshopInstanceStats(
  pool: string[],
): Promise<InstanceStats[]> {
  const results = await Promise.all(
    pool.map(async (url): Promise<InstanceStats> => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const resp = await fetch(`${url}/stats`, { signal: controller.signal, mode: 'cors' });
        clearTimeout(timeout);
        if (resp.ok) {
          const data = await resp.json();
          return {
            url,
            kernels: data.kernels ?? 0,
            kernelsBusy: data.kernels_busy ?? 0,
            connections: data.connections ?? 0,
            uptimeSeconds: data.uptime_seconds ?? 0,
            memoryMb: data.memory_mb ?? null,
            memoryTotalMb: data.memory_total_mb ?? null,
            peakKernels: data.peak_kernels ?? 0,
            peakConnections: data.peak_connections ?? 0,
            totalSseConnections: data.total_sse_connections ?? 0,
            status: 'online',
          };
        }
        if (resp.status === 502 || resp.status === 503) {
          return { url, ...OFFLINE_STATS, status: 'starting' };
        }
        return { url, ...OFFLINE_STATS, status: 'offline' };
      } catch {
        return { url, ...OFFLINE_STATS, status: 'offline' };
      }
    }),
  );
  return results;
}

// ── Execution mode ──

export type ExecutionMode = 'aer' | 'fake' | 'credentials' | 'none';
export type SimulatorBackend = 'aer' | 'fake';

const VALID_EXECUTION_MODES: readonly ExecutionMode[] = ['aer', 'fake', 'credentials', 'none'];

/** One-time migration from old keys (simulator_mode + active_mode) to execution_mode. */
let executionModeMigrated = false;
function migrateExecutionMode(): void {
  if (executionModeMigrated) return;
  executionModeMigrated = true;
  if (getItem(STORAGE_KEY_EXECUTION_MODE)) return; // already migrated

  const simMode = getItem(STORAGE_KEY_SIM_MODE);
  const activeMode = getItem(STORAGE_KEY_ACTIVE_MODE);
  const simBackend = getItem(STORAGE_KEY_SIM_BACKEND);

  let mode: ExecutionMode = 'aer'; // default
  if (activeMode === 'credentials') {
    mode = 'credentials';
  } else if (simMode === 'false') {
    mode = getItem(STORAGE_KEY_IBM_TOKEN) ? 'credentials' : 'none';
  } else {
    // simMode was true or unset (default true)
    mode = simBackend === 'fake' ? 'fake' : 'aer';
  }

  // Only write if we had old keys to migrate from
  if (simMode !== null || activeMode !== null) {
    setItem(STORAGE_KEY_EXECUTION_MODE, mode);
    removeItem(STORAGE_KEY_SIM_MODE);
    removeItem(STORAGE_KEY_ACTIVE_MODE);
  }
}

export function getExecutionMode(): ExecutionMode {
  if (typeof window === 'undefined') return 'aer';
  migrateExecutionMode();
  const stored = getItem(STORAGE_KEY_EXECUTION_MODE);
  return stored && VALID_EXECUTION_MODES.includes(stored as ExecutionMode)
    ? (stored as ExecutionMode)
    : 'aer';
}

export function setExecutionMode(mode: ExecutionMode): void {
  if (typeof window === 'undefined') return;
  setItem(STORAGE_KEY_EXECUTION_MODE, mode);
}

/** Derived: true when execution mode is a simulator (aer or fake). */
export function getSimulatorMode(): boolean {
  const mode = getExecutionMode();
  return mode === 'aer' || mode === 'fake';
}

/** Derived: returns the simulator backend type from execution mode. */
export function getSimulatorBackend(): SimulatorBackend {
  return getExecutionMode() === 'fake' ? 'fake' : 'aer';
}

/** Default device in Simulator Mode: the fake device until the user picks one,
 *  and the shape of the ideal "aer" simulator. A 156-qubit Heron (CZ), the
 *  generation the docs are written for. scripts/check-simulator-mode.py reads it. */
export const DEFAULT_FAKE_DEVICE = 'FakeFez';

export function getFakeDevice(): string {
  if (typeof window === 'undefined') return DEFAULT_FAKE_DEVICE;
  return getItem(STORAGE_KEY_FAKE_DEVICE) || DEFAULT_FAKE_DEVICE;
}

/** True when the user picked a fake device in Settings (not just the default). */
export function isFakeDeviceChosen(): boolean {
  if (typeof window === 'undefined') return false;
  return !!getItem(STORAGE_KEY_FAKE_DEVICE);
}

export function setFakeDevice(name: string): void {
  if (typeof window === 'undefined') return;
  setItem(STORAGE_KEY_FAKE_DEVICE, name);
}

export function getCachedFakeBackends(): Array<{name: string; qubits: number}> | null {
  if (typeof window === 'undefined') return null;
  try {
    const cached = getItem(STORAGE_KEY_FAKE_BACKENDS_CACHE);
    return cached ? JSON.parse(cached) : null;
  } catch {
    return null;
  }
}

export function setCachedFakeBackends(backends: Array<{name: string; qubits: number}>): void {
  if (typeof window === 'undefined') return;
  setItem(STORAGE_KEY_FAKE_BACKENDS_CACHE, JSON.stringify(backends));
}

/**
 * Test connection to a Jupyter server
 */
export async function testJupyterConnection(
  url: string,
  token: string,
  onStatus?: (message: string) => void,
): Promise<{
  success: boolean;
  message: string;
}> {
  const headers: HeadersInit = {};
  if (token) {
    headers['Authorization'] = `token ${token}`;
  }
  const apiUrl = `${url}/api/status`;

  // Retry up to 6 times (total ~90s) to handle CE cold starts.
  const maxAttempts = 6;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (attempt === 1) {
        onStatus?.('Connecting...');
      } else {
        onStatus?.(`Server is starting up... (attempt ${attempt}/${maxAttempts})`);
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const response = await fetch(apiUrl, {
        method: 'GET',
        headers,
        mode: 'cors',
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (response.ok) {
        return { success: true, message: 'Connected!' };
      } else if (response.status === 502 || response.status === 503) {
        // Server starting up — retry
        if (attempt < maxAttempts) continue;
        return {
          success: false,
          message: `Server not ready after ${maxAttempts} attempts (${response.status}). Try again in a moment.`,
        };
      } else {
        return {
          success: false,
          message: `Connection failed: ${response.status} ${response.statusText}`,
        };
      }
    } catch (error) {
      // Timeout or network error — retry on cold start
      if (attempt < maxAttempts) continue;
      return {
        success: false,
        message: `Connection error: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
  return { success: false, message: 'Connection failed after all attempts.' };
}

/**
 * Get the JupyterLab URL for a specific notebook
 */
export function getLabUrl(config: JupyterConfig, notebookPath: string): string | null {
  if (!config.labEnabled || !config.baseUrl) {
    return null;
  }

  // Notebook path maps directly to the container/notebooks branch layout
  // (e.g. tutorials/hello-world.ipynb). Bare names get tutorials/ prefix.
  const cleanPath = mapBinderNotebookPath(notebookPath);
  const encodedPath = cleanPath.split('/').map(encodeURIComponent).join('/');
  const tokenParam = config.token ? `?token=${encodeURIComponent(config.token)}` : '';
  return `${config.baseUrl}/lab/tree/${encodedPath}${tokenParam}`;
}

/**
 * Owner/repo + branch holding a locale's notebooks for nbgitpuller to pull.
 * Every target holds ONE language only, so a Binder session clones ~120 MB
 * instead of every language.
 * EN uses this repo's `notebooks-en` branch (English notebooks only,
 * published by deploy.yml). The `notebooks` branch also carries every
 * locale's subdirectory (~3 GB, for the Code Engine image), so it must not
 * be the nbgitpuller source.
 * Translated locales each have a satellite repo (`doqumentation-{locale}`)
 * with a dedicated notebooks branch maintained by deploy-locales.yml.
 */
function getNotebookContentRepo(locale?: string): { repoUrl: string; repoDir: string; branch: string } {
  const isEn = !locale || locale === 'en';
  // nbgitpuller clones into /home/jovyan/{last-path-segment-of-repo-url}/,
  // so the urlpath we send must include that segment as a prefix or Lab
  // resolves the path against /home/jovyan/ and 404s.
  return isEn
    ? {
        repoUrl: 'https://github.com/JanLahmann/doQumentation',
        repoDir: 'doQumentation',
        branch: 'notebooks-en',
      }
    : {
        repoUrl: `https://github.com/JanLahmann/doqumentation-${locale}`,
        repoDir: `doqumentation-${locale}`,
        branch: 'notebooks',
      };
}

/**
 * Build an nbgitpuller `git-pull` query that clones the right notebooks
 * branch into the running session and lands the user at `lab/tree/{path}`.
 * Returns just the query (no leading `?`); the caller chooses whether to
 * URL-encode it for the outer mybinder URL or pass it raw to a JupyterHub
 * session URL.
 */
function buildNbgitpullerQuery(notebookPath: string, locale?: string): string {
  const { repoUrl, repoDir, branch } = getNotebookContentRepo(locale);
  // Each satellite holds one locale at the branch root; EN main repo holds
  // EN notebooks at the root (locale subdirs aren't used by nbgitpuller).
  const path = mapBinderNotebookPath(notebookPath);
  const params = new URLSearchParams({
    repo: repoUrl,
    branch,
    urlpath: `lab/tree/${repoDir}/${path}`,
  });
  return `git-pull?${params.toString()}`;
}

/**
 * Get the Binder JupyterLab URL for a specific notebook.
 * Opens a QuBins session (lightweight Qiskit kernel image), then nbgitpuller
 * clones the locale's notebooks into the session at launch time.
 */
export function getBinderLabUrl(config: JupyterConfig, notebookPath: string, locale?: string): string | null {
  if (!config.binderUrl) return null;
  const gitPullQuery = buildNbgitpullerQuery(notebookPath, locale);
  // A light (-small) image has no nbgitpuller: a fresh launch from this link
  // uses the default image instead (openBinderLab copies the notebook into a
  // running light session through the contents API).
  const binderUrl = config.environment === 'github-pages' && !qiskitTagHasNbgitpuller(getQiskitTag())
    ? `https://mybinder.org/v2/gh/QuBins-org/qiskit-images/${DEFAULT_QISKIT_TAG}`
    : config.binderUrl;
  // mybinder's `urlpath` query param is forwarded to the JupyterHub user
  // session as the post-launch URL. The whole nbgitpuller query is
  // URL-encoded once into that param.
  return `${binderUrl}?urlpath=${encodeURIComponent(gitPullQuery)}`;
}

// ── Binder session reuse ──

export interface BinderSession {
  url: string;      // e.g. "https://hub.2i2c.mybinder.org/user/janlahmann-doqumentation-HASH/"
  token: string;
  lastUsed: number; // Date.now()
}

const BINDER_SESSION_KEY = 'dq-binder-session';
const BINDER_IDLE_LIMIT = 8 * 60 * 1000; // 8 min (safety margin before 10 min Binder timeout)

export function getBinderSession(): BinderSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(BINDER_SESSION_KEY);
    if (!raw) return null;
    const session: BinderSession = JSON.parse(raw);
    if (Date.now() - session.lastUsed > BINDER_IDLE_LIMIT) {
      sessionStorage.removeItem(BINDER_SESSION_KEY);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

function saveBinderSession(url: string, token: string): void {
  sessionStorage.setItem(BINDER_SESSION_KEY, JSON.stringify({
    url, token, lastUsed: Date.now(),
  }));
}

export function touchBinderSession(): void {
  const session = getBinderSession();
  if (session) {
    session.lastUsed = Date.now();
    sessionStorage.setItem(BINDER_SESSION_KEY, JSON.stringify(session));
  }
}

export function clearBinderSession(): void {
  sessionStorage.removeItem(BINDER_SESSION_KEY);
}

/** Map notebookPath to the notebooks branch layout. Bare names get tutorials/ prefix. */
export function mapBinderNotebookPath(notebookPath: string, locale?: string): string {
  let nbPath = notebookPath;
  if (!nbPath.includes('/')) {
    nbPath = `tutorials/${nbPath}`;
  }
  return locale && locale !== 'en' ? `${locale}/${nbPath}` : nbPath;
}

/** Active Binder EventSource — stored so it can be cancelled externally. */
let activeBinderES: EventSource | null = null;
/**
 * Teardown for the in-progress build: clears the build's timeout and marks it
 * settled so closing the ES does NOT trigger onerror → workshop failover. Set
 * by ensureBinderSession, called by cancelBinderBuild.
 */
let activeBinderBuildCancel: (() => void) | null = null;

/** Cancel an in-progress Binder build. Safe to call when no build is active. */
export function cancelBinderBuild(): void {
  // Run the build's own teardown first (clears its timeout + marks it settled
  // so the ES close below is treated as an intentional cancel, not an error).
  if (activeBinderBuildCancel) {
    activeBinderBuildCancel();
    activeBinderBuildCancel = null;
  }
  if (activeBinderES) {
    activeBinderES.close();
    activeBinderES = null;
  }
}

/**
 * Ensure a Binder session exists — return existing or start a new build.
 * Shared by both "Open in Binder JupyterLab" and thebelab code execution.
 */
export function ensureBinderSession(
  config: JupyterConfig,
  onProgress?: (phase: string) => void,
  // Internal: remaining workshop-pool failover hops. Bounds the onerror
  // failover so a fully-down pool doesn't walk the instance ring forever
  // (thundering herd). Defaults to pool-size-1 on the first call.
  failoverBudget?: number,
): Promise<BinderSession> {
  const existing = getBinderSession();
  if (existing) {
    // Discard a cached session whose host doesn't match where this config now
    // points. Covers both the github-pages↔CE swap AND the CE↔CE / CE↔custom
    // swaps (e.g. a workshop pool reassigned to a different instance): the old
    // guard only checked mybinder-vs-not, so a session on CE instance A could be
    // reused while the config targets instance B. Binder federation rotates
    // hosts per build, so for Binder we only assert it's still a mybinder host;
    // for everything else we require an exact host match.
    try {
      const sessionHost = new URL(existing.url).host;
      const configIsBinder = config.environment === 'github-pages';
      const sessionIsBinder = sessionHost.includes('mybinder.org');
      let mismatch = sessionIsBinder !== configIsBinder;
      if (!mismatch && !configIsBinder) {
        // Non-Binder: require the session host to match the config's target host.
        const targetUrl = config.binderUrl || config.baseUrl;
        try {
          const targetHost = new URL(targetUrl).host;
          if (targetHost && sessionHost !== targetHost) mismatch = true;
        } catch { /* unparseable target — fall through to probe */ }
      }
      if (mismatch) {
        clearBinderSession();
        return ensureBinderSession(config, onProgress);
      }
    } catch { /* malformed URL — probe will catch it */ }
    // Probe the server to confirm the container is still alive.
    // A dead/culled container returns a network error or non-200 status.
    return fetch(`${existing.url}api/status?token=${encodeURIComponent(existing.token)}`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    }).then((resp) => {
      if (resp.ok) {
        touchBinderSession();
        onProgress?.('ready');
        return existing;
      }
      // Server responded but session is invalid — clear and rebuild
      clearBinderSession();
      return ensureBinderSession(config, onProgress);
    }).catch(() => {
      // Network error / timeout — container is gone, clear and rebuild
      clearBinderSession();
      return ensureBinderSession(config, onProgress);
    });
  }

  if (!config.binderUrl) return Promise.reject(new Error('No Binder URL'));

  return new Promise((resolve, reject) => {
    const buildUrl = config.binderUrl!.replace('/v2/', '/build/');
    let settled = false;
    let es: EventSource | null = null;
    let timeout: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      activeBinderES = null;
      activeBinderBuildCancel = null;
    };

    // Connect stagger: at a workshop start, every client would otherwise open its
    // SSE in the same instant — a connect-storm that trips the /build/ nginx rate
    // limit (all clients share one NAT IP) and stampedes the pod. Spread workshop
    // clients over a random 0–3s window. Solo public-Binder users get no delay.
    const isWorkshop = getWorkshopPool() != null || config.environment === 'code-engine';
    const staggerMs = isWorkshop ? Math.floor(Math.random() * STAGGER_MAX_MS) : 0;

    const startBuild = () => {
      if (settled) return; // cancelled during the stagger delay
      onProgress?.('connecting');
      es = new EventSource(buildUrl);
      activeBinderES = es;

      // 20-minute timeout — Binder builds can be slow but shouldn't hang forever
      timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        onProgress?.('failed');
        es?.close();
        reject(new Error('Binder build timed out after 20 minutes'));
      }, 20 * 60 * 1000);

      wireEventSource();
    };

    const staggerTimer = setTimeout(startBuild, staggerMs);

    // Let cancelBinderBuild() tear this build down cleanly: stop the stagger/timeout
    // and mark settled so the subsequent es.close() doesn't fire onerror → failover.
    activeBinderBuildCancel = () => {
      if (settled) return;
      settled = true;
      clearTimeout(staggerTimer);
      if (timeout) clearTimeout(timeout);
      cleanup();
      reject(new Error('Binder build cancelled'));
    };

    function wireEventSource() {
      const src = es;
      if (!src) return;

      src.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.phase) onProgress?.(data.phase);
          if (data.phase === 'ready' && data.url && data.token) {
            settled = true;
            if (timeout) clearTimeout(timeout);
            cleanup();
            saveBinderSession(data.url, data.token);
            src.close();
            resolve({ url: data.url, token: data.token, lastUsed: Date.now() });
          }
          if (data.phase === 'failed') {
            settled = true;
            if (timeout) clearTimeout(timeout);
            cleanup();
            src.close();
            reject(new Error('Binder build failed'));
          }
        } catch { /* ignore parse errors from heartbeat comments */ }
      };
      src.onerror = () => {
        if (settled) return;
        settled = true;
        if (timeout) clearTimeout(timeout);
        cleanup();
        src.close();

        // Workshop failover: try the next instance in the pool, but only while
        // we have failover budget left. The budget starts at pool-size-1 and
        // decrements per hop, so a fully-down pool is tried at most once around
        // the ring and then gives up — instead of recursing forever.
        const wsPool = getWorkshopPool();
        const budget = failoverBudget ?? (wsPool ? wsPool.pool.length - 1 : 0);
        if (wsPool && wsPool.pool.length > 1 && budget > 0) {
          const current = getWorkshopAssignment();
          const currentIdx = current ? wsPool.pool.indexOf(current) : -1;
          const nextIdx = (currentIdx + 1) % wsPool.pool.length;
          const next = wsPool.pool[nextIdx];
          try {
            sessionStorage.setItem(SESSION_KEY_WORKSHOP_ASSIGNED, next);
          } catch { /* ignore */ }
          // Rebuild config with new instance and retry with one less hop.
          const retryConfig: JupyterConfig = {
            ...config,
            baseUrl: next,
            wsUrl: next.replace(/^http(s?):\/\//, 'ws$1://'),
            token: wsPool.token,
            binderUrl: next + '/build/gh/placeholder',
          };
          onProgress?.('connecting');
          ensureBinderSession(retryConfig, onProgress, budget - 1).then(resolve).catch(reject);
          return;
        }

        onProgress?.('failed');
        reject(new Error('Binder connection error'));
      };
    }
  });
}

/**
 * Open a notebook in Binder JupyterLab, reusing an existing session if available.
 *
 * Opens a blank tab immediately (to avoid popup blockers — window.open must be
 * called synchronously from the user click handler), then navigates it to
 * JupyterLab when the Binder session is ready.
 *
 * First call: starts a Binder build via SSE, stores the session URL + token,
 * and navigates the tab to JupyterLab when ready.
 * Subsequent calls (within 8 min): navigates directly (session already exists).
 */
/** Default English phase hints for the CE loading tab */
const CE_TAB_PHASE_HINTS: Record<string, string> = {
  connecting: 'Connecting to Code Engine\u2026',
  launching:  'Starting Jupyter server\u2026',
  ready:      'Connected!',
};

/** Phase hints for the Binder loading tab (ids shared with ExecutableCode) */
function binderTabPhaseHints(): Record<string, string> {
  return {
    connecting: 'Connecting to mybinder.org\u2026',
    waiting:    'Waiting in queue\u2026',
    fetching:   translate({id: 'executable.status.binderFetching.v2', message: 'Fetching repo...'}),
    building:   translate({id: 'executable.status.binderBuilding.v2', message: 'Building image...'}),
    pushing:    translate({id: 'executable.status.binderPushing.v2', message: 'Pushing image...'}),
    built:      'Image ready \u2014 launching JupyterLab\u2026',
    launching:  translate({id: 'executable.status.binderLaunching.v2', message: 'Launching server...'}),
  };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function makeTabHtml(title: string, initialPhase: string, warning: string): string {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  body { font-family: system-ui, sans-serif; padding: 2rem; color: #333; background: #fafafa; }
  #phase { font-size: 1.1rem; margin-bottom: 0.5rem; }
  #elapsed { font-size: 0.9rem; color: #888; }
  #warning { margin-top: 1rem; padding: 0.75rem 1rem; border-radius: 6px;
    background: #fff8e1; border: 1px solid #ffe082; color: #b45309; display: none; }
</style></head><body>
  <div id="phase">${escapeHtml(initialPhase)}</div>
  <div id="elapsed"></div>
  <div id="warning">${escapeHtml(warning)}</div>
</body></html>`;
}

function formatElapsedCompact(s: number): string {
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r > 0 ? `${m}m ${r}s` : `${m}m`;
}

/**
 * Copy one notebook from its notebooks branch into a running session's home
 * directory (Jupyter contents API) and return the Lab URL that opens it. Used
 * for light images, which cannot git-pull. On failure, returns the Lab root.
 */
async function copyNotebookIntoSession(session: BinderSession, notebookPath: string, locale?: string): Promise<string> {
  const token = encodeURIComponent(session.token);
  const { repoUrl, branch } = getNotebookContentRepo(locale);
  const path = mapBinderNotebookPath(notebookPath);
  const name = path.split('/').pop() || path;
  try {
    const repo = repoUrl.replace('https://github.com/', '');
    const resp = await fetch(`https://raw.githubusercontent.com/${repo}/${branch}/${path}`);
    if (!resp.ok) throw new Error(`notebook fetch ${resp.status}`);
    const content = await resp.json();
    const put = await fetch(`${session.url}api/contents/${encodeURIComponent(name)}?token=${token}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'notebook', format: 'json', content }),
    });
    if (!put.ok) throw new Error(`contents PUT ${put.status}`);
    return `${session.url}lab/tree/${encodeURIComponent(name)}?token=${token}`;
  } catch (err) {
    console.warn('[jupyter] could not copy the notebook into the session:', err);
    return `${session.url}lab?token=${token}`;
  }
}

export function openBinderLab(
  config: JupyterConfig,
  notebookPath: string,
  locale?: string,
  onProgress?: (phase: string) => void,
): void {
  const nbPath = mapBinderNotebookPath(notebookPath, locale);
  const isCE = config.environment === 'code-engine';
  const phaseHints = isCE ? CE_TAB_PHASE_HINTS : binderTabPhaseHints();
  const cacheMissWarning = translate({id: 'executable.status.binderCacheMiss.v2', message: '\u26a0 This Binder server has to build the image first (it downloads about 1 GB), which can take up to about 10 minutes.'});
  const tabTitle = isCE ? 'Starting Code Engine\u2026' : 'Starting Binder\u2026';
  const initialPhase = isCE ? 'Connecting to Code Engine\u2026' : 'Connecting to mybinder.org\u2026';

  // Open tab synchronously from click handler to avoid popup blockers.
  const tab = window.open('about:blank', '_blank');
  if (tab) {
    tab.document.open();
    tab.document.write(makeTabHtml(tabTitle, initialPhase, cacheMissWarning));
    tab.document.close();
  }

  const startTime = Date.now();
  let timerInterval: ReturnType<typeof setInterval> | null = null;

  // Start elapsed timer in the tab
  if (tab) {
    timerInterval = setInterval(() => {
      if (tab.closed) { if (timerInterval) clearInterval(timerInterval); return; }
      try {
        const el = tab.document.getElementById('elapsed');
        if (el) el.textContent = formatElapsedCompact(Math.floor((Date.now() - startTime) / 1000));
      } catch { /* tab navigated away or closed */ }
    }, 1000);
  }

  ensureBinderSession(config, (phase) => {
    onProgress?.(phase);
    if (!tab || tab.closed) return;
    try {
      const phaseEl = tab.document.getElementById('phase');
      if (phaseEl) phaseEl.textContent = phaseHints[phase] || phase;
      if (phase === 'building') {
        const warn = tab.document.getElementById('warning');
        if (warn) warn.style.display = 'block';
      }
    } catch { /* tab navigated away */ }
  }).then(async (session) => {
    if (timerInterval) clearInterval(timerInterval);
    let labUrl: string;
    if (isCE) {
      // CE has notebooks baked into the image at /home/jovyan/{locale}/{path}.
      const encodedNbPath = nbPath.split('/').map(encodeURIComponent).join('/');
      labUrl = `${session.url}lab/tree/${encodedNbPath}?token=${encodeURIComponent(session.token)}`;
    } else if (!qiskitTagHasNbgitpuller(getQiskitTag())) {
      // A light (-small) image has no nbgitpuller: copy this one notebook into
      // the session through the Jupyter contents API instead.
      labUrl = await copyNotebookIntoSession(session, notebookPath, locale);
    } else {
      // QuBins image has no notebooks — nbgitpuller clones them in.
      const gitPullQuery = buildNbgitpullerQuery(notebookPath, locale);
      labUrl = `${session.url}${gitPullQuery}&token=${encodeURIComponent(session.token)}`;
    }
    if (tab && !tab.closed) {
      tab.location.href = labUrl;
    } else {
      window.open(labUrl, '_blank');
    }
    onProgress?.('ready');
  }).catch(() => {
    if (timerInterval) clearInterval(timerInterval);
    if (tab && !tab.closed) {
      try {
        const phaseEl = tab.document.getElementById('phase');
        if (phaseEl) {
          phaseEl.textContent = isCE
            ? 'Code Engine connection failed. Close this tab and check your settings.'
            : 'Binder build failed. Close this tab and try again, or use Colab.';
          phaseEl.style.color = '#d32f2f';
        }
      } catch { tab.close(); }
    }
  });
}

/**
 * Get the Google Colab URL for a notebook.
 * Uses the /github/ scheme (Colab's /url/ scheme blocks non-GitHub domains).
 * Points to processed notebooks with pip install cells injected.
 * EN: main repo notebooks branch. Translated: satellite repo gh-pages branch.
 */
export function getColabUrl(notebookPath: string, locale?: string): string {
  // Reuse shared path mapping (adds tutorials/ prefix for bare names)
  const nbPath = mapBinderNotebookPath(notebookPath);
  if (locale && locale !== 'en') {
    return `https://colab.research.google.com/github/JanLahmann/doqumentation-${locale}/blob/gh-pages/notebooks/${nbPath}`;
  }
  return `https://colab.research.google.com/github/JanLahmann/doQumentation/blob/notebooks/${nbPath}`;
}
