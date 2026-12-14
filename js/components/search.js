/* ==========================================================================
   GRAN GUITAR - 사이트 검색 (원본 bbs/search.php + 상품)
   ========================================================================== */

import { BOARDS, searchBoards } from '../boards.js?v=71';
import { loadCatalog } from '../shop.js?v=71';
import { productCard } from './shop.js?v=71';
import { escapeHtml, buildRoute } from '../utils.js?v=71';

const FIELDS = [
    ['subject_content', '제목+내용'],
    ['subject', '제목'],
    ['content', '내용'],
    ['author', '글쓴이'],
];
const PER_BOARD = 5;   // 전체 보기에서 게시판마다 보이는 글 수
const PAGE_SIZE = 15;  // 한 게시판만 볼 때 쪽당 글 수

function highlight(text, words) {
    let html = escapeHtml(text);
    for (const w of words) {
        const e = escapeHtml(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (e) html = html.replace(new RegExp(e, 'gi'), m => `<mark>${m}</mark>`);
    }
    return html;
}

function snippetAround(text, words, len = 120) {
    const lower = text.toLowerCase();
    const at = Math.min(...words.map(w => lower.indexOf(w)).filter(i => i >= 0), Infinity);
    const start = at === Infinity ? 0 : Math.max(0, at - 30);
    return (start > 0 ? '…' : '') + text.slice(start, start + len) + (text.length > start + len ? '…' : '');
}

async function searchProducts(words) {
    const catalog = await loadCatalog();
    const text = html => String(html || '').replace(/<[^>]*>/g, ' ');
    return Object.values(catalog.items).filter(it => {
        const hay = `${it.name} ${it.subtitle || ''} ${text(it.description)}`.toLowerCase();
        return words.every(w => hay.includes(w));
    });
}

export async function renderSearchPage(params) {
    const q = (params.get('q') || '').trim();
    const field = FIELDS.some(([k]) => k === params.get('sfl')) ? params.get('sfl') : 'subject_content';
    const only = BOARDS[params.get('b')] ? params.get('b') : (params.get('b') === 'shop' ? 'shop' : '');
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const route = (extra = {}) => buildRoute('search', { q, sfl: field !== 'subject_content' ? field : '', ...extra });

    let groups = [];
    let products = [];
    if (words.length) {
        try {
            [groups, products] = await Promise.all([
                searchBoards(q, { field }),
                field === 'author' ? [] : searchProducts(words).catch(() => []),
            ]);
        } catch {
            groups = [];
        }
    }
    const postTotal = groups.reduce((s, g) => s + g.posts.length, 0);

    const form = `
        <form class="sr-form" data-site-search role="search">
            <select name="sfl" aria-label="검색 대상">
                ${FIELDS.map(([k, l]) => `<option value="${k}"${k === field ? ' selected' : ''}>${l}</option>`).join('')}
            </select>
            <input name="q" value="${escapeHtml(q)}" required maxlength="50" placeholder="검색어" aria-label="검색어">
            <button type="submit" class="btn-board-primary">검색</button>
        </form>`;

    const chip = (key, label, n) => {
        const r = escapeHtml(route({ b: key }));
        return `<a href="#${r}" data-route="${r}" class="sh-chip${only === key ? ' active' : ''}">${escapeHtml(label)} (${n})</a>`;
    };
    const chips = words.length ? `
        <div class="sh-chips">
            ${chip('', '전체', postTotal + products.length)}
            ${products.length ? chip('shop', '상품', products.length) : ''}
            ${groups.map(g => chip(g.board, BOARDS[g.board].title, g.posts.length)).join('')}
        </div>` : '';

    const postItem = (board, p) => {
        const r = escapeHtml(buildRoute('post', { b: board, id: p.id }));
        return `<li>
            <a href="#${r}" data-route="${r}" class="sr-title">${p.secret ? '🔒 ' : ''}${highlight(p.title, words)}</a>
            ${p.snippet ? `<p class="sr-snippet">${highlight(snippetAround(p.snippet, words), words)}</p>` : ''}
            <span class="sr-meta">${escapeHtml(p.author || '')} · ${escapeHtml(p.date || '')}</span>
        </li>`;
    };

    let body = '';
    if (!words.length) {
        body = '<p class="bd-empty">검색어를 입력해 주세요.</p>';
    } else if (!postTotal && !products.length) {
        body = '<p class="bd-empty">검색된 자료가 없습니다.</p>';
    } else if (only === 'shop') {
        body = `<ul class="sh-grid">${products.map(productCard).join('')}</ul>`;
    } else if (only) {
        const g = groups.find(x => x.board === only);
        const list = g ? g.posts : [];
        const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        const page = Math.min(Math.max(1, parseInt(params.get('page') || '1', 10) || 1), totalPages);
        body = `
            <ul class="sr-list">${list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(p => postItem(only, p)).join('')}</ul>
            ${totalPages > 1 ? `<nav class="bd-pagination" aria-label="페이지">${Array.from({ length: totalPages }, (_, i) => i + 1).map(n => {
                const r = escapeHtml(route({ b: only, page: n > 1 ? n : '' }));
                return `<a href="#${r}" data-route="${r}" class="bd-page${n === page ? ' active' : ''}"${n === page ? ' aria-current="page"' : ''}>${n}</a>`;
            }).join('')}</nav>` : ''}`;
    } else {
        const more = key => { const r = escapeHtml(route({ b: key })); return `<a href="#${r}" data-route="${r}" class="sr-more">더보기 ›</a>`; };
        body = `
            ${products.length ? `
                <section class="sr-group">
                    <h3 class="bd-section-title">상품 <span>${products.length}</span> ${products.length > 4 ? more('shop') : ''}</h3>
                    <ul class="sh-grid">${products.slice(0, 4).map(productCard).join('')}</ul>
                </section>` : ''}
            ${groups.map(g => `
                <section class="sr-group">
                    <h3 class="bd-section-title">${escapeHtml(BOARDS[g.board].title)} <span>${g.posts.length}</span> ${g.posts.length > PER_BOARD ? more(g.board) : ''}</h3>
                    <ul class="sr-list">${g.posts.slice(0, PER_BOARD).map(p => postItem(g.board, p)).join('')}</ul>
                </section>`).join('')}`;
    }

    return `
        <div class="board-container sr-page">
            <div class="bd-head">
                <div class="board-breadcrumb"><a href="#home" data-route="home">홈</a> &gt; <strong>전체검색</strong></div>
                <h2 class="bd-title">전체검색</h2>
            </div>
            ${form}
            ${words.length ? `<p class="bd-total">'${escapeHtml(q)}' 검색 결과: 게시판 <strong>${groups.length}</strong>개, 게시물 <strong>${postTotal}</strong>건${products.length ? `, 상품 <strong>${products.length}</strong>개` : ''}</p>` : ''}
            ${chips}
            ${body}
        </div>`;
}

export function attachSearchEvents(root, navigate) {
    const form = root.querySelector('[data-site-search]');
    form?.addEventListener('submit', (e) => {
        e.preventDefault();
        const q = form.q.value.trim();
        if (!q) return;
        navigate(buildRoute('search', { q, sfl: form.sfl.value !== 'subject_content' ? form.sfl.value : '' }));
    });
}
