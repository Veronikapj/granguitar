/* ==========================================================================
   GRAN GUITAR - Main Web Application Entry Point (Router & Standalone Item Page)
   ========================================================================== */

import { initHeader } from './components/header.js?v=71';
import { initPopups, initAuthModal } from './components/modals.js?v=71';
import { 
    renderHome, 
    renderAboutCompany, 
    renderAboutLuthier, 
    renderAboutLocation, 
    renderCommunityFaq, 
    renderMyPage,
    attachPageEvents 
} from './components/pages.js?v=71';
import { cartCount, onCartChange } from './shop.js?v=71';
import {
    renderProductList,
    renderItemPage,
    attachItemEvents,
    renderCartPage,
    attachCartEvents,
    renderOrderPage,
    attachOrderEvents,
    renderOrderView,
} from './components/shop.js?v=71';
import { renderSearchPage, attachSearchEvents } from './components/search.js?v=71';
import { renderAdminPage, attachAdminEvents } from './components/admin.js?v=71';
import { initAuth } from './auth.js?v=71';
import { BOARDS, ROUTE_TO_BOARD } from './boards.js?v=71';
import { renderBoardList, renderBoardPost, renderBoardWrite, attachBoardEvents } from './components/board.js?v=71';
import { renderTermsPage } from './components/terms.js?v=71';
import { parseRoute } from './utils.js?v=71';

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
        initAuthModal();
        let lastUid;
        initAuth((user) => {
            this.updateCartBadge();
            // 로그인 상태에 따라 내용이 달라지는 화면은 다시 그린다
            const uid = user?.uid || null;
            if (lastUid !== undefined && uid !== lastUid) {
                const name = parseRoute(this.currentRoute).name;
                if (['mypage', 'post', 'write', 'order', 'order_view', 'admin', 'cart'].includes(name) || ROUTE_TO_BOARD[name] || name.startsWith('item_')) {
                    this.navigate(this.currentRoute, false);
                }
            }
            lastUid = uid;
        });
        this.updateCartBadge();
        onCartChange(() => this.updateCartBadge());
        // 다른 탭에서 장바구니를 바꾼 경우
        window.addEventListener('storage', (e) => { if (e.key === 'gg_cart_v2') this.updateCartBadge(); });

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
            'product_10', 'product_20', 'product_30', 'product_40', 'product_45', 'product_50',
            'community_faq', 'mypage', 'privacy', 'provision', 'post', 'write',
            'cart', 'order', 'order_view', 'search', 'admin'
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
        let shopEvents = null;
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
                html = await renderBoardWrite(b, params);
                boardContext = { board: b };
            }
            navRoute = BOARDS[b]?.route || 'home';
        } else if (name.startsWith('item_')) {
            html = await renderItemPage(name.slice('item_'.length));
            shopEvents = attachItemEvents;
            navRoute = 'product_10';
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
                case 'product_45':
                case 'product_50':
                    html = await renderProductList(name.slice('product_'.length), params);
                    break;
                case 'cart':
                    html = await renderCartPage();
                    shopEvents = attachCartEvents;
                    break;
                case 'order':
                    html = await renderOrderPage();
                    shopEvents = attachOrderEvents;
                    navRoute = 'cart';
                    break;
                case 'order_view':
                    html = await renderOrderView(params);
                    break;
                case 'admin':
                    html = await renderAdminPage(params);
                    shopEvents = attachAdminEvents;
                    break;
                case 'search':
                    html = await renderSearchPage(params);
                    shopEvents = attachSearchEvents;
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
            const go = (r, opts = {}) => {
                this.navigate(r, opts.replace ? 'replace' : true);
                if (!opts.replace) window.scrollTo({ top: 0, behavior: 'smooth' });
            };
            if (boardContext) attachBoardEvents(this.appContent, go, boardContext);
            if (shopEvents) shopEvents(this.appContent, go);
            if (window.updateActiveNav) {
                window.updateActiveNav(navRoute);
            }
        }
    }

    updateCartBadge() {
        const badge = document.getElementById('cart-count');
        if (badge) badge.textContent = String(cartCount());
    }

    handleSearch(query) {
        const q = String(query || '').trim();
        if (q) this.navigate(`search?q=${encodeURIComponent(q)}`);
    }
}

// App Initialization
document.addEventListener('DOMContentLoaded', () => {
    const app = new GranGuitarApp();
    app.init();
});
