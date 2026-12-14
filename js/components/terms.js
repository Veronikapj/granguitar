/* ==========================================================================
   GRAN GUITAR - 이용약관 / 개인정보 처리방침
   본문은 원본 사이트(content.php?co_id=...)에서 옮긴 data/terms.json
   ========================================================================== */

import { escapeHtml } from '../utils.js?v=71';

let termsPromise = null;

export function loadTerms() {
    if (!termsPromise) {
        termsPromise = fetch('data/terms.json')
            .then(r => (r.ok ? r.json() : {}))
            .catch(() => {
                termsPromise = null;
                return {};
            });
    }
    return termsPromise;
}

/** 약관 본문만 (회원가입 동의 단계에서도 쓴다) */
export function renderTermsBody(doc) {
    if (!doc) return '<p class="bd-empty">내용을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>';
    return doc.paragraphs.map(p => {
        // "[제 1장 총칙]", "제 1조" 같은 줄은 소제목으로
        if (/^\[.+\]$/.test(p)) return `<h3 class="terms-chapter">${escapeHtml(p)}</h3>`;
        if (/^제\s*\d+\s*조$/.test(p)) return `<h4 class="terms-article">${escapeHtml(p)}</h4>`;
        return `<p>${escapeHtml(p)}</p>`;
    }).join('');
}

export async function renderTermsPage(key) {
    const terms = await loadTerms();
    const doc = terms[key];
    const other = key === 'privacy'
        ? { route: 'provision', label: '서비스 이용약관' }
        : { route: 'privacy', label: '개인정보 처리방침' };
    return `
        <div class="board-container terms-page">
            <div class="board-breadcrumb">
                <a href="#home" data-route="home">홈</a> &gt; <strong>${escapeHtml(doc?.title || '')}</strong>
            </div>
            <h2 class="bd-title">${escapeHtml(doc?.title || '')}</h2>
            <div class="terms-body">${renderTermsBody(doc)}</div>
            <p class="bd-center"><a href="#${other.route}" data-route="${other.route}" class="bd-btn">${other.label} 보기</a></p>
        </div>`;
}
