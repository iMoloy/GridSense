'use client';

import { useState } from 'react';
import { Database, Copy, Check, Save, Loader2 } from 'lucide-react';
import type { TelemetryConfig } from '@/types';
import { testTelemetryWebhook, updateTelemetrySettings } from '@/lib/api';

interface TelemetryApiCardProps {
  initialConfig: TelemetryConfig;
}

export function TelemetryApiCard({ initialConfig }: TelemetryApiCardProps) {
  const [tokenCopied, setTokenCopied] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState(initialConfig.webhookUrl || '');
  const [zScore, setZScore] = useState(initialConfig.zScoreThreshold.toString());
  const [rollupCadence, setRollupCadence] = useState(
    initialConfig.rollupCadenceMinutes.toString(),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(initialConfig.iotIngestionToken);
    setTokenCopied(true);
    setTimeout(() => setTokenCopied(false), 2000);
  };

  const handleSaveTelemetry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setIsSaved(false);
    setIsSaving(true);

    const res = await updateTelemetrySettings({
      zScoreThreshold: parseFloat(zScore) || 2.5,
      rollupCadenceMinutes: parseInt(rollupCadence, 10) || 60,
      ...(webhookUrl.trim() ? { webhookUrl: webhookUrl.trim() } : {}),
    });

    setIsSaving(false);

    if (res.error) {
      setSaveError(res.error);
      return;
    }

    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  const handleTestWebhook = async () => {
    setWebhookStatus(null);
    setIsTestingWebhook(true);
    const res = await testTelemetryWebhook();
    setIsTestingWebhook(false);

    if (res.error || !res.data) {
      setWebhookStatus(res.error || 'Webhook test failed');
      return;
    }

    setWebhookStatus(
      res.data.delivered
        ? `Delivered (HTTP ${res.data.statusCode})`
        : res.data.error || `Endpoint returned HTTP ${res.data.statusCode}`,
    );
  };

  const readingsLabel =
    initialConfig.readingsCount !== undefined
      ? `${initialConfig.readingsCount.toLocaleString()} Readings`
      : '50,000+ Readings';

  return (
    <article className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 shadow-lg backdrop-blur-sm sm:p-6">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/30">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-100">
              Database Health, IoT Gateway &amp; Telemetry Pipelines
            </h3>
            <p className="text-xs text-slate-400">
              PostgreSQL compound time-series store and automated background rollups
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span className="font-mono text-xs font-semibold text-emerald-400">
            {initialConfig.dbLatencyMs}ms Latency
          </span>
        </div>
      </div>

      <form onSubmit={handleSaveTelemetry} className="mt-5 space-y-4">
        {/* 1. Database Connection Status */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Connection Pool
            </span>
            <p className="mt-1 font-mono text-sm font-bold text-emerald-400">
              {initialConfig.dbStatus === 'CONNECTED'
                ? 'Healthy • Neon Cloud'
                : 'Disconnected'}
            </p>
            <p className="text-[10px] text-slate-400">Serverless PostgreSQL 16</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Time-Series Records
            </span>
            <p className="mt-1 font-mono text-sm font-bold text-slate-100">
              {readingsLabel}
            </p>
            <p className="text-[10px] text-slate-400">Compound (meterId, timestamp)</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Rollup Engine
            </span>
            <p className="mt-1 font-mono text-sm font-bold text-slate-100">
              Every {rollupCadence} Minutes
            </p>
            <p className="text-[10px] text-slate-400">Hourly → Daily → Monthly</p>
          </div>
        </div>

        {/* 2. Z-Score & Rollup Cadence Config */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="zscore-threshold" className="block text-xs font-semibold text-slate-200">
              Z-Score Anomaly Sensitivity (σ)
            </label>
            <input
              id="zscore-threshold"
              type="number"
              step="0.1"
              min="0.5"
              max="10"
              value={zScore}
              onChange={(e) => setZScore(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="rollup-cadence" className="block text-xs font-semibold text-slate-200">
              Rollup Cadence (Minutes)
            </label>
            <select
              id="rollup-cadence"
              value={rollupCadence}
              onChange={(e) => setRollupCadence(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 text-xs font-semibold text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="15">15 Minutes</option>
              <option value="30">30 Minutes</option>
              <option value="60">60 Minutes (Hourly)</option>
              <option value="120">120 Minutes</option>
              <option value="360">360 Minutes (6 Hours)</option>
            </select>
          </div>
        </div>

        {/* 3. IoT Ingestion API Token */}
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
          <label className="block text-xs font-semibold text-slate-200">
            High-Frequency IoT Gateway Token (Bearer Auth)
          </label>
          <div className="mt-1.5 flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs">
            <span className="font-mono text-slate-400">
              {initialConfig.iotIngestionToken}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-emerald-400"
            >
              {tokenCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Key</span>
                </>
              )}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Use in <code className="text-emerald-400">POST /api/readings/bulk</code> headers for authenticated sensor feeds.
          </p>
        </div>

        {/* 4. Anomaly Webhook Endpoint */}
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
          <label htmlFor="webhook-url" className="block text-xs font-semibold text-slate-200">
            Automated Alert Dispatch Webhook URL (Slack / Telegram / EMS)
          </label>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              id="webhook-url"
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://hooks.example.com/gridsense"
              className="h-11 flex-1 rounded-xl border border-slate-800 bg-slate-900 px-3 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleTestWebhook}
              disabled={isTestingWebhook}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-60"
            >
              {isTestingWebhook && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Test Webhook</span>
            </button>
          </div>
          {webhookStatus && (
            <p className="mt-2 text-[11px] font-medium text-cyan-300">{webhookStatus}</p>
          )}
        </div>

        {/* Save Telemetry Bar */}
        <div className="flex items-center justify-between border-t border-slate-800/80 pt-4">
          {saveError ? (
            <span className="text-xs font-medium text-rose-400">{saveError}</span>
          ) : isSaved ? (
            <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <Check className="h-4 w-4" />
              <span>Telemetry configuration saved</span>
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">
              Changes persist per organization in PostgreSQL.
            </span>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="flex min-h-11 items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{isSaving ? 'Saving...' : 'Save Telemetry'}</span>
          </button>
        </div>
      </form>
    </article>
  );
}
