/* ==========================================================================
   GRAN GUITAR - 공통 도우미
   ========================================================================== */

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** 사용자 입력을 HTML에 넣기 전에 반드시 거친다. */
export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ESCAPES[ch]);
}

/** 여러 줄 텍스트 → 이스케이프된 HTML(줄바꿈 유지) */
export function textToHtml(value) {
    return escapeHtml(value).replace(/\r?\n/g, '<br>');
}

/** "route?a=1&b=2" → { name: 'route', params: URLSearchParams } */
export function parseRoute(route) {
    const [name, qs = ''] = String(route || '').split('?');
    return { name, params: new URLSearchParams(qs) };
}

/** 라우트 이름 + 파라미터 객체 → "name?a=1" (빈 값은 뺀다) */
export function buildRoute(name, params = {}) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    }
    const s = qs.toString();
    return s ? `${name}?${s}` : name;
}

/** Date / Firestore Timestamp / 문자열 → 'YYYY-MM-DD' */
export function formatDate(value) {
    if (!value) return '';
    if (typeof value === 'string') return value.slice(0, 10);
    const d = typeof value.toDate === 'function' ? value.toDate() : new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 비밀번호 등 문자열의 SHA-256 16진수 (평문 저장 방지) */
export async function sha256Hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
