/* ==========================================================================
   GRAN GUITAR - 쇼핑몰 화면 (상품 목록 / 상품 상세 / 장바구니 / 주문서 / 주문 확인)
   원본 영카트 쇼핑몰의 흐름을 휴대폰에서도 쓸 수 있게 옮긴다.
   ========================================================================== */

import {
    PRODUCT_MENU,
    SHOP_CONFIG,
    loadCatalog,
    getCategory,
    getItem,
    categoryOf,
    nextOptionValues,
    findOption,
    formatWon,
    addToCart,
    getCart,
    setCartQty,
    removeFromCart,
    priceCart,
    placeOrder,
    getOrder,
    getRememberedOrders,
    getItemPosts,
    addItemPost,
    deleteItemPost,
    loadItemSecret,
} from '../shop.js?v=71';
import { getCurrentUser } from '../auth.js?v=71';
import { isAdmin, answerItemQa, deleteItemPostAsAdmin } from '../admin.js?v=71';
import { openModal } from './modals.js?v=71';
import { escapeHtml, textToHtml, buildRoute } from '../utils.js?v=71';

const PAGE_SIZE = 15; // 원본 목록: 한 페이지 15개

// --------------------------------------------------------------------------
// 공통
// --------------------------------------------------------------------------
function productNav(activeId) {
    return `
        <nav class="bd-subnav" aria-label="상품 분류">
            ${PRODUCT_MENU.map(m => `<a href="#${m.route}" data-route="${m.route}" class="bd-subnav-link${m.id === activeId ? ' active' : ''}"${m.id === activeId ? ' aria-current="page"' : ''}>${m.label}</a>`).join('')}
        </nav>`;
}

function breadcrumb(parts) {
    return `<div class="board-breadcrumb"><a href="#home" data-route="home">홈</a> &gt; ${parts.map((p, i) =>
        i === parts.length - 1 ? `<strong>${escapeHtml(p.label)}</strong>`
            : (p.route ? `<a href="#${p.route}" data-route="${p.route}">${escapeHtml(p.label)}</a>` : `<span>${escapeHtml(p.label)}</span>`)
    ).join(' &gt; ')}</div>`;
}

function itemRoute(id) {
    return `item_${id}`;
}

export function productCard(item) {
    const r = escapeHtml(itemRoute(item.id));
    return `
        <li class="sh-card">
            <a href="#${r}" data-route="${r}" class="sh-card-img">
                ${item.images?.[0] ? `<img src="${escapeHtml(item.images[0])}" alt="" loading="lazy">` : '<span class="bd-noimg">No Image</span>'}
                ${item.soldout ? '<span class="sh-soldout-badge">품절</span>' : ''}
            </a>
            <a href="#${r}" data-route="${r}" class="sh-card-name">${escapeHtml(item.name)}</a>
            ${item.subtitle ? `<p class="sh-card-sub">${escapeHtml(item.subtitle)}</p>` : ''}
            <strong class="sh-card-price">${formatWon(item.price)}</strong>
        </li>`;
}

function loadError() {
    return `<div class="board-container"><p class="bd-empty">상품 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p></div>`;
}

// --------------------------------------------------------------------------
// 상품 목록
// --------------------------------------------------------------------------
export async function renderProductList(catId, params = new URLSearchParams()) {
    let cat;
    let catalog;
    try {
        catalog = await loadCatalog();
        cat = await getCategory(catId);
    } catch {
        return loadError();
    }
    if (!cat) return loadError();

    const subId = params.get('sub') || '';
    const sub = cat.subcategories.find(s => s.id === subId);
    const ids = sub ? sub.items : cat.items;
    const total = ids.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(Math.max(1, parseInt(params.get('page') || '1', 10) || 1), totalPages);
    const items = ids.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(id => catalog.items[id]).filter(Boolean);
    const route = `product_${catId}`;
    const menu = PRODUCT_MENU.find(m => m.id === catId);

    const subChips = cat.subcategories.length ? `
        <div class="sh-chips" role="list">
            <a role="listitem" href="#${route}" data-route="${route}" class="sh-chip${!sub ? ' active' : ''}">전체 (${cat.items.length})</a>
            ${cat.subcategories.map(s => {
                const r = escapeHtml(buildRoute(route, { sub: s.id }));
                return `<a role="listitem" href="#${r}" data-route="${r}" class="sh-chip${sub?.id === s.id ? ' active' : ''}">${escapeHtml(s.title)} (${s.items.length})</a>`;
            }).join('')}
        </div>` : '';

    const pager = totalPages > 1 ? `
        <nav class="bd-pagination" aria-label="페이지">
            ${Array.from({ length: totalPages }, (_, i) => i + 1).map(p => {
                const r = escapeHtml(buildRoute(route, { sub: sub?.id, page: p > 1 ? p : '' }));
                return `<a href="#${r}" data-route="${r}" class="bd-page${p === page ? ' active' : ''}"${p === page ? ' aria-current="page"' : ''}>${p}</a>`;
            }).join('')}
        </nav>` : '';

    return `
        <div class="board-container sh-list-page">
            <div class="bd-head">
                ${breadcrumb([{ label: 'PRODUCT' }, { label: cat.title }])}
                <h2 class="bd-title">${escapeHtml(cat.title || menu?.label || '')}</h2>
            </div>
            ${productNav(catId)}
            ${subChips}
            <p class="bd-total">상품 <strong>${total}</strong>개</p>
            ${items.length ? `<ul class="sh-grid">${items.map(productCard).join('')}</ul>` : '<p class="bd-empty">등록된 상품이 없습니다.</p>'}
            ${pager}
        </div>`;
}

// --------------------------------------------------------------------------
// 상품 상세
// --------------------------------------------------------------------------
function renderOptionSelects(item) {
    if (!item.optionLabels?.length) return '';
    return `
        <div class="sh-options">
            ${item.optionLabels.map((label, i) => {
                const values = i === 0 ? nextOptionValues(item, []) : [];
                return `
                <label class="sh-opt">
                    <span>${escapeHtml(label)}</span>
                    <select data-opt-index="${i}" ${i > 0 ? 'disabled' : ''}>
                        <option value="">선택</option>
                        ${values.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('')}
                    </select>
                </label>`;
            }).join('')}
        </div>`;
}

function stars(n) {
    const k = Math.max(0, Math.min(5, parseInt(n, 10) || 0));
    return `<span class="sh-stars" aria-label="별점 ${k}점">${'★'.repeat(k)}${'☆'.repeat(5 - k)}</span>`;
}

function renderReviews(item, extra, user) {
    const archived = item.reviews || [];
    const all = [
        ...extra.map(r => ({ ...r, source: 'new' })),
        ...archived.map(r => ({ author: r.author, date: r.date, content: r.content, score: parseInt(r.score, 10) || 5, source: 'archive' })),
    ];
    return `
        <section id="sh-tab-review" class="sh-section">
            <h3 class="bd-section-title">사용후기 <span>${all.length}</span></h3>
            ${all.length ? `<ul class="sh-posts">
                ${all.map(r => `
                    <li>
                        <div class="bd-cmt-meta">${stars(r.score)} <strong>${escapeHtml(r.author)}</strong> <span>${escapeHtml(r.date)}</span>
                            ${r.source === 'new' && (user?.uid === r.uid || isAdmin(user)) ? `<button type="button" class="bd-link-btn" data-item-del="${escapeHtml(r.id)}">삭제</button>` : ''}</div>
                        ${r.title ? `<p class="sh-post-title">${escapeHtml(r.title)}</p>` : ''}
                        <p class="bd-cmt-body">${textToHtml(r.content)}</p>
                    </li>`).join('')}
            </ul>` : '<p class="bd-empty">사용후기가 없습니다.</p>'}
            ${user ? `
                <details class="sh-write">
                    <summary class="bd-btn">사용후기 쓰기</summary>
                    <form data-item-form="review">
                        <label>별점
                            <select name="score">${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${'★'.repeat(n)} (${n}점)</option>`).join('')}</select>
                        </label>
                        <label>제목 <input name="title" maxlength="200" required></label>
                        <label>내용 <textarea name="content" rows="4" maxlength="5000" required></textarea></label>
                        <button type="submit" class="btn-board-primary">등록</button>
                    </form>
                </details>` : '<p class="bd-cmt-login"><button type="button" class="bd-btn" data-shop-login>로그인</button> 후 사용후기를 쓸 수 있습니다.</p>'}
        </section>`;
}

function renderQa(item, extra, user) {
    const admin = isAdmin(user);
    const archived = (item.qa || []).map(q => ({ ...q, source: 'archive' }));
    const all = [...extra.map(q => ({ ...q, source: 'new', status: q.answer || q.answered ? '답변완료' : '답변대기' })), ...archived];
    return `
        <section id="sh-tab-qa" class="sh-section">
            <h3 class="bd-section-title">상품문의 <span>${all.length}</span></h3>
            ${all.length ? `<ul class="sh-posts">
                ${all.map(q => `
                    <li>
                        <details class="sh-qa">
                            <summary>
                                <span class="sh-qa-status ${q.status === '답변완료' ? 'done' : ''}">${escapeHtml(q.status || '답변대기')}</span>
                                <span class="sh-qa-title">${q.secret ? '🔒 ' : ''}${escapeHtml(q.title)}</span>
                                <span class="sh-qa-meta">${escapeHtml(q.author)} · ${escapeHtml(q.date)}</span>
                            </summary>
                            <div class="sh-qa-body" ${q.source === 'new' && q.secret ? `data-item-secret="${escapeHtml(q.id)}"` : ''}>
                                ${q.secret
                                    ? '<p class="bd-secret-msg">🔒 비밀글입니다. 작성자 본인만 볼 수 있습니다.</p>'
                                    : `<p><strong>Q.</strong> ${textToHtml(q.question || q.content || '')}</p>
                                       ${q.answer ? `<p class="sh-qa-answer"><strong>A.</strong> ${textToHtml(q.answer)}</p>` : ''}`}
                                ${q.source === 'new' && admin ? `
                                    <form class="sh-answer-form" data-item-answer="${escapeHtml(q.id)}">
                                        <label>${q.answer || q.answered ? '답변 고치기' : '답변 달기'}<textarea name="answer" rows="3" maxlength="5000" required>${escapeHtml(q.answer || '')}</textarea></label>
                                        <button type="submit" class="btn-board-primary">답변 저장</button>
                                    </form>` : ''}
                                ${q.source === 'new' && (user?.uid === q.uid || admin) ? `<button type="button" class="bd-link-btn" data-item-del="${escapeHtml(q.id)}">삭제</button>` : ''}
                            </div>
                        </details>
                    </li>`).join('')}
            </ul>` : '<p class="bd-empty">상품문의가 없습니다.</p>'}
            ${user ? `
                <details class="sh-write">
                    <summary class="bd-btn">상품문의 쓰기</summary>
                    <form data-item-form="qa">
                        <label>제목 <input name="title" maxlength="200" required></label>
                        <label>내용 <textarea name="content" rows="4" maxlength="5000" required></textarea></label>
                        <label class="bd-check"><input type="checkbox" name="secret"> 비밀글</label>
                        <button type="submit" class="btn-board-primary">등록</button>
                    </form>
                </details>` : '<p class="bd-cmt-login"><button type="button" class="bd-btn" data-shop-login>로그인</button> 후 상품문의를 쓸 수 있습니다.</p>'}
        </section>`;
}

export async function renderItemPage(itemId) {
    let item, catalog, cat;
    try {
        catalog = await loadCatalog();
        item = await getItem(itemId);
        cat = await categoryOf(itemId);
    } catch {
        return loadError();
    }
    if (!item) {
        return `<div class="board-container"><p class="bd-empty">상품을 찾을 수 없습니다.</p>
            <p class="bd-center"><a href="#product_10" data-route="product_10" class="bd-btn">상품 목록</a></p></div>`;
    }
    const user = getCurrentUser();
    const [reviews, qa] = await Promise.all([getItemPosts(itemId, 'review'), getItemPosts(itemId, 'qa')]);
    const images = [...new Set(item.images || [])];
    const showSpec = item.hasSpecChart && cat?.id !== '50';
    const related = (item.related || []).map(id => catalog.items[id]).filter(Boolean);
    const info = Object.entries(item.info || {}).filter(([, v]) => v);
    const tabs = [
        ['sh-tab-info', '상품정보'],
        ['sh-tab-review', `사용후기 (${reviews.length + (item.reviews || []).length})`],
        ['sh-tab-qa', `상품문의 (${qa.length + (item.qa || []).length})`],
        ['sh-tab-delivery', '배송/교환'],
        ...(related.length ? [['sh-tab-related', `관련상품 (${related.length})`]] : []),
    ];

    return `
        <div class="board-container sh-item-page" data-item-id="${escapeHtml(item.id)}">
            ${breadcrumb([{ label: 'PRODUCT' }, ...(cat ? [{ label: cat.title, route: `product_${cat.id}` }] : []), { label: item.name }])}
            ${productNav(cat?.id)}
            <div class="sh-item-top">
                <div class="sh-gallery">
                    <div class="sh-gallery-main">
                        ${images.length ? `<img id="sh-main-img" src="${escapeHtml(images[0])}" alt="${escapeHtml(item.name)}">` : '<span class="bd-noimg">No Image</span>'}
                    </div>
                    ${images.length > 1 ? `<div class="sh-thumbs">${images.map((src, i) => `
                        <button type="button" class="sh-thumb${i === 0 ? ' active' : ''}" data-img="${escapeHtml(src)}" aria-label="이미지 ${i + 1}"><img src="${escapeHtml(src)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
                </div>
                <form class="sh-buy" data-buy-form>
                    <h2 class="sh-item-name">${escapeHtml(item.name)}</h2>
                    ${item.subtitle ? `<p class="sh-item-sub">${escapeHtml(item.subtitle)}</p>` : ''}
                    <dl class="sh-info">
                        <dt>판매가격</dt><dd class="sh-price">${formatWon(item.price)}</dd>
                        ${info.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join('')}
                    </dl>
                    ${item.soldout ? '<p class="sh-soldout-msg">상품의 재고가 부족하여 구매할 수 없습니다.</p>' : `
                        ${renderOptionSelects(item)}
                        <label class="sh-qty">수량
                            <span class="sh-qty-box">
                                <button type="button" data-qty="-1" aria-label="수량 줄이기">−</button>
                                <input type="number" name="qty" value="1" min="1" max="99" inputmode="numeric">
                                <button type="button" data-qty="1" aria-label="수량 늘리기">+</button>
                            </span>
                        </label>
                        <p class="sh-total">총 구매액 <strong data-total>${formatWon(item.price)}</strong></p>
                        <p class="sh-buy-msg" role="alert" data-buy-msg></p>
                        <div class="sh-buy-actions">
                            <button type="button" class="bd-btn" data-buy="cart">장바구니</button>
                            <button type="submit" class="btn-board-primary" data-buy="now">바로구매</button>
                        </div>`}
                </form>
            </div>

            <nav class="sh-tabs" aria-label="상품 상세 메뉴">
                ${tabs.map(([id, label]) => `<a href="#${id}" data-scroll="${id}">${escapeHtml(label)}</a>`).join('')}
            </nav>

            <section id="sh-tab-info" class="sh-section">
                <h3 class="sr-only">상품정보</h3>
                <div class="bd-content sh-desc">${item.description || ''}</div>
                ${showSpec ? `
                    <div class="sh-spec">
                        <h4 class="bd-section-title">그랑기타 전체스펙</h4>
                        <img src="images/local_assets/spec_con01.gif" alt="그랑기타 전체스펙 1" loading="lazy">
                        <img src="images/local_assets/spec_con02.gif" alt="그랑기타 전체스펙 2" loading="lazy">
                        <img src="images/local_assets/spec_con03.gif" alt="그랑기타 전체스펙 3" loading="lazy">
                    </div>` : ''}
            </section>

            ${renderReviews(item, reviews, user)}
            ${renderQa(item, qa, user)}

            <section id="sh-tab-delivery" class="sh-section">
                <h3 class="bd-section-title">배송정보</h3>
                <ul class="sh-notes">${(catalog.shipping?.delivery || []).map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
                <h3 class="bd-section-title">교환정보</h3>
                <ul class="sh-notes">${(catalog.shipping?.exchange || []).map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
            </section>

            ${related.length ? `
                <section id="sh-tab-related" class="sh-section">
                    <h3 class="bd-section-title">관련상품</h3>
                    <ul class="sh-grid">${related.map(productCard).join('')}</ul>
                </section>` : ''}
        </div>`;
}

function readSelectedPath(root) {
    return [...root.querySelectorAll('[data-opt-index]')].map(s => s.value);
}

export function attachItemEvents(root, navigate) {
    const page = root.querySelector('.sh-item-page');
    if (!page) return;
    const itemId = page.getAttribute('data-item-id');

    // 썸네일 → 큰 이미지
    page.querySelectorAll('.sh-thumb').forEach(btn => btn.addEventListener('click', () => {
        const main = page.querySelector('#sh-main-img');
        if (main) main.src = btn.getAttribute('data-img');
        page.querySelectorAll('.sh-thumb').forEach(b => b.classList.toggle('active', b === btn));
    }));

    // 탭 → 해당 구역으로 스크롤 (해시 라우팅과 겹치지 않게)
    page.querySelectorAll('[data-scroll]').forEach(a => a.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        page.querySelector(`#${a.getAttribute('data-scroll')}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));

    page.querySelectorAll('[data-shop-login]').forEach(b => b.addEventListener('click', () => openModal('auth-modal')));

    const form = page.querySelector('[data-buy-form]');
    const totalEl = page.querySelector('[data-total]');
    const msgEl = page.querySelector('[data-buy-msg]');

    getItem(itemId).then(item => {
        if (!item || !form || item.soldout) return;
        const selects = [...form.querySelectorAll('[data-opt-index]')];
        const qtyInput = form.querySelector('input[name="qty"]');

        const update = () => {
            const path = readSelectedPath(form);
            const opt = item.optionLabels?.length && path.every(Boolean) ? findOption(item, path) : null;
            const unit = item.price + (opt?.price || 0);
            const qty = Math.max(1, Math.min(99, parseInt(qtyInput.value, 10) || 1));
            totalEl.textContent = formatWon(unit * qty);
            if (msgEl) msgEl.textContent = opt && opt.stock < 1 ? '선택하신 옵션은 재고가 없습니다.' : '';
        };

        // 연결 옵션: 앞 단계를 고르면 다음 단계 값을 채운다
        selects.forEach((sel, i) => sel.addEventListener('change', () => {
            const path = readSelectedPath(form).slice(0, i + 1);
            for (let j = i + 1; j < selects.length; j++) {
                const s = selects[j];
                s.innerHTML = '<option value="">선택</option>';
                s.disabled = true;
                if (j === i + 1 && sel.value) {
                    const isLast = j === selects.length - 1;
                    for (const v of nextOptionValues(item, path)) {
                        const opt = isLast ? findOption(item, [...path, v]) : null;
                        const extra = opt ? `${opt.price ? ` (${opt.price > 0 ? '+' : ''}${formatWon(opt.price)})` : ''}${opt.stock < 1 ? ' 품절' : ''}` : '';
                        s.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(v)}"${opt && opt.stock < 1 ? ' disabled' : ''}>${escapeHtml(v + extra)}</option>`);
                    }
                    s.disabled = false;
                }
            }
            update();
        }));

        form.querySelectorAll('[data-qty]').forEach(b => b.addEventListener('click', () => {
            qtyInput.value = Math.max(1, Math.min(99, (parseInt(qtyInput.value, 10) || 1) + Number(b.getAttribute('data-qty'))));
            update();
        }));
        qtyInput.addEventListener('input', update);

        const add = async () => {
            const res = await addToCart(itemId, readSelectedPath(form), qtyInput.value);
            if (!res.success && msgEl) msgEl.textContent = res.error;
            return res.success;
        };
        form.querySelector('[data-buy="cart"]').addEventListener('click', async () => {
            if (await add() && confirm('장바구니에 담았습니다. 장바구니로 이동할까요?')) navigate('cart');
        });
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (await add()) navigate('cart');
        });
    });

    // 사용후기 / 상품문의 쓰기
    page.querySelectorAll('[data-item-form]').forEach(f => f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const type = f.getAttribute('data-item-form');
        const btn = f.querySelector('button[type="submit"]');
        btn.disabled = true;
        const res = await addItemPost(itemId, type, getCurrentUser(), {
            title: f.title.value,
            content: f.content.value,
            secret: !!f.secret?.checked,
            score: f.score?.value,
        });
        btn.disabled = false;
        if (res.success) navigate(itemRoute(itemId), { replace: true });
        else alert(res.error);
    }));

    page.querySelectorAll('[data-item-del]').forEach(b => b.addEventListener('click', async () => {
        if (!confirm('삭제할까요?')) return;
        const id = b.getAttribute('data-item-del');
        const [r, q] = await Promise.all([getItemPosts(itemId, 'review'), getItemPosts(itemId, 'qa')]);
        const post = [...r, ...q].find(p => p.id === id);
        if (!post) return;
        const user = getCurrentUser();
        const res = isAdmin(user) && user.uid !== post.uid ? await deleteItemPostAsAdmin(post) : await deleteItemPost(post, user);
        if (res.success) navigate(itemRoute(itemId), { replace: true });
        else alert(res.error);
    }));

    // 관리자 답변
    page.querySelectorAll('[data-item-answer]').forEach(f => f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = f.getAttribute('data-item-answer');
        const post = (await getItemPosts(itemId, 'qa')).find(p => p.id === id);
        if (!post) return;
        const btn = f.querySelector('button');
        btn.disabled = true;
        const res = await answerItemQa(post, f.answer.value);
        btn.disabled = false;
        if (res.success) navigate(itemRoute(itemId), { replace: true });
        else alert(res.error);
    }));

    // 내 비밀 문의(관리자는 모든 비밀 문의)는 펼칠 때 본문을 불러온다
    page.querySelectorAll('[data-item-secret]').forEach(box => {
        box.closest('details')?.addEventListener('toggle', async function onToggle(ev) {
            if (!ev.target.open) return;
            ev.target.removeEventListener('toggle', onToggle);
            const id = box.getAttribute('data-item-secret');
            const post = (await getItemPosts(itemId, 'qa')).find(p => p.id === id);
            const secret = post ? await loadItemSecret(post, getCurrentUser()) : null;
            if (!secret) return;
            box.querySelector('.bd-secret-msg').outerHTML = `<p><strong>Q.</strong> ${textToHtml(secret.content)}</p>`
                + (secret.answer ? `<p class="sh-qa-answer"><strong>A.</strong> ${textToHtml(secret.answer)}</p>` : '');
            const ta = box.querySelector('[data-item-answer] textarea');
            if (ta && secret.answer) ta.value = secret.answer;
        });
    });
}

// --------------------------------------------------------------------------
// 장바구니
// --------------------------------------------------------------------------
export async function renderCartPage() {
    const priced = await priceCart(getCart());
    const has = priced.lines.length > 0;
    return `
        <div class="board-container sh-cart-page">
            <div class="bd-head">
                ${breadcrumb([{ label: '장바구니' }])}
                <h2 class="bd-title">장바구니</h2>
            </div>
            ${has ? `
                <ul class="sh-cart">
                    ${priced.lines.map(l => `
                        <li class="sh-cart-line${l.problem ? ' sh-cart-problem' : ''}" data-key="${escapeHtml(l.key)}">
                            <a href="#${escapeHtml(itemRoute(l.itemId))}" data-route="${escapeHtml(itemRoute(l.itemId))}" class="sh-cart-img">
                                ${l.image ? `<img src="${escapeHtml(l.image)}" alt="" loading="lazy">` : ''}
                            </a>
                            <div class="sh-cart-info">
                                <a href="#${escapeHtml(itemRoute(l.itemId))}" data-route="${escapeHtml(itemRoute(l.itemId))}" class="sh-cart-name">${escapeHtml(l.name)}</a>
                                ${l.optionText ? `<p class="sh-cart-opt">${escapeHtml(l.optionText)}</p>` : ''}
                                ${l.problem ? `<p class="sh-cart-warn">${escapeHtml(l.problem)}</p>` : ''}
                                <div class="sh-cart-row">
                                    <span class="sh-qty-box">
                                        <button type="button" data-cart-qty="-1" aria-label="수량 줄이기">−</button>
                                        <input type="number" value="${l.qty}" min="1" max="99" inputmode="numeric" data-cart-input aria-label="수량">
                                        <button type="button" data-cart-qty="1" aria-label="수량 늘리기">+</button>
                                    </span>
                                    <strong>${formatWon(l.lineTotal)}</strong>
                                </div>
                            </div>
                            <button type="button" class="sh-cart-del" data-cart-del aria-label="삭제">✕</button>
                        </li>`).join('')}
                </ul>
                <dl class="sh-sum">
                    <dt>상품금액</dt><dd>${formatWon(priced.subtotal)}</dd>
                    <dt>배송비</dt><dd>${priced.shipping ? formatWon(priced.shipping) : '무료'}</dd>
                    <dt class="sh-sum-total">결제예정금액</dt><dd class="sh-sum-total">${formatWon(priced.total)}</dd>
                </dl>
                <p class="sh-note">배송비: 주문금액 20,000원 이하 2,500원 · 20,000~40,000원 2,000원 · 40,000원 이상 무료</p>
                <div class="bd-view-actions">
                    <a href="#product_10" data-route="product_10" class="bd-btn">쇼핑 계속하기</a>
                    <a href="#order" data-route="order" class="btn-board-primary${priced.lines.some(l => l.problem) ? ' is-disabled' : ''}">주문하기</a>
                </div>
                ${priced.lines.some(l => l.problem) ? '<p class="sh-cart-warn bd-center">구매할 수 없는 상품을 삭제한 뒤 주문해 주세요.</p>' : ''}
            ` : `
                <p class="bd-empty">장바구니가 비어 있습니다.</p>
                <p class="bd-center"><a href="#product_10" data-route="product_10" class="btn-board-primary">상품 보러 가기</a></p>
            `}
            ${renderGuestOrderLinks()}
        </div>`;
}

function renderGuestOrderLinks() {
    const list = getRememberedOrders();
    if (!list.length) return '';
    return `
        <section class="sh-section">
            <h3 class="bd-section-title">이 기기에서 한 주문</h3>
            <ul class="sh-notes">${list.map(o => {
                const r = escapeHtml(buildRoute('order_view', { id: o.id }));
                return `<li><a href="#${r}" data-route="${r}">주문번호 ${escapeHtml(o.no)}</a></li>`;
            }).join('')}</ul>
        </section>`;
}

export function attachCartEvents(root, navigate) {
    const page = root.querySelector('.sh-cart-page');
    if (!page) return;
    const refresh = () => navigate('cart', { replace: true });
    page.querySelectorAll('.sh-cart-line').forEach(line => {
        const key = line.getAttribute('data-key');
        const input = line.querySelector('[data-cart-input]');
        line.querySelectorAll('[data-cart-qty]').forEach(b => b.addEventListener('click', () => {
            setCartQty(key, (parseInt(input.value, 10) || 1) + Number(b.getAttribute('data-cart-qty')));
            refresh();
        }));
        input.addEventListener('change', () => { setCartQty(key, input.value); refresh(); });
        line.querySelector('[data-cart-del]').addEventListener('click', () => { removeFromCart(key); refresh(); });
    });
    page.querySelector('.is-disabled')?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        alert('구매할 수 없는 상품을 먼저 삭제해 주세요.');
    }, true);
}

// --------------------------------------------------------------------------
// 주문서 (무통장입금)
// --------------------------------------------------------------------------
function bankInfo() {
    if (!SHOP_CONFIG.bankAccounts.length) {
        return `<p class="sh-note">입금하실 계좌는 주문 접수 후 문자로 안내해 드립니다. (문의 ${escapeHtml(SHOP_CONFIG.contactPhone)})</p>`;
    }
    return `<ul class="sh-notes">${SHOP_CONFIG.bankAccounts.map(a =>
        `<li>${escapeHtml(a.bank)} ${escapeHtml(a.number)} (예금주 ${escapeHtml(a.holder)})</li>`).join('')}</ul>`;
}

export async function renderOrderPage() {
    const priced = await priceCart(getCart());
    if (!priced.lines.length) {
        return `<div class="board-container"><p class="bd-empty">주문할 상품이 없습니다.</p>
            <p class="bd-center"><a href="#product_10" data-route="product_10" class="btn-board-primary">상품 보러 가기</a></p></div>`;
    }
    if (priced.lines.some(l => l.problem)) {
        return `<div class="board-container"><p class="bd-empty">구매할 수 없는 상품이 장바구니에 있습니다.</p>
            <p class="bd-center"><a href="#cart" data-route="cart" class="btn-board-primary">장바구니 확인</a></p></div>`;
    }
    const user = getCurrentUser();
    return `
        <div class="board-container sh-order-page">
            <div class="bd-head">
                ${breadcrumb([{ label: '장바구니', route: 'cart' }, { label: '주문서 작성' }])}
                <h2 class="bd-title">주문서 작성</h2>
            </div>
            <section class="sh-section">
                <h3 class="bd-section-title">주문상품</h3>
                <ul class="sh-order-items">
                    ${priced.lines.map(l => `<li><span>${escapeHtml(l.name)}${l.optionText ? ` <small>${escapeHtml(l.optionText)}</small>` : ''} × ${l.qty}</span><strong>${formatWon(l.lineTotal)}</strong></li>`).join('')}
                </ul>
                <dl class="sh-sum">
                    <dt>상품금액</dt><dd>${formatWon(priced.subtotal)}</dd>
                    <dt>배송비</dt><dd>${priced.shipping ? formatWon(priced.shipping) : '무료'}</dd>
                    <dt class="sh-sum-total">결제금액</dt><dd class="sh-sum-total">${formatWon(priced.total)}</dd>
                </dl>
            </section>
            <form class="sh-order-form" data-order-form novalidate>
                <fieldset>
                    <legend class="bd-section-title">주문하시는 분</legend>
                    <label>이름 *<input name="buyerName" autocomplete="name" maxlength="30" required value="${escapeHtml(user?.displayName || '')}"></label>
                    <label>휴대폰 *<input name="buyerPhone" type="tel" autocomplete="tel" maxlength="20" required placeholder="010-0000-0000"></label>
                    <label>이메일<input name="buyerEmail" type="email" autocomplete="email" maxlength="100" value="${escapeHtml(user?.email || '')}"></label>
                </fieldset>
                <fieldset>
                    <legend class="bd-section-title">받으시는 분</legend>
                    <label class="bd-check"><input type="checkbox" data-same-buyer> 주문하시는 분과 같음</label>
                    <label>이름 *<input name="receiverName" maxlength="30" required></label>
                    <label>휴대폰 *<input name="receiverPhone" type="tel" maxlength="20" required></label>
                    <div class="sh-zip">
                        <label>우편번호 *<input name="zip" inputmode="numeric" maxlength="10" required readonly></label>
                        <button type="button" class="bd-btn" data-zip-search>주소 검색</button>
                    </div>
                    <label>주소 *<input name="address1" maxlength="200" required readonly></label>
                    <label>상세주소 *<input name="address2" maxlength="200" required autocomplete="address-line2"></label>
                    <label>배송 메모<input name="memo" maxlength="300" placeholder="부재 시 경비실에 맡겨 주세요"></label>
                    <div class="sh-zip-layer" data-zip-layer hidden></div>
                </fieldset>
                <fieldset>
                    <legend class="bd-section-title">결제 방법</legend>
                    <label class="bd-check"><input type="radio" name="payMethod" value="bank" checked> 무통장입금</label>
                    ${bankInfo()}
                    <label>입금자명<input name="depositor" maxlength="30" placeholder="주문자와 다를 때만 입력"></label>
                    <p class="sh-note">신용카드·네이버페이 결제는 준비 중입니다. 입금 확인 후 상품을 보내 드립니다.</p>
                </fieldset>
                <label class="bd-check sh-agree"><input type="checkbox" name="agree" required> 주문 내용을 확인했으며 <a href="#privacy" data-route="privacy">개인정보 처리방침</a>에 따른 정보 수집·이용에 동의합니다.</label>
                <p class="sh-buy-msg" role="alert" data-order-msg></p>
                <button type="submit" class="btn-board-primary sh-order-submit">${formatWon(priced.total)} 주문하기</button>
            </form>
        </div>`;
}

let postcodeScript = null;
function loadPostcode() {
    if (window.daum?.Postcode) return Promise.resolve();
    if (!postcodeScript) {
        postcodeScript = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
            s.onload = resolve;
            s.onerror = () => { postcodeScript = null; reject(new Error('postcode')); };
            document.head.appendChild(s);
        });
    }
    return postcodeScript;
}

export function attachOrderEvents(root, navigate) {
    const form = root.querySelector('[data-order-form]');
    if (!form) return;
    const msg = form.querySelector('[data-order-msg]');

    form.querySelector('[data-same-buyer]')?.addEventListener('change', (e) => {
        if (!e.target.checked) return;
        form.receiverName.value = form.buyerName.value;
        form.receiverPhone.value = form.buyerPhone.value;
    });

    // 우편번호 검색 (다음 우편번호 서비스, 화면 안에 펼침)
    form.querySelector('[data-zip-search]')?.addEventListener('click', async () => {
        const layer = form.querySelector('[data-zip-layer]');
        try {
            await loadPostcode();
        } catch {
            form.zip.readOnly = false;
            form.address1.readOnly = false;
            msg.textContent = '주소 검색을 불러오지 못했습니다. 우편번호와 주소를 직접 입력해 주세요.';
            return;
        }
        layer.hidden = false;
        layer.innerHTML = '<button type="button" class="bd-link-btn sh-zip-close">닫기</button>';
        layer.querySelector('.sh-zip-close').addEventListener('click', () => { layer.hidden = true; });
        new window.daum.Postcode({
            oncomplete(data) {
                form.zip.value = data.zonecode;
                form.address1.value = data.roadAddress || data.jibunAddress;
                layer.hidden = true;
                form.address2.focus();
            },
            width: '100%',
            height: '100%',
        }).embed(layer, { autoClose: true });
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        msg.textContent = '';
        const required = ['buyerName', 'buyerPhone', 'receiverName', 'receiverPhone', 'zip', 'address1', 'address2'];
        const missing = required.find(n => !form[n].value.trim());
        if (missing) {
            msg.textContent = '필수 항목(*)을 모두 입력해 주세요.';
            form[missing].focus();
            return;
        }
        const phoneOk = v => /^[0-9-+() ]{9,20}$/.test(v.trim());
        if (!phoneOk(form.buyerPhone.value) || !phoneOk(form.receiverPhone.value)) {
            msg.textContent = '휴대폰 번호를 확인해 주세요.';
            return;
        }
        if (!form.agree.checked) {
            msg.textContent = '주문 내용 확인 및 개인정보 수집·이용에 동의해 주세요.';
            return;
        }
        const btn = form.querySelector('button[type="submit"]');
        btn.disabled = true;
        const values = Object.fromEntries(new FormData(form).entries());
        const res = await placeOrder(values, getCurrentUser());
        btn.disabled = false;
        if (res.success) navigate(buildRoute('order_view', { id: res.id, done: 1 }));
        else msg.textContent = res.error;
    });
}

// --------------------------------------------------------------------------
// 주문 확인 (주문 완료 직후 / 마이페이지 / 비회원 조회)
// --------------------------------------------------------------------------
export async function renderOrderView(params) {
    const id = params.get('id');
    const order = await getOrder(id);
    if (!order) {
        return `<div class="board-container"><p class="bd-empty">주문 정보를 찾을 수 없습니다.</p>
            <p class="bd-center"><a href="#home" data-route="home" class="bd-btn">홈으로</a></p></div>`;
    }
    const done = params.get('done') === '1';
    const r = order.receiver || {};
    return `
        <div class="board-container sh-order-view">
            <div class="bd-head">
                ${breadcrumb([{ label: done ? '주문 완료' : '주문 상세' }])}
                <h2 class="bd-title">${done ? '주문이 접수되었습니다' : '주문 상세'}</h2>
            </div>
            <section class="sh-section sh-order-box">
                <p>주문번호 <strong>${escapeHtml(order.orderNo)}</strong> · ${escapeHtml(order.date)}</p>
                <p>주문상태 <strong class="sh-status">${escapeHtml(order.status)}</strong></p>
                ${order.trackingNo ? `<p>송장번호 <strong>${escapeHtml(order.trackingNo)}</strong></p>` : ''}
                ${order.status === '입금대기' ? `
                    <p>결제금액 <strong>${formatWon(order.total)}</strong>을 입금해 주시면 확인 후 발송해 드립니다.</p>
                    ${bankInfo()}` : ''}
                ${done && !order.uid ? `<p class="sh-note">비회원 주문입니다. 이 페이지 주소를 보관하시면 나중에 주문 상태를 다시 확인할 수 있습니다.</p>` : ''}
            </section>
            <section class="sh-section">
                <h3 class="bd-section-title">주문상품</h3>
                <ul class="sh-order-items">
                    ${(order.items || []).map(l => `<li><span>${escapeHtml(l.name)}${l.option ? ` <small>${escapeHtml(l.option)}</small>` : ''} × ${l.qty}</span><strong>${formatWon(l.unitPrice * l.qty)}</strong></li>`).join('')}
                </ul>
                <dl class="sh-sum">
                    <dt>상품금액</dt><dd>${formatWon(order.subtotal)}</dd>
                    <dt>배송비</dt><dd>${order.shipping ? formatWon(order.shipping) : '무료'}</dd>
                    <dt class="sh-sum-total">결제금액</dt><dd class="sh-sum-total">${formatWon(order.total)}</dd>
                </dl>
            </section>
            <section class="sh-section">
                <h3 class="bd-section-title">배송지</h3>
                <p>${escapeHtml(r.name)} · ${escapeHtml(r.phone)}</p>
                <p>(${escapeHtml(r.zip)}) ${escapeHtml(r.address1)} ${escapeHtml(r.address2)}</p>
                ${r.memo ? `<p class="sh-note">${escapeHtml(r.memo)}</p>` : ''}
            </section>
            <div class="bd-view-actions">
                <a href="#home" data-route="home" class="bd-btn">홈으로</a>
                ${order.uid ? '<a href="#mypage" data-route="mypage" class="btn-board-primary">마이페이지</a>' : ''}
            </div>
        </div>`;
}

