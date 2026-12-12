export class ApiError extends Error {
  constructor(message, { status = 500, code = 'REQUEST_ERROR' } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const USE_DEV_FIXTURES =
  import.meta.env.DEV && import.meta.env.VITE_USE_FIXTURES === 'true';

async function loadDevFixtures() {
  if (!import.meta.env.DEV) {
    throw new ApiError('Fixture mode is unavailable in production builds.', {
      status: 500,
      code: 'FIXTURES_DISABLED',
    });
  }
  const [stateMod, alertMod, scenariosMod] = await Promise.all([
    import('../../../docs/fixtures/state.combined_zone.json'),
    import('../../../docs/fixtures/alert.combined_zone.json'),
    import('../../../shared/scenarios.json'),
  ]);
  return {
    state: stateMod.default,
    alert: alertMod.default,
    scenarios: scenariosMod.default,
  };
}

async function parseErrorBody(res) {
  try {
    const data = await res.json();
    if (data?.error && typeof data.error === 'object') {
      return {
        code: data.error.code || 'REQUEST_ERROR',
        message: data.error.message || `Request failed (${res.status})`,
        raw: data,
      };
    }
    return {
      code: 'REQUEST_ERROR',
      message: `Request failed with status ${res.status}`,
      raw: data,
    };
  } catch {
    return {
      code: 'REQUEST_ERROR',
      message: `Unable to reach server (HTTP ${res.status})`,
      raw: null,
    };
  }
}

async function requestJson(url, options = {}) {
  let res;
  try {
    res = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch {
    throw new ApiError('Network error: unable to reach the monitoring API.', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  if (!res.ok) {
    const err = await parseErrorBody(res);
    throw new ApiError(err.message, { status: res.status, code: err.code });
  }

  return res.json();
}

export async function fetchState() {
  if (USE_DEV_FIXTURES) {
    const fixtures = await loadDevFixtures();
    return fixtures.state;
  }
  return requestJson('/api/state');
}

export async function fetchAlertDetail(alertId) {
  if (USE_DEV_FIXTURES) {
    const fixtures = await loadDevFixtures();
    if (fixtures.alert.alert_id === alertId) {
      return fixtures.alert;
    }
    throw new ApiError(`Alert not found: ${alertId}`, {
      status: 404,
      code: 'NOT_FOUND',
    });
  }
  return requestJson(`/api/alerts/${encodeURIComponent(alertId)}`);
}

export async function updateAlertStatus(alertId, { status, note }) {
  if (USE_DEV_FIXTURES) {
    throw new ApiError('Lifecycle updates require the live API server.', {
      status: 409,
      code: 'VALIDATION_ERROR',
    });
  }
  const payload = { status };
  if (note && note.trim()) {
    payload.note = note.trim();
  }
  return requestJson(`/api/alerts/${encodeURIComponent(alertId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function updateConfig(windowMinutes) {
  if (USE_DEV_FIXTURES) {
    return { window_minutes: windowMinutes };
  }
  return requestJson('/api/config', {
    method: 'PUT',
    body: JSON.stringify({ window_minutes: Number(windowMinutes) }),
  });
}

export async function ingestManualEvent(payload) {
  if (USE_DEV_FIXTURES) {
    throw new ApiError('Manual event ingestion requires the live API server.', {
      status: 422,
      code: 'VALIDATION_ERROR',
    });
  }
  return requestJson('/api/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchScenarios() {
  if (USE_DEV_FIXTURES) {
    const fixtures = await loadDevFixtures();
    return fixtures.scenarios;
  }
  return requestJson('/api/simulator/scenarios');
}

export async function startSimulator(scenario) {
  if (USE_DEV_FIXTURES) {
    throw new ApiError('Simulator playback requires the live API server.', {
      status: 422,
      code: 'VALIDATION_ERROR',
    });
  }
  return requestJson('/api/simulator/start', {
    method: 'POST',
    body: JSON.stringify({ scenario }),
  });
}

export async function stepSimulator(scenario, index) {
  if (USE_DEV_FIXTURES) {
    throw new ApiError('Simulator stepping requires the live API server.', {
      status: 422,
      code: 'VALIDATION_ERROR',
    });
  }

  let res;
  try {
    res = await fetch('/api/simulator/step', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenario, index }),
    });
  } catch {
    throw new ApiError('Network error: unable to step simulator.', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  // Duplicate event steps return HTTP 409 with the full step outcome payload.
  if (res.status === 409) {
    const body = await res.json().catch(() => null);
    if (body && body.outcome === 'duplicate') {
      return { ...body, httpStatus: 409 };
    }
    const message = body?.error?.message || 'Simulator conflict (HTTP 409).';
    const code = body?.error?.code || 'CONFLICT';
    throw new ApiError(message, { status: 409, code });
  }

  if (!res.ok) {
    const err = await parseErrorBody(res);
    throw new ApiError(err.message, { status: res.status, code: err.code });
  }

  return res.json();
}
