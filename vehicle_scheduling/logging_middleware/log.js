const LOG_API = process.env.LOG_API_URL || 'http://20.207.122.201/evaluation-service/logs';
const accessToken = process.env.ACCESS_TOKEN;

const STACKS = new Set(['backend','frontend']);
const LEVELS = new Set(['debug','info','warn','error','fatal']);
const PACKAGES = new Set([
  'cache','controller','cron_job','dh','domain',
  'handler','repository','route','service',
  'api','component','hook','page','state','style',
  'auth','config','middleware','utils'
]);


const sendLog = async (stack, level, pkg, message, meta = {}) => {
  try {
    if (!stack || !level || !pkg || !message) throw new Error('Invalid log parameters');
    stack = String(stack).toLowerCase();
    level = String(level).toLowerCase();
    pkg = String(pkg).toLowerCase();
    if (!STACKS.has(stack) || !LEVELS.has(level) || !PACKAGES.has(pkg)) throw new Error('Invalid stack/level/package value');

    const payload = { stack, level, package: pkg, message: String(message), meta };
    const headers = { 'Content-Type': 'application/json' };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    const resp = await fetch(LOG_API, { method: 'POST', headers, body: JSON.stringify(payload) });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      return { error: true, message: `Log API responded with status ${resp.status} ${text}` };
    }
    const data = await resp.json().catch(() => ({}));
    return data;
  } catch (err) {
    return { error: true, message: err.message };
  }
};

module.exports = { Log: sendLog };