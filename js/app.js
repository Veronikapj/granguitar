/* ==========================================================================
   GRAN GUITAR - Main Web Application Entry Point (Router & Standalone Item Page)
   ========================================================================== */

import { initHeader } from './components/header.js?v=70';
import { 
    initPopups, 
    updateCartBadge, 
    renderCartModal, 
    initAuthModal
} from './components/modals.js?v=70';
import { 
    renderHome, 
    renderAboutCompany, 
    renderAboutLuthier, 
    renderAboutLocation, 
    renderProductCategory, 
    renderItemDetail,
    renderCommunityFaq, 
    renderMyPage,
    attachPageEvents 
} from './components/pages.js?v=70';
import { productsData } from './data.js?v=70';
import { initAuth } from './auth.js?v=70';
import { BOARDS, ROUTE_TO_BOARD } from './boards.js?v=70';
import { renderBoardList, renderBoardPost, renderBoardWrite, attachBoardEvents } from './components/board.js?v=70';
import { renderTermsPage } from './components/terms.js?v=70';
import { parseRoute } from './utils.js?v=70';

class GranGuitarApp {
    constructor() {
        this.appContent = document.getElementById('app-content');
        this.currentRoute = 'home';
        window.app = this;
    }

    init() {
        // 1. Initialize Header & Navigation
        initHeader(
            (route) => this.navigate(route),
            (query) => this.handleSearch(query)
        );

        // 2. Global Event Delegation for Dynamic Nav Links (e.g. product cards)
        document.body.addEventListener('click', (e) => {
            const navTarget = e.target.closest('[data-route]');
            if (navTarget) {
                e.preventDefault();
                const route = navTarget.getAttribute('data-route');
                if (route) {
                    this.navigate(route);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            }
        });

        // 3. Initialize Modals & Popups & Boards & Auth
        initPopups();
        updateCartBadge();
        renderCartModal();
        initAuthModal();
        initAuth();

        // 4. Render initial route from URL hash or fallback to home
        const initialHash = window.location.hash.replace('#', '');
        this.navigate(initialHash || 'home');

        // 5. Handle window hash/popstate
        window.addEventListener('popstate', (e) => {
            const r = (e.state && e.state.route) || window.location.hash.replace('#', '');
            if (r) {
                this.navigate(r, false);
            }
        });
    }

    async navigate(route, pushState = true) {
        if (!route || route.startsWith('tab-')) return;

        const { name, params } = parseRoute(route);
        const staticRoutes = [
            'home', 'about_company', 'about_luthier', 'about_location',
            'product_10', 'product_20', 'product_30', 'product_40', 'product_50',
            'community_faq', 'mypage', 'privacy', 'provision', 'post', 'write'
        ];
        const board = ROUTE_TO_BOARD[name];
        if (!board && !name.startsWith('item_') && !staticRoutes.includes(name)) {
            return;
        }

        this.currentRoute = route;
        if (pushState === 'replace') {
            history.replaceState({ route }, '', `#${route}`);
        } else if (pushState) {
            history.pushState({ route }, '', `#${route}`);
        }

        let html = '';
        let boardContext = null;
        let navRoute = name;

        if (board) {
            html = await renderBoardList(board, params);
            boardContext = {};
        } else if (name === 'post' || name === 'write') {
            const b = params.get('b');
            if (!BOARDS[b]) {
                html = renderHome();
            } else if (name === 'post') {
                html = await renderBoardPost(b, params.get('id'));
                boardContext = { board: b, postId: params.get('id') };
            } else {
                html = renderBoardWrite(b);
                boardContext = { board: b };
            }
            navRoute = BOARDS[b]?.route || 'home';
        } else if (name.startsWith('item_')) {
            html = renderItemDetail(name.replace('item_', ''));
        } else {
            switch (name) {
                case 'home': html = renderHome(); break;
                case 'about_company': html = renderAboutCompany(); break;
                case 'about_luthier': html = renderAboutLuthier(); break;
                case 'about_location': html = renderAboutLocation(); break;
                case 'product_10':
                case 'product_20':
                case 'product_30':
                case 'product_40':
                case 'product_50':
                    html = renderProductCategory(name.replace('product_', ''));
                    break;
                case 'community_faq': html = renderCommunityFaq(); break;
                case 'mypage': html = await renderMyPage(); break;
                case 'privacy':
                case 'provision':
                    html = await renderTermsPage(name);
                    break;
                default: html = renderHome(); break;
            }
        }

        // 느린 렌더 도중 다른 곳으로 이동했다면 늦게 끝난 화면은 버린다.
        if (this.currentRoute !== route) return;

        if (this.appContent) {
            this.appContent.innerHTML = html;
            attachPageEvents();
            if (boardContext) {
                attachBoardEvents(this.appContent, (r, opts = {}) => {
                    this.navigate(r, opts.replace ? 'replace' : true);
                    if (!opts.replace) window.scrollTo({ top: 0, behavior: 'smooth' });
                }, boardContext);
            }
            if (window.updateActiveNav) {
                window.updateActiveNav(navRoute);
            }
        }
    }

    handleSearch(query) {
        const lowerQ = query.toLowerCase();
        const results = productsData.filter(p => 
            p.name.toLowerCase().includes(lowerQ) ||
            p.topWood.toLowerCase().includes(lowerQ) ||
            p.description.toLowerCase().includes(lowerQ)
        );

        if (this.appContent) {
            let html = `
                <div class="section">
                    <div class="section-header">
                        <span class="section-subtitle">SEARCH RESULTS</span>
                        <h2 class="section-title">'${query}' 검색 결과 (${results.length}건)</h2>
                    </div>
                    ${results.length === 0 ? `
                        <div style="text-align: center; padding: 4rem; color: var(--text-muted);">
                            <p>입력하신 검색어와 일치하는 기타 및 상품을 찾을 수 없습니다.</p>
                            <button class="btn-primary nav-link" data-route="product_10" style="margin-top: 1rem;">전체 기타 라인업 보기</button>
                        </div>
                    ` : `
                        <div class="product-grid">
                            ${results.map(p => `
                                <div class="product-card">
                                    <div class="product-img-wrap nav-link" data-route="item_${p.id}" style="cursor:pointer;">
                                        <span class="badge-cat">${p.categoryName}</span>
                                        <img src="${p.image}" alt="${p.name}">
                                    </div>
                                    <div class="product-info">
                                        <h3 class="product-title nav-link" data-route="item_${p.id}" style="cursor:pointer;">${p.name}</h3>
                                        <p class="product-specs-summary">${p.topWood.split('(')[0]}</p>
                                        <div class="product-bottom">
                                            <span class="product-price">${p.priceFormatted}</span>
                                            <button class="btn-detail nav-link" data-route="item_${p.id}">상세보기</button>
                                        </div>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    `}
                </div>
            `;
            this.appContent.innerHTML = html;
            attachPageEvents();
        }
    }
}

// App Initialization
document.addEventListener('DOMContentLoaded', () => {
    const app = new GranGuitarApp();
    app.init();
});
