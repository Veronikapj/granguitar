/* ==========================================================================
   GRAN GUITAR - 관리자 페이지 (#admin)
   주문 관리(입금 확인·배송) / 상품문의 답변 현황
   ========================================================================== */

import { getCurrentUser } from '../auth.js?v=71';
import { isAdmin, listOrders, updateOrder, ORDER_STATUSES, listNewItemQa } from '../admin.js?v=71';
import { loadCatalog, formatWon } from '../shop.js?v=71';
import { escapeHtml, buildRoute } from '../utils.js?v=71';

function denied() {
    return `<div class="board-container"><p class="bd-empty">관리자만 볼 수 있는 페이지입니다.</p>
        <p class="bd-center"><a href="#home" data-route="home" class="bd-btn">홈으로</a></p></div>`;
}

function tabs(active) {
    const t = [['orders', '주문 관리'], ['qa', '상품문의']];
    return `<nav class="bd-subnav" aria-label="관리 메뉴">${t.map(([k, l]) => {
        const r = escapeHtml(buildRoute('admin', { tab: k === 'orders' ? '' : k }));
        return `<a href="#${r}" data-route="${r}" class="bd-subnav-link${k === active ? ' active' : ''}"${k === active ? ' aria-current="page"' : ''}>${l}</a>`;
    }).join('')}</nav>`;
}

function renderOrderCard(o) {
    const b = o.buyer || {};
    const r = o.receiver || {};
    const view = escapeHtml(buildRoute('order_view', { id: o.id }));
    return `
        <li class="ad-order">
            <details>
                <summary>
                    <span class="ad-status ad-status-${ORDER_STATUSES.indexOf(o.status)}">${escapeHtml(o.status)}</span>
                    <strong>${escapeHtml(o.orderNo)}</strong>
                    <span>${escapeHtml(b.name || '')}${o.uid ? '' : ' (비회원)'}</span>
                    <span class="ad-amount">${formatWon(o.total)}</span>
                    <span class="ad-date">${escapeHtml(o.date || '')}</span>
                </summary>
                <div class="ad-order-body">
                    <ul class="sh-order-items">
                        ${(o.items || []).map(l => `<li><span>${escapeHtml(l.name)}${l.option ? ` <small>${escapeHtml(l.option)}</small>` : ''} × ${l.qty}</span><strong>${formatWon(l.unitPrice * l.qty)}</strong></li>`).join('')}
                    </ul>
                    <p class="ad-line">상품 ${formatWon(o.subtotal)} + 배송비 ${formatWon(o.shipping)} = <strong>${formatWon(o.total)}</strong></p>
                    <dl class="ad-dl">
                        <dt>주문자</dt><dd>${escapeHtml(b.name)} · <a href="tel:${escapeHtml(b.phone)}">${escapeHtml(b.phone)}</a>${b.email ? ` · ${escapeHtml(b.email)}` : ''}</dd>
                        <dt>입금자명</dt><dd>${escapeHtml(o.depositor || b.name || '')}</dd>
                        <dt>받는 분</dt><dd>${escapeHtml(r.name)} · <a href="tel:${escapeHtml(r.phone)}">${escapeHtml(r.phone)}</a></dd>
                        <dt>배송지</dt><dd>(${escapeHtml(r.zip)}) ${escapeHtml(r.address1)} ${escapeHtml(r.address2)}</dd>
                        ${r.memo ? `<dt>배송 메모</dt><dd>${escapeHtml(r.memo)}</dd>` : ''}
                    </dl>
                    <form class="ad-order-form" data-order-id="${escapeHtml(o.id)}">
                        <label>주문 상태
                            <select name="status">${ORDER_STATUSES.map(s => `<option${s === o.status ? ' selected' : ''}>${s}</option>`).join('')}</select>
                        </label>
                        <label>송장번호<input name="trackingNo" maxlength="50" value="${escapeHtml(o.trackingNo || '')}" placeholder="배송중으로 바꿀 때 입력"></label>
                        <label>관리자 메모 (고객에게는 보이지 않음)<textarea name="adminMemo" rows="2" maxlength="500">${escapeHtml(o.adminMemo || '')}</textarea></label>
                        <div class="ad-actions">
                            <a href="#${view}" data-route="${view}" class="bd-btn">고객 화면 보기</a>
                            <button type="submit" class="btn-board-primary">저장</button>
                        </div>
                    </form>
                </div>
            </details>
        </li>`;
}

async function renderOrders(params) {
    const orders = await listOrders();
    if (orders === null) return '<p class="bd-empty">주문을 불러오지 못했습니다. 관리자 권한(보안 규칙)을 확인해 주세요.</p>';
    const filter = ORDER_STATUSES.includes(params.get('status')) ? params.get('status') : '';
    const count = s => orders.filter(o => o.status === s).length;
    const shown = filter ? orders.filter(o => o.status === filter) : orders;
    const chip = (s, label, n) => {
        const r = escapeHtml(buildRoute('admin', { status: s }));
        return `<a href="#${r}" data-route="${r}" class="sh-chip${filter === s ? ' active' : ''}">${label} (${n})</a>`;
    };
    return `
        <div class="sh-chips">
            ${chip('', '전체', orders.length)}
            ${ORDER_STATUSES.map(s => chip(s, s, count(s))).join('')}
        </div>
        ${shown.length ? `<ul class="ad-orders">${shown.map(renderOrderCard).join('')}</ul>` : '<p class="bd-empty">주문이 없습니다.</p>'}`;
}

async function renderQaList() {
    const [list, catalog] = await Promise.all([listNewItemQa(), loadCatalog().catch(() => ({ items: {} }))]);
    if (!list.length) return '<p class="bd-empty">새로 들어온 상품문의가 없습니다.</p>';
    const waiting = list.filter(q => !(q.answer || q.answered));
    const row = q => {
        const r = escapeHtml(`item_${q.itemId}`);
        const done = q.answer || q.answered;
        return `<li>
            <span class="sh-qa-status${done ? ' done' : ''}">${done ? '답변완료' : '답변대기'}</span>
            <a href="#${r}" data-route="${r}">${q.secret ? '🔒 ' : ''}${escapeHtml(q.title)}</a>
            <span class="sr-meta">${escapeHtml(catalog.items[q.itemId]?.name || q.itemId)} · ${escapeHtml(q.author)} · ${escapeHtml(q.date)}</span>
        </li>`;
    };
    return `
        <p class="bd-total">답변대기 <strong>${waiting.length}</strong>건 / 전체 ${list.length}건 · 상품 페이지의 상품문의에서 답변을 달 수 있습니다.</p>
        <ul class="sr-list ad-qa">${[...waiting, ...list.filter(q => !waiting.includes(q))].map(row).join('')}</ul>`;
}

export async function renderAdminPage(params) {
    if (!isAdmin(getCurrentUser())) return denied();
    const tab = params.get('tab') === 'qa' ? 'qa' : 'orders';
    return `
        <div class="board-container ad-page">
            <div class="bd-head">
                <div class="board-breadcrumb"><a href="#home" data-route="home">홈</a> &gt; <strong>관리자</strong></div>
                <h2 class="bd-title">관리자</h2>
            </div>
            ${tabs(tab)}
            ${tab === 'qa' ? await renderQaList() : await renderOrders(params)}
        </div>`;
}

export function attachAdminEvents(root, navigate) {
    root.querySelectorAll('.ad-order-form').forEach(f => f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = f.querySelector('button[type="submit"]');
        btn.disabled = true;
        const res = await updateOrder(f.getAttribute('data-order-id'), {
            status: f.status.value,
            trackingNo: f.trackingNo.value,
            adminMemo: f.adminMemo.value,
        });
        btn.disabled = false;
        if (res.success) {
            btn.textContent = '저장됨';
            setTimeout(() => { btn.textContent = '저장'; }, 1500);
            const summary = f.closest('details')?.querySelector('.ad-status');
            if (summary) {
                summary.textContent = f.status.value;
                summary.className = `ad-status ad-status-${ORDER_STATUSES.indexOf(f.status.value)}`;
            }
        } else {
            alert(res.error);
        }
    }));
}
