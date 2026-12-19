import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  GitMerge,
  Plus,
  Send,
  Trash2,
  Webhook,
  XCircle,
  Zap,
} from 'lucide-react';
import { downloadTextFile } from '../lib/markdown';
import { getOrCreateClientId } from '../lib/storage';

interface AstraFlowViewProps {
  authToken: string | null;
  isGuest: boolean;
}

interface FlowRecipe {
  id: string;
  name: string;
  trigger: string;
  transform: string;
  action: string;
  targetUrl: string;
}

interface WebhookTestResult {
  reachable: boolean;
  status: number;
  statusText: string;
  latencyMs: number;
  contentType: string;
  responsePreview: string;
}

const DEFAULT_RECIPES: FlowRecipe[] = [
  {
    id: 'flow-1',
    name: 'NI Chat Summary → n8n Notion Archive',
    trigger: 'When Astra NI exports a Blueprint or Checklist',
    transform: 'Format JSON payload with title, markdown summary & tags',
    action: 'POST to n8n Webhook → Create Notion Page',
    targetUrl: 'https://httpbin.org/post',
  },
  {
    id: 'flow-2',
    name: 'Astra Lens OCR → Google Sheets Row',
    trigger: 'When Astra Lens extracts text from an invoice or receipt',
    transform: 'Parse vendor, date, total INR & line items',
    action: 'POST to Make / n8n Webhook → Append Sheet Row',
    targetUrl: 'https://httpbin.org/post',
  },
];

export function AstraFlowView({ authToken, isGuest }: AstraFlowViewProps) {
  const [recipes, setRecipes] = useState<FlowRecipe[]>(DEFAULT_RECIPES);
  const [newName, setNewName] = useState('');
  const [newTrigger, setNewTrigger] = useState('New NI Chat Output');
  const [newTransform, setNewTransform] = useState('Extract Structured JSON');
  const [newAction, setNewAction] = useState('POST Webhook to n8n');

  // Webhook Tester state
  const [webhookUrl, setWebhookUrl] = useState('https://httpbin.org/post');
  const [httpMethod, setHttpMethod] = useState<'POST' | 'GET'>('POST');
  const [payloadText, setPayloadText] = useState(
    JSON.stringify(
      {
        source: 'astra_sero_os_v3',
        event: 'flow.test',
        message: 'Hello from Astra Flow Neural Intelligence Automation',
      },
      null,
      2,
    ),
  );
  const [customHeaderName, setCustomHeaderName] = useState('X-Astra-Flow');
  const [customHeaderValue, setCustomHeaderValue] = useState('v3-live');
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<WebhookTestResult | null>(null);

  function handleAddRecipe(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const created: FlowRecipe = {
      id: `flow-${Date.now().toString(36)}`,
      name: newName.trim(),
      trigger: newTrigger,
      transform: newTransform,
      action: newAction,
      targetUrl: webhookUrl.trim() || 'https://httpbin.org/post',
    };
    setRecipes((prev) => [created, ...prev]);
    setNewName('');
  }

  async function handleTestWebhook(e: FormEvent) {
    e.preventDefault();
    if (!webhookUrl.trim() || testing) return;
    setTesting(true);
    setTestError(null);
    setTestResult(null);

    let parsedPayload: unknown = {};
    if (httpMethod === 'POST') {
      try {
        parsedPayload = JSON.parse(payloadText || '{}');
      } catch {
        setTestError('JSON payload is invalid. Please fix JSON syntax before sending.');
        setTesting(false);
        return;
      }
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/flow/test-webhook', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          url: webhookUrl.trim(),
          method: httpMethod,
          payload: parsedPayload,
          customHeaderName,
          customHeaderValue,
          isGuest,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setTestError(data.error || 'Webhook test blocked or failed.');
        return;
      }
      setTestResult({
        reachable: Boolean(data.reachable),
        status: Number(data.status || 0),
        statusText: String(data.statusText || ''),
        latencyMs: Number(data.latencyMs || 0),
        contentType: String(data.contentType || ''),
        responsePreview: String(data.responsePreview || ''),
      });
    } catch {
      setTestError('Could not contact Astra Flow server proxy.');
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="liquid-glass liquid-rim-gold p-5 sm:p-6 space-y-2">
        <div className="flex items-center gap-2">
          <span className="badge-live">LIVE · WEBHOOK PROXY</span>
          <span className="font-mono text-[10px] astra-text-muted">N8N · MAKE · ZAPIER · CUSTOM</span>
        </div>
        <h2 className="font-display text-xl sm:text-2xl font-semibold astra-text-primary flex items-center gap-2">
          <GitMerge className="h-5 w-5 astra-text-gold" />
          <span>Astra Flow · Automation &amp; Webhook Studio</span>
        </h2>
        <p className="text-xs sm:text-sm astra-text-secondary">
          Design visual Trigger → Action automation recipes and verify live public n8n or custom webhooks through Astra’s secured server proxy with real latency metrics.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Visual Trigger -> Action Recipe Builder */}
        <section className="lg:col-span-6 liquid-glass-subtle p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 astra-text-gold" />
              <h3 className="font-display text-sm font-semibold astra-text-primary">
                Visual Trigger → Action Builder
              </h3>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  'astra-flow-recipes.json',
                  JSON.stringify({ version: '3.0', recipes }, null, 2),
                  'application/json;charset=utf-8',
                )
              }
              className="h-8 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-[11px] astra-text-gold flex items-center gap-1 cursor-pointer"
            >
              <Download className="h-3 w-3" /> Export JSON
            </button>
          </div>

          <form onSubmit={handleAddRecipe} className="space-y-2.5 p-3.5 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-black/10 dark:border-white/10">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Recipe name (e.g., Daily Report → Slack Webhook)"
              className="w-full h-9 rounded-xl astra-input px-3 text-xs"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={newTrigger}
                onChange={(e) => setNewTrigger(e.target.value)}
                className="h-9 rounded-xl astra-input px-2 text-[11px]"
              >
                <option value="New NI Chat Output">Trigger: NI Chat Output</option>
                <option value="Astra Lens OCR Scan">Trigger: Astra Lens OCR</option>
                <option value="PDF / Excel Parsed">Trigger: Document Parsed</option>
                <option value="Manual 1-Tap Fire">Trigger: Manual Dispatch</option>
              </select>
              <select
                value={newTransform}
                onChange={(e) => setNewTransform(e.target.value)}
                className="h-9 rounded-xl astra-input px-2 text-[11px]"
              >
                <option value="Extract Structured JSON">Step: Format JSON</option>
                <option value="Translate via Polyglot">Step: Polyglot Translate</option>
                <option value="Executive Bullet Summary">Step: Summarize 3 Lines</option>
              </select>
              <select
                value={newAction}
                onChange={(e) => setNewAction(e.target.value)}
                className="h-9 rounded-xl astra-input px-2 text-[11px]"
              >
                <option value="POST Webhook to n8n">Action: n8n Webhook</option>
                <option value="POST Custom REST API">Action: Custom Webhook</option>
                <option value="Save Snapshot to Vault">Action: Vault Snapshot</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={!newName.trim()}
              className="btn-metallic-gold w-full h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Automation Recipe
            </button>
          </form>

          <div className="space-y-3">
            {recipes.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-[#D4AF7A]/25 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-semibold astra-text-primary">{r.name}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setWebhookUrl(r.targetUrl)}
                      className="text-[10px] font-mono astra-text-gold hover:underline cursor-pointer"
                    >
                      Load in Tester
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecipes((prev) => prev.filter((item) => item.id !== r.id))}
                      aria-label={`Delete recipe ${r.name}`}
                      className="astra-text-muted hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="px-2.5 py-1 rounded-lg bg-[#D4AF7A]/14 border border-[#D4AF7A]/35 astra-text-gold">
                    {r.trigger}
                  </span>
                  <ArrowRight className="h-3 w-3 astra-text-muted shrink-0" />
                  <span className="px-2.5 py-1 rounded-lg bg-black/[0.05] dark:bg-white/[0.06] astra-text-secondary">
                    {r.transform}
                  </span>
                  <ArrowRight className="h-3 w-3 astra-text-muted shrink-0" />
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/12 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300">
                    {r.action}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Working Server-Proxied n8n / Custom Webhook Tester */}
        <section className="lg:col-span-6 liquid-glass-subtle p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Webhook className="h-4 w-4 astra-text-gold" />
            <h3 className="font-display text-sm font-semibold astra-text-primary">
              Live n8n / Custom Webhook Tester
            </h3>
          </div>

          <form onSubmit={handleTestWebhook} className="space-y-3">
            <div className="flex gap-2">
              <select
                value={httpMethod}
                onChange={(e) => setHttpMethod(e.target.value === 'GET' ? 'GET' : 'POST')}
                className="w-24 h-10 rounded-xl astra-input px-2.5 font-mono text-xs font-semibold"
              >
                <option value="POST">POST</option>
                <option value="GET">GET</option>
              </select>
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://your-n8n-instance.com/webhook/astra"
                className="flex-1 h-10 rounded-xl astra-input px-3 font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={customHeaderName}
                onChange={(e) => setCustomHeaderName(e.target.value)}
                placeholder="Optional Header Name"
                className="h-9 rounded-xl astra-input px-3 font-mono text-xs"
              />
              <input
                type="text"
                value={customHeaderValue}
                onChange={(e) => setCustomHeaderValue(e.target.value)}
                placeholder="Header Value"
                className="h-9 rounded-xl astra-input px-3 font-mono text-xs"
              />
            </div>

            {httpMethod === 'POST' && (
              <div>
                <label className="block font-mono text-[10px] astra-text-muted mb-1">
                  JSON Test Payload
                </label>
                <textarea
                  rows={5}
                  value={payloadText}
                  onChange={(e) => setPayloadText(e.target.value)}
                  className="w-full rounded-xl astra-input p-3 font-mono text-xs"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={testing || !webhookUrl.trim()}
              className="btn-metallic-gold w-full h-10 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{testing ? 'Sending via Server Proxy...' : 'Fire Live Webhook Test'}</span>
            </button>
          </form>

          {testError && (
            <div className="p-3 rounded-xl bg-red-500/12 border border-red-400/35 text-xs text-red-500 dark:text-red-200">
              {testError}
            </div>
          )}

          {testResult && (
            <div className="p-4 rounded-2xl bg-black/[0.04] dark:bg-[#0B0D13] border border-[#D4AF7A]/35 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  {testResult.reachable ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 text-amber-400" />
                  )}
                  <span className="astra-text-primary">
                    HTTP {testResult.status} {testResult.statusText}
                  </span>
                </div>
                <span className="font-mono text-[11px] astra-text-gold tabular-nums">
                  ⚡ {testResult.latencyMs} ms
                </span>
              </div>
              <pre className="p-3 rounded-xl bg-[#07090E] text-[#D7DCE7] font-mono text-[11px] overflow-x-auto max-h-56 whitespace-pre-wrap break-all">
                {testResult.responsePreview}
              </pre>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
