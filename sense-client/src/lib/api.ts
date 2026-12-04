import type {
  DashboardOverviewData,
  Building,
  BuildingDetail,
  AlertEventItem,
  AnalyticsStudioData,
  AlertRuleItem,
  OrganizationHierarchy,
  ReportItem,
  ExecutiveReportData,
  OrgSettingsData,
  AuthSessionResponse,
  AuthUser,
  Department,
  Floor,
  Meter,
  MeterType,
  Organization,
  Reading,
  Role,
  TeamUser,
} from '@/types';
import {
  ACCESS_TOKEN_KEY,
  clearClientAuthSession,
  getClientAccessToken,
  saveClientAuthSession,
} from './auth';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

async function resolveAccessToken(): Promise<string | null> {
  if (typeof window !== 'undefined') {
    return getClientAccessToken();
  }

  try {
    const { cookies } = await import('next/headers');
    const cookieStore = await cookies();
    return (
      cookieStore.get(ACCESS_TOKEN_KEY)?.value ||
      cookieStore.get('access_token')?.value ||
      null
    );
  } catch {
    return null;
  }
}

async function tryRefreshSession(): Promise<string | null> {
  if (typeof window === 'undefined') return null;

  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    if (!res.ok) {
      clearClientAuthSession();
      return null;
    }

    const session = (await res.json()) as AuthSessionResponse;
    if (session?.accessToken && session?.user) {
      saveClientAuthSession(session.accessToken, session.user);
      return session.accessToken;
    }
    return null;
  } catch {
    return null;
  }
}

async function extractErrorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string | string[] };
    if (Array.isArray(body?.message)) {
      return body.message.join(', ');
    }
    if (typeof body?.message === 'string') {
      return body.message;
    }
  } catch {
    // Fallback to HTTP status text
  }
  return `Server responded with status ${res.status}: ${res.statusText}`;
}

/**
 * Server & Client safe fetcher for GridSense NestJS Backend
 */
export async function fetchFromApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ data: T | null; error: string | null }> {
  try {
    const token = await resolveAccessToken();
    const buildHeaders = (authToken: string | null): HeadersInit => ({
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...options.headers,
    });

    let res = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: buildHeaders(token),
      credentials: 'include',
      cache: options.cache || 'no-store',
    });

    if (
      res.status === 401 &&
      typeof window !== 'undefined' &&
      !endpoint.startsWith('/auth/')
    ) {
      const refreshedToken = await tryRefreshSession();
      if (refreshedToken) {
        res = await fetch(`${API_BASE_URL}${endpoint}`, {
          ...options,
          headers: buildHeaders(refreshedToken),
          credentials: 'include',
          cache: options.cache || 'no-store',
        });
      }
    }

    if (!res.ok) {
      return {
        data: null,
        error: await extractErrorMessage(res),
      };
    }

    const data = (await res.json()) as T;
    return { data, error: null };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to connect to GridSense API';
    return { data: null, error: message };
  }
}

/**
 * Authentication API
 */
export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<{ data: AuthSessionResponse | null; error: string | null }> {
  const res = await fetchFromApi<AuthSessionResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.data) {
    saveClientAuthSession(res.data.accessToken, res.data.user);
  }
  return res;
}

export async function registerUser(payload: {
  name: string;
  email: string;
  password: string;
  organizationName?: string;
  orgSlug?: string;
}): Promise<{ data: AuthSessionResponse | null; error: string | null }> {
  const res = await fetchFromApi<AuthSessionResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.data) {
    saveClientAuthSession(res.data.accessToken, res.data.user);
  }
  return res;
}

export async function logoutUser(): Promise<void> {
  await fetchFromApi('/auth/logout', { method: 'POST' });
  clearClientAuthSession();
}

export async function getCurrentUser(): Promise<{
  data: { user: AuthUser; organization: Organization } | null;
  error: string | null;
}> {
  return fetchFromApi<{ user: AuthUser; organization: Organization }>('/auth/me');
}

/**
 * Team & RBAC User Management API
 */
export async function inviteTeamUser(payload: {
  name: string;
  email: string;
  role: Role;
  password?: string;
}): Promise<{ data: TeamUser | null; error: string | null }> {
  return fetchFromApi<TeamUser>('/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateTeamUserRole(
  id: string,
  role: Role
): Promise<{ data: TeamUser | null; error: string | null }> {
  return fetchFromApi<TeamUser>(`/users/${encodeURIComponent(id)}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });
}

export async function updateTeamUserStatus(
  id: string,
  isActive: boolean
): Promise<{ data: TeamUser | null; error: string | null }> {
  return fetchFromApi<TeamUser>(`/users/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  });
}

/**
 * Fetch overview dashboard telemetry data
 */
export async function getDashboardOverview(
  timeframe: string = '24h'
): Promise<{ data: DashboardOverviewData | null; error: string | null }> {
  return fetchFromApi<DashboardOverviewData>(
    `/analytics/overview?timeframe=${encodeURIComponent(timeframe)}`
  );
}

/**
 * Fetch buildings list
 */
export async function getBuildings(): Promise<{
  data: Building[] | null;
  error: string | null;
}> {
  return fetchFromApi<Building[]>('/buildings');
}

/**
 * Fetch active alerts
 */
export async function getRecentAlerts(): Promise<{
  data: AlertEventItem[] | null;
  error: string | null;
}> {
  return fetchFromApi<AlertEventItem[]>('/alerts/events?limit=10');
}

/**
 * Fetch building detail with full hierarchy (floors, departments, meters)
 */
export async function getBuildingById(
  id: string
): Promise<{ data: BuildingDetail | null; error: string | null }> {
  return fetchFromApi<BuildingDetail>(`/buildings/${encodeURIComponent(id)}`);
}

/**
 * Fetch Analytics Studio multi-facility comparison, heatmap, and cost projection
 */
export async function getAnalyticsStudio(
  timeframe: string = '7d',
  metric: string = 'kwh'
): Promise<{ data: AnalyticsStudioData | null; error: string | null }> {
  return fetchFromApi<AnalyticsStudioData>(
    `/analytics/studio?timeframe=${encodeURIComponent(timeframe)}&metric=${encodeURIComponent(metric)}`
  );
}

/**
 * Fetch all configured alert rules
 */
export async function getAlertRules(): Promise<{
  data: AlertRuleItem[] | null;
  error: string | null;
}> {
  return fetchFromApi<AlertRuleItem[]>('/alerts/rules');
}

/**
 * Fetch historical and active alert events
 */
export async function getAllAlertEvents(
  status?: string,
  severity?: string
): Promise<{ data: AlertEventItem[] | null; error: string | null }> {
  const query = new URLSearchParams();
  if (status && status !== 'ALL') query.set('status', status);
  if (severity && severity !== 'ALL') query.set('severity', severity);
  return fetchFromApi<AlertEventItem[]>(`/alerts/events?${query.toString()}`);
}

/**
 * Fetch complete campus organization hierarchy (Org -> Buildings -> Floors -> Depts -> Meters)
 */
export async function getOrganizationHierarchy(): Promise<{
  data: OrganizationHierarchy | null;
  error: string | null;
}> {
  return fetchFromApi<OrganizationHierarchy>('/hierarchy');
}

/**
 * Fetch historical generated report files list
 */
export async function getReportsArchive(): Promise<{
  data: ReportItem[] | null;
  error: string | null;
}> {
  return fetchFromApi<ReportItem[]>('/reports/archive');
}

/**
 * Fetch compiled executive audit report preview data
 */
export async function getExecutiveReportPreview(
  type: string = 'MONTHLY_AUDIT',
  period?: string
): Promise<{
  data: ExecutiveReportData | null;
  error: string | null;
}> {
  const query = new URLSearchParams({ type });
  if (period) query.set('period', period);
  return fetchFromApi<ExecutiveReportData>(`/reports/preview?${query.toString()}`);
}

/**
 * Download server-compiled report file (CSV or JSON)
 */
export async function downloadReportExport(
  endpointOrParams:
    | string
    | { type: string; period: string; format: 'csv' | 'json' }
): Promise<{ blob: Blob | null; filename: string; error: string | null }> {
  const endpoint =
    typeof endpointOrParams === 'string'
      ? endpointOrParams
      : `/reports/export?type=${encodeURIComponent(endpointOrParams.type)}&period=${encodeURIComponent(endpointOrParams.period)}&format=${endpointOrParams.format}`;

  try {
    const token = await resolveAccessToken();
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: 'no-store',
    });

    if (!res.ok) {
      return {
        blob: null,
        filename: 'GridSense-Report.csv',
        error: await extractErrorMessage(res),
      };
    }

    const disposition = res.headers.get('Content-Disposition') || '';
    const match = /filename="([^"]+)"/.exec(disposition);
    const filename = match?.[1] || 'GridSense-Report.csv';
    const blob = await res.blob();
    return { blob, filename, error: null };
  } catch (err: unknown) {
    return {
      blob: null,
      filename: 'GridSense-Report.csv',
      error: err instanceof Error ? err.message : 'Export failed',
    };
  }
}

/**
 * Fetch organization profile, tariff, telemetry configuration, and RBAC team
 */
export async function getOrgSettings(): Promise<{
  data: OrgSettingsData | null;
  error: string | null;
}> {
  return fetchFromApi<OrgSettingsData>('/settings');
}

/**
 * Update organization profile
 */
export async function updateOrgProfile(payload: {
  name?: string;
  industry?: string;
  slug?: string;
}): Promise<{ data: unknown; error: string | null }> {
  return fetchFromApi('/settings/org', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/**
 * Update tariff configuration
 */
export async function updateTariffSettings(payload: {
  peakRatePerKwh?: number;
  offPeakRatePerKwh?: number;
  peakHoursStart?: string;
  peakHoursEnd?: string;
  currency?: string;
  carbonFactorKgPerKwh?: number;
}): Promise<{ data: unknown; error: string | null }> {
  return fetchFromApi('/settings/tariff', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/**
 * Update telemetry configuration (Z-score, rollup cadence, webhook URL)
 */
export async function updateTelemetrySettings(payload: {
  zScoreThreshold?: number;
  rollupCadenceMinutes?: number;
  webhookUrl?: string;
}): Promise<{ data: unknown; error: string | null }> {
  return fetchFromApi('/settings/telemetry', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/**
 * Dispatch a test webhook event to the configured alert URL
 */
export async function testTelemetryWebhook(): Promise<{
  data: {
    delivered: boolean;
    statusCode: number;
    targetUrl: string;
    error?: string;
  } | null;
  error: string | null;
}> {
  return fetchFromApi('/settings/telemetry/test-webhook', {
    method: 'POST',
  });
}

/**
 * Update alert status (ACKNOWLEDGED or RESOLVED)
 */
export async function updateAlertStatus(
  id: string,
  status: 'ACKNOWLEDGED' | 'RESOLVED'
): Promise<{ data: unknown; error: string | null }> {
  return fetchFromApi(`/alerts/events/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

/**
 * Create new alert rule
 */
export async function createAlertRule(
  rule: Record<string, unknown>
): Promise<{ data: AlertRuleItem | null; error: string | null }> {
  return fetchFromApi<AlertRuleItem>('/alerts/rules', {
    method: 'POST',
    body: JSON.stringify(rule),
  });
}

/**
 * Query meter time-series readings
 */
export async function getMeterReadings(params?: {
  meterId?: string;
  serialNumber?: string;
  from?: string;
  to?: string;
  limit?: number;
}): Promise<{ data: Reading[] | null; error: string | null }> {
  const query = new URLSearchParams();
  if (params?.meterId) query.set('meterId', params.meterId);
  if (params?.serialNumber) query.set('serialNumber', params.serialNumber);
  if (params?.from) query.set('from', params.from);
  if (params?.to) query.set('to', params.to);
  if (params?.limit) query.set('limit', String(params.limit));
  const qs = query.toString();
  return fetchFromApi<Reading[]>(`/readings${qs ? `?${qs}` : ''}`);
}

/**
 * Ingest a single meter reading (authenticated operator or IoT feed)
 */
export async function ingestMeterReading(payload: {
  meterId?: string;
  serialNumber?: string;
  value: number;
  timestamp?: string;
}): Promise<{
  data: {
    reading: Reading;
    alertsTriggered: number;
    alerts: AlertEventItem[];
  } | null;
  error: string | null;
}> {
  return fetchFromApi('/readings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Building, Floor, Department & Meter CRUD helpers
 */
export async function createBuilding(payload: {
  name: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  totalArea?: number;
}): Promise<{ data: Building | null; error: string | null }> {
  return fetchFromApi<Building>('/buildings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateBuilding(
  id: string,
  payload: Partial<{
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    totalArea: number;
  }>
): Promise<{ data: Building | null; error: string | null }> {
  return fetchFromApi<Building>(`/buildings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteBuilding(
  id: string
): Promise<{ data: { deleted: boolean; id: string } | null; error: string | null }> {
  return fetchFromApi(`/buildings/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function createFloor(payload: {
  buildingId: string;
  name: string;
  level: number;
}): Promise<{ data: Floor | null; error: string | null }> {
  return fetchFromApi<Floor>('/floors', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createDepartment(payload: {
  floorId: string;
  name: string;
  type?: string;
}): Promise<{ data: Department | null; error: string | null }> {
  return fetchFromApi<Department>('/departments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createMeter(payload: {
  departmentId: string;
  serialNumber: string;
  name: string;
  meterType?: MeterType;
  unit?: string;
  isActive?: boolean;
}): Promise<{ data: Meter | null; error: string | null }> {
  return fetchFromApi<Meter>('/meters', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateMeter(
  id: string,
  payload: Partial<{
    departmentId: string;
    name: string;
    meterType: MeterType;
    unit: string;
    isActive: boolean;
  }>
): Promise<{ data: Meter | null; error: string | null }> {
  return fetchFromApi<Meter>(`/meters/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteMeter(
  id: string
): Promise<{ data: { deleted: boolean; id: string } | null; error: string | null }> {
  return fetchFromApi(`/meters/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

/**
 * Update or delete an alert rule
 */
export async function updateAlertRule(
  id: string,
  payload: Partial<{
    name: string;
    metric: string;
    condition: string;
    threshold: number;
    isActive: boolean;
  }>
): Promise<{ data: AlertRuleItem | null; error: string | null }> {
  return fetchFromApi<AlertRuleItem>(`/alerts/rules/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteAlertRule(
  id: string
): Promise<{ data: { deleted: boolean; id: string } | null; error: string | null }> {
  return fetchFromApi(`/alerts/rules/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
