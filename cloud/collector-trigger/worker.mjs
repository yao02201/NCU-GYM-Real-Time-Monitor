// Only a clock: collection, CSV persistence and Pages deployment stay in GitHub.
const API = 'https://api.github.com';
const DEFAULT_REPOSITORY = 'yao02201/NCU-GYM-Real-Time-Monitor';

export function isOpenTime(timestamp) {
  const taipei = new Date(timestamp + 8 * 3600000);
  const minute = taipei.getUTCHours() * 60 + taipei.getUTCMinutes();
  return minute >= 9 * 60 && minute < 20 * 60 + 50;
}

export async function dispatchCollection(env, options = {}) {
  const now = options.now ?? Date.now();
  if (!isOpenTime(now)) return {status: 'outside_hours'};
  const token = env.GYM_GITHUB_TOKEN;
  if (!token) throw new Error('Missing GYM_GITHUB_TOKEN secret');
  const repository = env.GITHUB_REPOSITORY ?? DEFAULT_REPOSITORY;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error('Invalid GITHUB_REPOSITORY');
  const request = options.fetch ?? fetch;
  const sleep = options.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const url = `${API}/repos/${repository}/actions/workflows/gym-pages.yml/dispatches`;
  for (let attempt = 0; attempt < 3; attempt++) {
    let response;
    try {
      response = await request(url, {
        method: 'POST', redirect: 'error',
        headers: {
          Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'i-GYM-collector-clock',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ref: 'main'}), signal: AbortSignal.timeout(15000),
      });
    } catch {
      // Delivery can happen twice; the collector deduplicates each half-hour.
      if (attempt === 2) throw new Error('GitHub dispatch network request failed after 3 attempts');
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if (response.status === 204) return {status: 'dispatched'};
    if (response.body) await response.body.cancel();
    if ((response.status === 429 || response.status >= 500) && attempt < 2) {
      const retry = Number(response.headers.get('retry-after'));
      await sleep(Number.isFinite(retry) && retry > 0 ? Math.min(retry, 5) * 1000 : 1000 * 2 ** attempt);
      continue;
    }
    // Never include headers, secrets, or API response bodies in logs.
    throw new Error(`GitHub dispatch HTTP ${response.status}; check repository access and Actions write permission`);
  }
}

export default {
  async scheduled(controller, env) {
    const result = await dispatchCollection(env);
    console.log(JSON.stringify({scheduled_at: new Date(controller.scheduledTime).toISOString(), ...result}));
  },
  fetch() {
    return new Response('Not found', {status: 404});
  },
};
