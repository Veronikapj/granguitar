/* ==========================================================================
   GRAN GUITAR - 게시판 화면 (목록 / 상세 / 글쓰기)
   원본 사이트(그누보드 스킨)의 게시판 구성과 기능을 모바일에서도 쓸 수 있게 옮긴다.
   ========================================================================== */

import {
    BOARDS,
    SEARCH_FIELDS,
    getBoardPage,
    getAllPosts,
    getPost,
    recordView,
    addBoardPost,
    deleteBoardPost,
    addComment,
    deleteComment,
    loadSecretContent,
} from '../boards.js?v=71';
import { getCurrentUser } from '../auth.js?v=71';
import { isAdmin } from '../admin.js?v=71';
import { openModal } from './modals.js?v=71';
import { escapeHtml, textToHtml, buildRoute } from '../utils.js?v=71';

// --------------------------------------------------------------------------
// 메뉴 그룹 (원본 좌측 메뉴 구성)
// --------------------------------------------------------------------------
const GROUP_MENUS = {
    NEWS: [
        { route: 'news_news', label: '뉴스' },
        { route: 'news_notice', label: '공지사항' },
        { route: 'news_concert', label: '연주회 소식' },
    ],
    COMMUNITY: [
        { route: 'community_review', label: '체험단 리뷰' },
        { route: 'community_faq', label: '질문과 답변', also: ['community_qna'] },
        { route: 'community_movie', label: '연주 동영상' },
        { route: 'community_music', label: '악보' },
    ],
    SUPPORT: [
        { route: 'support_as', label: 'A/S' },
        { route: 'support_guitar', label: '기타관련 상식' },
    ],
};

// 원본 A/S 요금표(이미지)를 모바일에서 읽을 수 있도록 표로 옮긴 것
const AS_PRICES = [
    { cat: '셋팅', items: [['줄높이 조절 / 전체점검', '₩20,000', '당일 가능', '']] },
    { cat: '줄교환', items: [['줄교환(기본 Savarez 540J/R)/튜닝', '₩15,000', '당일 가능', '줄 비용 포함']] },
    { cat: '클리닝', items: [['지판클리닝(플렛 녹제거 등)', '₩10,000', '당일 가능', '']] },
    { cat: '상현주(너트)가공', items: [['본 너트', '₩30,000', '당일 가능', ''], ['상아 너트', '₩60,000', '당일 가능', '']] },
    { cat: '하현주(새들)가공', items: [['본 새들', '₩20,000', '당일 가능', ''], ['상아 새들', '₩40,000', '당일 가능', '']] },
    { cat: '브릿지 재부착', items: [['브릿지 재부착', '₩100,000', '일주일 소요', '']] },
    { cat: '플렛 가공', items: [['플렛 교체', '₩10,000~200,000', '1개월 이상', '₩10,000 / 1플렛'], ['지판측면 돌출플렛 연마', '₩20,000', '당일 가능', '']] },
    { cat: '네크/헤드 파손', items: [['파손부위 재 접합(우레탄 악기)', '₩50,000', '일주일 소요', ''], ['파손부위 재 접합(쉘락 악기)', '₩100,000', '일주일 소요', '']] },
    { cat: '크랙(갈라짐)', items: [['전면/측후면', '₩50,000~500,000', '일주일 소요', '기본 ₩50,000 / 크랙 10cm 당'], ['지판', '₩10,000~50,000', '당일 가능', '기본 ₩10,000 / 크랙 10cm 당']] },
    { cat: '헤드머신', items: [['교환', '₩30,000', '당일 가능', '기본 한창모델 장착 (상위 모델은 전화문의)']] },
    { cat: '쉘락 재도장', items: [
        ['전체', '₩900,000', '최소 1개월 이상', '기존의 쉘락도장 제거 후 재 작업 (우레탄 도장 악기는 제외)'],
        ['전면', '₩400,000', '1개월 이상', ''],
        ['측면', '₩200,000', '1개월 이상', ''],
        ['후면', '₩300,000', '1개월 이상', ''],
        ['네크', '₩100,000', '일주일 소요', ''],
    ] },
];

// --------------------------------------------------------------------------
// 공통 조각
// --------------------------------------------------------------------------
function boardRoute(board, params = {}) {
    return buildRoute(BOARDS[board].route, params);
}

function postRoute(board, id) {
    return buildRoute('post', { b: board, id });
}

function canWrite(board, user) {
    const cfg = BOARDS[board];
    if (isAdmin(user)) return true;
    return cfg.write === 'member' && !!user;
}

export function renderGroupNav(activeRoute) {
    const group = Object.entries(GROUP_MENUS).find(([, items]) =>
        items.some(i => i.route === activeRoute || (i.also || []).includes(activeRoute)));
    if (!group) return '';
    const [name, items] = group;
    return `
        <nav class="bd-subnav" aria-label="${escapeHtml(name)} 메뉴">
            ${items.map(i => {
                const active = i.route === activeRoute || (i.also || []).includes(activeRoute);
                return `<a href="#${i.route}" data-route="${i.route}" class="bd-subnav-link${active ? ' active' : ''}"${active ? ' aria-current="page"' : ''}>${escapeHtml(i.label)}</a>`;
            }).join('')}
        </nav>`;
}

/** 원본 '질문과 답변' 메뉴의 자주묻는질문 / Q&A 탭 */
export function renderQnaTabs(active) {
    const tab = (route, label) => `<a href="#${route}" data-route="${route}" class="bd-qna-tab${route === active ? ' active' : ''}"${route === active ? ' aria-current="page"' : ''}>${label}</a>`;
    return `<div class="bd-qna-tabs">${tab('community_faq', '자주묻는질문')}${tab('community_qna', 'Q&amp;A')}</div>`;
}

function renderHeader(board, suffix) {
    const cfg = BOARDS[board];
    return `
        <div class="bd-head">
            <div class="board-breadcrumb">
                <a href="#home" data-route="home">홈</a> &gt; <span>${escapeHtml(cfg.group)}</span> &gt; <strong>${escapeHtml(cfg.title)}${suffix ? ` ${escapeHtml(suffix)}` : ''}</strong>
            </div>
            <h2 class="bd-title">${escapeHtml(board === 'qna' ? '질문과 답변' : cfg.title)}</h2>
        </div>
        ${renderGroupNav(cfg.route)}
        ${board === 'qna' ? renderQnaTabs('community_qna') : ''}`;
}

function excerpt(post, len = 90) {
    if (post.secret) return '비밀글입니다.';
    const tmp = String(post.content || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
    const txt = tmp.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    const clean = txt.replace(/\s+/g, ' ').trim();
    return clean.length > len ? `${clean.slice(0, len)}…` : clean;
}

function thumbOf(post) {
    if (post.thumb) return post.thumb;
    if (post.youtube) return `https://img.youtube.com/vi/${encodeURIComponent(post.youtube)}/hqdefault.jpg`;
    const m = String(post.content || '').match(/<img[^>]+src="([^"]+)"/);
    return m ? m[1] : null;
}

function titleBadges(post) {
    return `${post.reply ? '<span class="bd-reply-mark" aria-label="답글">↳ </span>' : ''}${post.secret ? '<span class="bd-lock" aria-label="비밀글">🔒</span> ' : ''}`;
}

function commentBadge(post) {
    return post.commentCount ? ` <span class="bd-cmt-count" aria-label="댓글 ${post.commentCount}개">[${post.commentCount}]</span>` : '';
}

function fileBadge(post) {
    return (post.files || []).length ? ' <span class="bd-file-mark" aria-label="첨부파일">📎</span>' : '';
}

// --------------------------------------------------------------------------
// 목록 스킨
// --------------------------------------------------------------------------
function renderListSkin(board, notices, rows) {
    const cfg = BOARDS[board];
    const cols = cfg.columns;
    const head = { num: '번호', thumb: '이미지', subject: '제목', author: '작성자', date: '작성일', views: '조회' };
    const cell = (post, col) => {
        switch (col) {
            case 'num':
                return `<td class="bd-col-num">${post.notice ? '<span class="badge-notice">공지</span>' : post.num}</td>`;
            case 'thumb': {
                const t = thumbOf(post);
                return `<td class="bd-col-thumb">${t ? `<a href="#${escapeHtml(postRoute(board, post.id))}" data-route="${escapeHtml(postRoute(board, post.id))}" tabindex="-1"><img src="${escapeHtml(t)}" alt="" loading="lazy"></a>` : ''}</td>`;
            }
            case 'subject': {
                const meta = [
                    cols.includes('author') ? escapeHtml(post.author) : '',
                    escapeHtml(post.date),
                    cols.includes('views') ? `조회 ${(post.views || 0).toLocaleString()}` : '',
                ].filter(Boolean).join(' · ');
                return `<td class="bd-col-subject">${post.notice ? '<span class="badge-notice bd-m-only">공지</span> ' : ''}<a href="#${escapeHtml(postRoute(board, post.id))}" data-route="${escapeHtml(postRoute(board, post.id))}">${titleBadges(post)}${escapeHtml(post.title)}</a>${commentBadge(post)}${fileBadge(post)}<div class="bd-m-meta">${meta}</div></td>`;
            }
            case 'author':
                return `<td class="bd-col-author">${escapeHtml(post.author)}</td>`;
            case 'date':
                return `<td class="bd-col-date">${escapeHtml(post.date)}</td>`;
            case 'views':
                return `<td class="bd-col-views">${post.views ? post.views.toLocaleString() : 0}</td>`;
            default:
                return '<td></td>';
        }
    };
    const all = [...notices, ...rows];
    return `
        <div class="bd-table-wrap">
            <table class="bd-table bd-cols-${cols.length}">
                <thead><tr>${cols.map(c => `<th scope="col" class="bd-col-${c}">${head[c]}</th>`).join('')}</tr></thead>
                <tbody>
                    ${all.length ? all.map(p => `<tr class="${p.notice ? 'bd-row-notice' : ''}${p.reply ? ' bd-row-reply' : ''}">${cols.map(c => cell(p, c)).join('')}</tr>`).join('')
                        : `<tr><td colspan="${cols.length}" class="bd-empty">게시물이 없습니다.</td></tr>`}
                </tbody>
            </table>
        </div>`;
}

function renderWebzineSkin(board, notices, rows) {
    const all = [...notices, ...rows];
    if (!all.length) return '<p class="bd-empty">게시물이 없습니다.</p>';
    return `
        <ul class="bd-webzine">
            ${all.map(p => {
                const t = thumbOf(p);
                const r = escapeHtml(postRoute(board, p.id));
                return `
                <li class="bd-webzine-item">
                    <a href="#${r}" data-route="${r}" class="bd-webzine-thumb" tabindex="-1">
                        ${t ? `<img src="${escapeHtml(t)}" alt="" loading="lazy">` : '<span class="bd-noimg">No Image</span>'}
                    </a>
                    <div class="bd-webzine-body">
                        <a href="#${r}" data-route="${r}" class="bd-webzine-title">${p.notice ? '<span class="badge-notice">공지</span> ' : ''}${titleBadges(p)}${escapeHtml(p.title)}</a>${commentBadge(p)}
                        <p class="bd-webzine-excerpt">${escapeHtml(excerpt(p, 110))}</p>
                        <span class="bd-webzine-date">${escapeHtml(p.date)}</span>
                    </div>
                </li>`;
            }).join('')}
        </ul>`;
}

function renderMovieSkin(board, notices, rows) {
    const all = [...notices, ...rows];
    if (!all.length) return '<p class="bd-empty">게시물이 없습니다.</p>';
    return `
        <ul class="bd-movie">
            ${all.map(p => {
                const t = thumbOf(p);
                const r = escapeHtml(postRoute(board, p.id));
                return `
                <li class="bd-movie-item">
                    <a href="#${r}" data-route="${r}" class="bd-movie-thumb">
                        ${t ? `<img src="${escapeHtml(t)}" alt="" loading="lazy">` : '<span class="bd-noimg">No Video</span>'}
                        <span class="bd-play" aria-hidden="true">▶</span>
                    </a>
                    <a href="#${r}" data-route="${r}" class="bd-movie-title">${escapeHtml(p.title)}</a>
                    <span class="bd-webzine-date">${escapeHtml(p.date)}</span>
                </li>`;
            }).join('')}
        </ul>`;
}

// --------------------------------------------------------------------------
// 페이지 나누기 / 검색
// --------------------------------------------------------------------------
function renderPagination(board, page, totalPages, field, keyword) {
    if (totalPages <= 1) return '';
    const BLOCK = 5; // 휴대폰 폭에 맞춰 5개씩
    const start = Math.floor((page - 1) / BLOCK) * BLOCK + 1;
    const end = Math.min(totalPages, start + BLOCK - 1);
    const link = (p, label, extra = '') => {
        const r = escapeHtml(boardRoute(board, { page: p > 1 ? p : '', sfl: keyword ? field : '', stx: keyword }));
        return `<a href="#${r}" data-route="${r}" class="bd-page${extra}"${p === page ? ' aria-current="page"' : ''}>${label}</a>`;
    };
    const parts = [];
    if (start > 1) {
        parts.push(link(1, '처음', ' bd-page-edge'));
        parts.push(link(start - 1, '이전', ' bd-page-edge'));
    }
    for (let p = start; p <= end; p++) parts.push(link(p, String(p), p === page ? ' active' : ''));
    if (end < totalPages) {
        parts.push(link(end + 1, '다음', ' bd-page-edge'));
        parts.push(link(totalPages, '맨끝', ' bd-page-edge'));
    }
    return `<nav class="bd-pagination" aria-label="페이지">${parts.join('')}</nav>`;
}

function renderSearch(board, field, keyword) {
    return `
        <form class="bd-search" data-board-search="${escapeHtml(board)}" role="search">
            <label class="sr-only" for="bd-sfl">검색 대상</label>
            <select id="bd-sfl" name="sfl">
                ${SEARCH_FIELDS.map(f => `<option value="${f.value}"${f.value === field ? ' selected' : ''}>${f.label}</option>`).join('')}
            </select>
            <label class="sr-only" for="bd-stx">검색어</label>
            <input id="bd-stx" name="stx" type="search" value="${escapeHtml(keyword)}" placeholder="검색어" maxlength="50">
            <button type="submit" class="bd-btn">검색</button>
        </form>`;
}

// --------------------------------------------------------------------------
// 연주회 달력 (원본: 목록 위 월간 일정표)
// --------------------------------------------------------------------------
function renderCalendar(board, posts, ym) {
    const today = new Date();
    let [y, m] = (ym || '').split('-').map(Number);
    if (!y || !m) { y = today.getFullYear(); m = today.getMonth() + 1; }
    const first = new Date(y, m - 1, 1);
    const days = new Date(y, m, 0).getDate();
    const byDay = new Map();
    for (const p of posts) {
        const [py, pm, pd] = String(p.date).split('-').map(Number);
        if (py === y && pm === m) {
            if (!byDay.has(pd)) byDay.set(pd, []);
            byDay.get(pd).push(p);
        }
    }
    const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
    const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    const cells = [];
    for (let i = 0; i < first.getDay(); i++) cells.push('<td class="bd-cal-empty"></td>');
    for (let d = 1; d <= days; d++) {
        const items = byDay.get(d) || [];
        const dow = (first.getDay() + d - 1) % 7;
        const isToday = y === today.getFullYear() && m === today.getMonth() + 1 && d === today.getDate();
        cells.push(`<td class="${dow === 0 ? 'bd-cal-sun' : dow === 6 ? 'bd-cal-sat' : ''}${isToday ? ' bd-cal-today' : ''}">
            <span class="bd-cal-day">${d}</span>
            ${items.map(p => `<a href="#${escapeHtml(postRoute(board, p.id))}" data-route="${escapeHtml(postRoute(board, p.id))}" class="bd-cal-event" title="${escapeHtml(p.title)}">${escapeHtml(p.title)}</a>`).join('')}
        </td>`);
    }
    while (cells.length % 7) cells.push('<td class="bd-cal-empty"></td>');
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(`<tr>${cells.slice(i, i + 7).join('')}</tr>`);
    const r = mm => escapeHtml(boardRoute(board, { ym: mm }));
    return `
        <section class="bd-calendar" aria-label="공연 일정">
            <div class="bd-cal-head">
                <a href="#${r(prev)}" data-route="${r(prev)}" class="bd-cal-nav" aria-label="이전 달">◀</a>
                <strong>${y}년 ${m}월</strong>
                <a href="#${r(next)}" data-route="${r(next)}" class="bd-cal-nav" aria-label="다음 달">▶</a>
            </div>
            <table class="bd-cal-table">
                <thead><tr>${['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map(d => `<th scope="col">${d}</th>`).join('')}</tr></thead>
                <tbody>${weeks.join('')}</tbody>
            </table>
        </section>`;
}

function renderAsIntro() {
    return `<p class="bd-intro">그랑기타는 최상의 애프터 서비스를 제공합니다.</p>`;
}

function renderAsPrices() {
    return `
        <section class="bd-price" aria-labelledby="bd-price-title">
            <h3 id="bd-price-title" class="bd-section-title">A/S 요금표</h3>
            <p class="bd-intro">각 분류별 A/S 요금을 확인하실 수 있습니다.</p>
            <div class="bd-price-list">
                ${AS_PRICES.map(g => `
                    <div class="bd-price-group">
                        <h4>${escapeHtml(g.cat)}</h4>
                        <ul>
                            ${g.items.map(([what, cost, period, note]) => `
                                <li>
                                    <span class="bd-price-what">${escapeHtml(what)}</span>
                                    <span class="bd-price-cost">${escapeHtml(cost)}</span>
                                    <span class="bd-price-period">${escapeHtml(period)}</span>
                                    ${note ? `<span class="bd-price-note">${escapeHtml(note)}</span>` : ''}
                                </li>`).join('')}
                        </ul>
                    </div>`).join('')}
            </div>
        </section>`;
}

// --------------------------------------------------------------------------
// 목록 페이지
// --------------------------------------------------------------------------
export async function renderBoardList(board, params = new URLSearchParams()) {
    const cfg = BOARDS[board];
    const page = parseInt(params.get('page') || '1', 10) || 1;
    const field = params.get('sfl') || 'subject';
    const keyword = params.get('stx') || '';
    const user = getCurrentUser();
    const data = await getBoardPage(board, { page, field, keyword });

    let skin;
    if (cfg.skin === 'webzine') skin = renderWebzineSkin(board, data.notices, data.rows);
    else if (cfg.skin === 'movie') skin = renderMovieSkin(board, data.notices, data.rows);
    else skin = renderListSkin(board, data.notices, data.rows);

    let calendar = '';
    if (cfg.calendar) {
        const { all } = await getAllPosts(board);
        calendar = renderCalendar(board, all.filter(p => !p.notice), params.get('ym'));
    }

    const writeBtn = canWrite(board, user)
        ? `<a href="#${escapeHtml(buildRoute('write', { b: board }))}" data-route="${escapeHtml(buildRoute('write', { b: board }))}" class="btn-board-primary">글쓰기</a>`
        : (cfg.write === 'member'
            ? '<button type="button" class="bd-btn" data-board-action="login">로그인 후 글쓰기</button>'
            : '');

    return `
        <div class="board-container bd-page-${escapeHtml(board)}">
            ${renderHeader(board, '목록')}
            ${board === 'as' ? renderAsIntro() : ''}
            ${calendar}
            <div class="bd-toolbar">
                <span class="bd-total">${keyword ? `'${escapeHtml(keyword)}' 검색 결과 ` : '전체 '}<strong>${data.total.toLocaleString()}</strong>건 · ${data.page}/${data.totalPages} 페이지</span>
                ${writeBtn}
            </div>
            ${skin}
            ${renderPagination(board, data.page, data.totalPages, field, keyword)}
            ${renderSearch(board, field, keyword)}
            ${keyword ? `<p class="bd-search-reset"><a href="#${cfg.route}" data-route="${cfg.route}">검색 해제하고 전체 목록 보기</a></p>` : ''}
            ${board === 'as' ? renderAsPrices() : ''}
        </div>`;
}

// --------------------------------------------------------------------------
// 상세 페이지
// --------------------------------------------------------------------------
function renderComments(post, user) {
    const list = post.comments || [];
    return `
        <section class="bd-comments" aria-labelledby="bd-cmt-title">
            <h3 id="bd-cmt-title" class="bd-section-title">댓글 <span>${list.length}</span></h3>
            ${list.length ? `<ul class="bd-cmt-list">
                ${list.map(c => `
                    <li class="bd-cmt">
                        <div class="bd-cmt-meta">
                            <strong>${escapeHtml(c.author)}</strong>
                            <span>${escapeHtml(c.date)}</span>
                            ${c.source === 'new' && user && (user.uid === c.uid || isAdmin(user))
                                ? `<button type="button" class="bd-link-btn" data-board-action="delete-comment" data-comment-id="${escapeHtml(c.id)}">삭제</button>` : ''}
                        </div>
                        <p class="bd-cmt-body">${textToHtml(c.content)}</p>
                    </li>`).join('')}
            </ul>` : '<p class="bd-empty">등록된 댓글이 없습니다.</p>'}
            ${user ? `
                <form class="bd-cmt-form" data-board-comment="${escapeHtml(post.id)}">
                    <label class="sr-only" for="bd-cmt-input">댓글 내용</label>
                    <textarea id="bd-cmt-input" name="content" rows="3" maxlength="2000" required placeholder="댓글을 입력해 주세요."></textarea>
                    <button type="submit" class="btn-board-primary">댓글 등록</button>
                </form>`
                : '<p class="bd-cmt-login"><button type="button" class="bd-btn" data-board-action="login">로그인</button> 후 댓글을 작성할 수 있습니다.</p>'}
        </section>`;
}

function renderFiles(post) {
    const files = post.files || [];
    if (!files.length) return '';
    const fromArchive = post.source === 'archive';
    return `
        <div class="bd-files">
            <strong>첨부파일</strong>
            <ul>${files.map(f => `<li>📎 ${escapeHtml(typeof f === 'string' ? f : f.name)}</li>`).join('')}</ul>
            ${fromArchive ? '<p class="bd-files-note">이전 홈페이지에서 옮겨온 글이라 첨부파일은 준비 중입니다. 필요하시면 질문과 답변 게시판에 남겨 주세요.</p>' : ''}
        </div>`;
}

export async function renderBoardPost(board, id) {
    const cfg = BOARDS[board];
    const result = await getPost(board, id);
    if (!cfg || !result) {
        return `
            <div class="board-container">
                ${cfg ? renderHeader(board) : ''}
                <p class="bd-empty">글이 삭제되었거나 존재하지 않습니다.</p>
                ${cfg ? `<p class="bd-center"><a href="#${cfg.route}" data-route="${cfg.route}" class="bd-btn">목록으로</a></p>` : ''}
            </div>`;
    }
    const { post, prev, next } = result;
    const user = getCurrentUser();
    if (await recordView(post)) post.views += 1;

    let body;
    if (post.secret) {
        const secret = await loadSecretContent(post, user);
        body = secret !== null
            ? `<div class="bd-content">${textToHtml(secret)}</div>`
            : '<div class="bd-content bd-secret-msg">🔒 비밀글입니다. 작성자 본인만 볼 수 있습니다.</div>';
    } else if (post.source === 'archive') {
        // 옮겨올 때 허용 목록으로 정리한 HTML (tools/import_boards.py)
        body = `<div class="bd-content">${post.content || ''}</div>`;
    } else {
        const video = post.youtube
            ? `<div class="post-video"><iframe src="https://www.youtube.com/embed/${encodeURIComponent(post.youtube)}" title="YouTube video" allowfullscreen loading="lazy"></iframe></div>` : '';
        body = `<div class="bd-content">${video}${textToHtml(post.content)}</div>`;
    }

    const navLink = (p, label) => p ? `
        <li>
            <span class="bd-nav-label">${label}</span>
            <a href="#${escapeHtml(postRoute(board, p.id))}" data-route="${escapeHtml(postRoute(board, p.id))}">${titleBadges(p)}${escapeHtml(p.title)}</a>
        </li>` : '';

    const admin = isAdmin(user);
    const mine = post.source === 'new' && user && user.uid === post.uid;
    const replyRoute = escapeHtml(buildRoute('write', { b: board, reply: post.id }));

    return `
        <div class="board-container bd-page-${escapeHtml(board)}">
            ${renderHeader(board, '상세')}
            <article class="bd-view">
                <header class="bd-view-head">
                    <h3 class="bd-view-title">${post.notice ? '<span class="badge-notice">공지</span> ' : ''}${titleBadges(post)}${escapeHtml(post.title)}</h3>
                    <p class="bd-view-meta">
                        <span>${escapeHtml(post.author)}</span>
                        <span>${escapeHtml(post.date)}${post.time ? ` ${escapeHtml(post.time)}` : ''}</span>
                        <span>조회 ${(post.views || 0).toLocaleString()}</span>
                    </p>
                </header>
                ${renderFiles(post)}
                ${body}
            </article>
            <ul class="bd-prevnext">
                ${navLink(prev, '이전글')}
                ${navLink(next, '다음글')}
            </ul>
            <div class="bd-view-actions">
                <a href="#${cfg.route}" data-route="${cfg.route}" class="bd-btn">목록</a>
                ${admin && !post.notice ? `<a href="#${replyRoute}" data-route="${replyRoute}" class="bd-btn">답글</a>` : ''}
                ${mine || admin ? `<button type="button" class="bd-btn bd-btn-danger" data-board-action="delete-post">${post.source === 'archive' ? '삭제(숨김)' : '삭제'}</button>` : ''}
                ${canWrite(board, user) ? `<a href="#${escapeHtml(buildRoute('write', { b: board }))}" data-route="${escapeHtml(buildRoute('write', { b: board }))}" class="btn-board-primary">글쓰기</a>` : ''}
            </div>
            ${renderComments(post, user)}
        </div>`;
}

// --------------------------------------------------------------------------
// 글쓰기 페이지
// --------------------------------------------------------------------------
export async function renderBoardWrite(board, params = new URLSearchParams()) {
    const cfg = BOARDS[board];
    const user = getCurrentUser();
    if (!cfg) return '<div class="board-container"><p class="bd-empty">게시판을 찾을 수 없습니다.</p></div>';
    const admin = isAdmin(user);
    if (cfg.write !== 'member' && !admin) {
        return `<div class="board-container">${renderHeader(board, '글쓰기')}<p class="bd-empty">이 게시판은 관리자만 글을 쓸 수 있습니다.</p></div>`;
    }
    if (!user) {
        return `
            <div class="board-container">
                ${renderHeader(board, '글쓰기')}
                <div class="bd-login-needed">
                    <p>로그인한 회원만 글을 쓸 수 있습니다.</p>
                    <button type="button" class="btn-board-primary" data-board-action="login">로그인 / 회원가입</button>
                </div>
            </div>`;
    }
    // 관리자 답글
    let parent = null;
    if (admin && params.get('reply')) {
        parent = (await getPost(board, params.get('reply')))?.post || null;
    }
    const replyTitle = parent ? `Re: ${parent.title}`.slice(0, 200) : '';
    return `
        <div class="board-container">
            ${renderHeader(board, parent ? '답글쓰기' : '글쓰기')}
            <form class="bd-write" data-board-write="${escapeHtml(board)}"${parent ? ` data-reply-to="${escapeHtml(parent.id)}"` : ''}>
                <p class="bd-write-author">작성자 <strong>${escapeHtml(admin ? '그랑기타 (관리자)' : (user.displayName || '회원'))}</strong></p>
                ${parent ? `<p class="bd-write-reply">원글: ${escapeHtml(parent.title)}</p>` : ''}
                <label for="bd-w-title">제목 <span aria-hidden="true">*</span></label>
                <input id="bd-w-title" name="title" type="text" maxlength="200" required value="${escapeHtml(replyTitle)}">
                ${admin && cfg.skin === 'movie' && !parent ? `
                    <label for="bd-w-youtube">YouTube 주소</label>
                    <input id="bd-w-youtube" name="youtube" type="url" placeholder="https://www.youtube.com/watch?v=...">` : ''}
                <label for="bd-w-content">내용 <span aria-hidden="true">*</span></label>
                <textarea id="bd-w-content" name="content" rows="12" maxlength="20000" required></textarea>
                ${admin && !parent ? '<label class="bd-check"><input type="checkbox" name="notice"> 공지로 올리기 (목록 맨 위)</label>' : ''}
                ${cfg.secret ? `
                    <label class="bd-check"><input type="checkbox" name="secret"${parent?.secret ? ' checked' : ''}> 비밀글 (${parent ? '원글 작성자와 관리자만' : '작성자 본인만'} 볼 수 있습니다)</label>` : ''}
                <div class="bd-view-actions">
                    <a href="#${cfg.route}" data-route="${cfg.route}" class="bd-btn">취소</a>
                    <button type="submit" class="btn-board-primary">작성완료</button>
                </div>
            </form>
        </div>`;
}

/** YouTube 주소나 영상 id에서 11자리 id만 꺼낸다. */
function youtubeId(value) {
    const v = String(value || '').trim();
    if (!v) return null;
    if (/^[\w-]{11}$/.test(v)) return v;
    const m = v.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
    return m ? m[1] : undefined;
}

// --------------------------------------------------------------------------
// 이벤트 (렌더 후 한 번 호출)
// --------------------------------------------------------------------------
export function attachBoardEvents(root, navigate, context = {}) {
    if (!root) return;

    // 유튜브에서 삭제된 영상은 썸네일 대신 안내 문구
    root.querySelectorAll('.bd-movie-thumb img').forEach(img =>
        img.addEventListener('error', () => {
            img.replaceWith(Object.assign(document.createElement('span'), { className: 'bd-noimg', textContent: '영상이 삭제되었습니다' }));
        }, { once: true }));

    root.querySelector('[data-board-search]')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const board = form.getAttribute('data-board-search');
        const stx = form.stx.value.trim();
        navigate(boardRoute(board, { sfl: stx ? form.sfl.value : '', stx }));
    });

    root.querySelectorAll('[data-board-action="login"]').forEach(btn =>
        btn.addEventListener('click', () => openModal('auth-modal')));

    root.querySelector('[data-board-write]')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const board = form.getAttribute('data-board-write');
        const title = form.title.value.trim();
        const content = form.content.value.trim();
        if (!title || !content) {
            alert('제목과 내용을 입력해 주세요.');
            return;
        }
        const youtube = youtubeId(form.youtube?.value);
        if (youtube === undefined) {
            alert('YouTube 주소를 확인해 주세요.');
            return;
        }
        const replyTo = form.getAttribute('data-reply-to');
        const secret = !!form.secret?.checked;
        let reader = null;
        if (replyTo && secret) {
            const parent = (await getPost(board, replyTo))?.post;
            reader = parent?.source === 'new' ? parent.uid : null;
        }
        const btn = form.querySelector('button[type="submit"]');
        btn.disabled = true;
        const res = await addBoardPost(board, getCurrentUser(), {
            title,
            content,
            secret,
            notice: !!form.notice?.checked,
            youtube,
            replyTo,
            reader,
        });
        btn.disabled = false;
        if (res.success) navigate(postRoute(board, res.id));
        else alert(res.error);
    });

    const { board, postId } = context;
    if (!board || !postId) return;

    root.querySelector('[data-board-comment]')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const content = form.content.value.trim();
        if (!content) return;
        const btn = form.querySelector('button[type="submit"]');
        btn.disabled = true;
        const res = await addComment({ id: postId, board }, getCurrentUser(), content);
        btn.disabled = false;
        if (res.success) navigate(postRoute(board, postId), { replace: true });
        else alert(res.error);
    });

    root.querySelectorAll('[data-board-action="delete-comment"]').forEach(btn =>
        btn.addEventListener('click', async () => {
            if (!confirm('댓글을 삭제할까요?')) return;
            const result = await getPost(board, postId);
            const comment = result?.post.comments.find(c => c.id === btn.getAttribute('data-comment-id'));
            if (!comment) return;
            const res = await deleteComment(comment, getCurrentUser());
            if (res.success) navigate(postRoute(board, postId), { replace: true });
            else alert(res.error);
        }));

    root.querySelector('[data-board-action="delete-post"]')?.addEventListener('click', async () => {
        if (!confirm('글을 삭제할까요? 삭제한 글은 되돌릴 수 없습니다.')) return;
        const result = await getPost(board, postId);
        if (!result) return;
        const res = await deleteBoardPost(result.post, getCurrentUser());
        if (res.success) navigate(BOARDS[board].route);
        else alert(res.error);
    });
}
