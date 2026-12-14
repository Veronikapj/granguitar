/* ==========================================================================
   GRAN GUITAR - Page Renderer (Original Assets & Full Detail Gallery Images)
   ========================================================================== */

import { faqList } from '../data.js?v=71';
import { openModal } from './modals.js?v=71';
import { loadCatalog, getMyOrders, cartCount, formatWon } from '../shop.js?v=71';
import { getMyPosts, BOARDS } from '../boards.js?v=71';
import { renderGroupNav, renderQnaTabs } from './board.js?v=71';
import { escapeHtml, buildRoute } from '../utils.js?v=71';
import { getCurrentUser, getUserProfile, updateUserProfile, resetPassword } from '../auth.js?v=71';

export function renderHome() {
    return `
        <!-- Hero Carousel (Original Site Banners 100% 1:1) -->
        <section class="hero-carousel" id="hero-slider">
            <div class="hero-slide active" style="background-image: url('images/local_assets/banner_1.jpg');">
                <img src="images/local_assets/banner_1_2.jpg" alt="그랑기타 대표 메인 배너 1" class="hero-banner-img">
            </div>
            <div class="hero-slide" style="background-image: url('images/local_assets/banner_2.jpg');">
                <img src="images/local_assets/banner_2_2.jpg" alt="그랑기타 대표 메인 배너 2" class="hero-banner-img">
            </div>
            <div class="hero-slide" style="background-image: url('images/local_assets/banner_3.jpg');">
                <img src="images/local_assets/banner_3_2.jpg" alt="그랑기타 대표 메인 배너 3" class="hero-banner-img">
            </div>

            <!-- Slide Navigation Controls -->
            <button class="hero-nav-btn hero-prev-btn" id="hero-prev" aria-label="이전 배너">◀</button>
            <button class="hero-nav-btn hero-next-btn" id="hero-next" aria-label="다음 배너">▶</button>

            <!-- Indicators -->
            <div class="hero-dots">
                <span class="hero-dot active" data-slide="0"></span>
                <span class="hero-dot" data-slide="1"></span>
                <span class="hero-dot" data-slide="2"></span>
            </div>
        </section>

        <!-- Main Section 1: Original Main Banners & YouTube Video -->
        <section class="section">
            <div class="section-header">
                <span class="section-subtitle">GRAN GUITAR SHOWCASE</span>
                <h2 class="section-title">그랑기타 브랜드 파트너십 & 연주 시연</h2>
            </div>
            
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.5rem; margin-bottom: 2rem;">
                <a href="http://gran.mv-web.co.kr/shop" target="_blank" rel="noopener" style="display:block; height:320px; border-radius: var(--radius-md); overflow:hidden; border:1px solid var(--border-gold); box-shadow: 0 4px 15px rgba(0,0,0,0.04); transition: transform 0.3s ease;">
                    <img src="images/local_assets/mainBanner_1.jpg" alt="그랑기타 수제 쇼핑몰" style="width:100%; height:100%; object-fit:cover; object-position:center; display:block;">
                </a>
                <div style="height:320px; border-radius: var(--radius-md); overflow:hidden; border:1px solid var(--border-gold); box-shadow: 0 4px 15px rgba(0,0,0,0.04);">
                    <img src="images/local_assets/mainBanner_2.jpg" alt="그랑기타 제작 공방 스튜디오" style="width:100%; height:100%; object-fit:cover; object-position:center; display:block;">
                </div>
            </div>

            <div class="video-feature-box">
                <div class="video-frame-container">
                    <iframe src="https://www.youtube.com/embed/4dTEE070KKo" title="그랑기타 연주 시연" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
                </div>
                <div style="display: flex; flex-direction: column; gap: 1rem; height: 100%;">
                    <div style="border-radius: var(--radius-md); overflow:hidden; border:1px solid var(--border-gold); flex:1; min-height: 140px;">
                        <img src="images/local_assets/mainBanner_4.jpg" alt="그랑기타 제작 철학" style="width:100%; height:100%; object-fit:cover; object-position:center; display:block;">
                    </div>
                    <div style="border-radius: var(--radius-md); overflow:hidden; border:1px solid var(--border-gold); flex:1; min-height: 140px;">
                        <img src="images/local_assets/mainBanner_5.jpg" alt="그랑기타 시연 현장" style="width:100%; height:100%; object-fit:cover; object-position:center; display:block;">
                    </div>
                </div>
            </div>
        </section>

        <!-- Main Section 2: Recommended Products Grid -->
        <section class="section">
            <div class="section-header">
                <span class="section-subtitle">FEATURED INSTRUMENTS</span>
                <h2 class="section-title">그랑기타 대표 추천 라인업</h2>
            </div>
            <ul class="sh-grid" data-home-products aria-busy="true"></ul>
            </div>
        </section>

        <!-- Main Section 3: Partners Section (Original Site Partner Images 1:1) -->
        <section class="section">
            <div class="section-header">
                <span class="section-subtitle">PARTNERS & COMMUNITY</span>
                <h2 class="section-title">그랑기타 파트너</h2>
            </div>
            <div class="partners-grid">
                <a href="http://cafe.naver.com/fallinguitar" target="_blank" rel="noopener" class="partner-card" style="padding:0; overflow:hidden; border: 1px solid var(--border-gold);">
                    <img src="images/local_assets/mainBanner_6.jpg" alt="폴링기타 네이버 카페" style="width:100%; height:auto; display:block;">
                </a>
                <a href="http://www.facebook.com/GranGuitarEnsemble" target="_blank" rel="noopener" class="partner-card" style="padding:0; overflow:hidden; border: 1px solid var(--border-gold);">
                    <img src="images/local_assets/mainBanner_7.jpg" alt="그랑기타 앙상블 페이스북" style="width:100%; height:auto; display:block;">
                </a>
                <a href="http://www.gopherwood.co.kr/" target="_blank" rel="noopener" class="partner-card" style="padding:0; overflow:hidden; border: 1px solid var(--border-gold);">
                    <img src="images/local_assets/mainBanner_8.jpg" alt="고퍼우드 음향 파트너" style="width:100%; height:auto; display:block;">
                </a>
            </div>
        </section>
    `;
}

// 1. ABOUT US Submenu Views
// 1. ABOUT US Submenu Views
export function renderAboutCompany() {
    return `
        <div class="section">
            <div class="section-header">
                <span class="section-subtitle">ABOUT US</span>
                <h2 class="section-title">회사소개</h2>
            </div>
            <div style="background: var(--bg-surface); border: 1px solid var(--border-gold); padding: 2rem; border-radius: var(--radius-lg); text-align: center;">
                <div style="display: flex; flex-direction: column; gap: 1.5rem; align-items: center;">
                    <img src="images/local_assets/about_con01.jpg" alt="그랑기타 회사소개 1" style="max-width: 100%; height: auto; border-radius: var(--radius-md); border: 1px solid var(--border-light);">
                    <img src="images/local_assets/about_con02.jpg" alt="그랑기타 회사소개 2" style="max-width: 100%; height: auto; border-radius: var(--radius-md); border: 1px solid var(--border-light);">
                    <img src="images/local_assets/about_con03.jpg" alt="그랑기타 회사소개 3" style="max-width: 100%; height: auto; border-radius: var(--radius-md); border: 1px solid var(--border-light);">
                </div>
            </div>
        </div>
    `;
}

export function renderAboutLuthier() {
    return `
        <div class="section">
            <div class="section-header">
                <span class="section-subtitle">MASTER LUTHIER</span>
                <h2 class="section-title">제작자 소개</h2>
            </div>
            <div style="background: var(--bg-surface); border: 1px solid var(--border-gold); padding: 2rem; border-radius: var(--radius-lg); text-align: center;">
                <div style="display: flex; flex-direction: column; gap: 1.5rem; align-items: center;">
                    <img src="images/local_assets/luthier_con01.jpg" alt="제작자 소개 1" style="max-width: 100%; height: auto; border-radius: var(--radius-md); border: 1px solid var(--border-light);">
                    <img src="images/local_assets/luthier_con02.gif" alt="제작자 소개 2" style="max-width: 100%; height: auto; border-radius: var(--radius-md); border: 1px solid var(--border-light);">
                    <img src="images/local_assets/luthier_con03.jpg" alt="제작자 소개 3" style="max-width: 100%; height: auto; border-radius: var(--radius-md); border: 1px solid var(--border-light);">
                    <img src="images/local_assets/luthier_con04.jpg" alt="제작자 소개 4" style="max-width: 100%; height: auto; border-radius: var(--radius-md); border: 1px solid var(--border-light);">
                </div>
            </div>
        </div>
    `;
}

export function renderAboutLocation() {
    return `
        <div class="section">
            <div class="section-header">
                <span class="section-subtitle">LOCATION & SHOWROOM</span>
                <h2 class="section-title">오시는 길</h2>
            </div>
            <div class="loc-wrap">
                <div class="loc-map">
                    <iframe title="그랑기타 위치 지도" src="https://maps.google.com/maps?q=37.495165,127.134768&amp;z=17&amp;hl=ko&amp;output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
                </div>
                <div class="loc-links">
                    <a href="https://map.naver.com/p/search/${encodeURIComponent('서울특별시 송파구 오금로46길 25')}" target="_blank" rel="noopener">네이버 지도</a>
                    <a href="https://map.kakao.com/link/map/${encodeURIComponent('그랑기타')},37.495165,127.134768" target="_blank" rel="noopener">카카오맵</a>
                    <a href="https://www.google.com/maps/search/?api=1&amp;query=37.495165,127.134768" target="_blank" rel="noopener">구글 지도</a>
                </div>
                <div class="loc-info">
                    <p class="loc-info-title">📍 그랑기타 주소 및 대표 연락처</p>
                    <p>• 주소: 서울특별시 송파구 오금로46길 25 일정빌딩 2층 202호</p>
                    <p>• 대표: 황의선</p>
                    <p>• 전화: <a href="tel:02-3446-9286">02-3446-9286</a> (<a href="tel:010-6214-4971">010-6214-4971</a>)</p>
                    <p>• 이메일: <a href="mailto:granguitar@naver.com">granguitar@naver.com</a></p>
                </div>
                <div class="loc-imgs">
                    <img src="images/local_assets/location_con01.gif" alt="오시는길 약도">
                    <img src="images/local_assets/location_con02.gif" alt="오시는길 상세안내 (대중교통·자가용)">
                </div>
            </div>
        </div>
    `;
}

// 3. NEWS Submenu Views
export function renderCommunityFaq() {
    // Expose tab filter globally if not already defined
    if (typeof window !== 'undefined' && !window.filterFaqTab) {
        window.filterFaqTab = function(category, btn) {
            document.querySelectorAll('.faq-tab-btn').forEach(b => b.classList.remove('active'));
            if (btn) btn.classList.add('active');
            
            const items = document.querySelectorAll('.faq-item');
            items.forEach(item => {
                if (category === 'all' || item.getAttribute('data-category') === category) {
                    item.style.display = 'block';
                } else {
                    item.style.display = 'none';
                }
            });
        };
    }

    const categories = [
        { id: 'all', label: '전체', count: faqList.length },
        { id: '배송관련', label: '배송관련', count: faqList.filter(f => f.category === '배송관련').length },
        { id: '기타관리', label: '기타관리', count: faqList.filter(f => f.category === '기타관리').length },
        { id: '악기상식', label: '악기상식', count: faqList.filter(f => f.category === '악기상식').length },
        { id: '교환/환불', label: '교환/환불', count: faqList.filter(f => f.category === '교환/환불').length }
    ];

    return `
        <div class="board-container">
            <div class="bd-head">
                <div class="board-breadcrumb">
                    <a href="#home" data-route="home">홈</a> &gt; <span>COMMUNITY</span> &gt; <strong>질문과 답변</strong>
                </div>
                <h2 class="bd-title">질문과 답변</h2>
            </div>
            ${renderGroupNav('community_faq')}
            ${renderQnaTabs('community_faq')}

            <div class="faq-wrap">
                <!-- Category Tabs -->
                <div class="faq-tab-list">
                    ${categories.map((c, i) => `
                        <button class="faq-tab-btn ${i === 0 ? 'active' : ''}" onclick="window.filterFaqTab('${c.id}', this)">
                            ${c.label} <span class="faq-tab-count">${c.count}</span>
                        </button>
                    `).join('')}
                </div>

                <!-- FAQ Accordion List -->
                <div class="faq-list">
                    ${faqList.map((item, index) => `
                        <details class="faq-item" data-category="${item.category || '기타관리'}" ${index === 0 ? 'open' : ''}>
                            <summary class="faq-summary">
                                <div class="faq-header-content">
                                    <span class="faq-category-tag">${item.category || '기타관리'}</span>
                                    <span class="faq-q-title"><span class="q-mark">Q.</span> ${item.q}</span>
                                </div>
                                <span class="faq-arrow">▼</span>
                            </summary>
                            <div class="faq-answer-wrap">
                                <div class="faq-a-badge">A</div>
                                <div class="faq-answer-body">
                                    ${item.a}
                                </div>
                            </div>
                        </details>
                    `).join('')}
                </div>

                <!-- Contact & Help Card -->
                <div class="faq-contact-card">
                    <h3>찾으시는 질문이 없으신가요?</h3>
                    <p>기타 셋업, 주문 제작, 수리 관련 궁금하신 사항은 언제든 편하게 문의해 주십시오.<br>마스터 루티어가 직접 친절하고 상세하게 안내해 드리겠습니다.</p>
                    <div class="faq-contact-buttons">
                        <a href="tel:02-3446-9286" class="btn-faq-phone">📞 02-3446-9286 (공방)</a>
                        <a href="tel:010-6214-4971" class="btn-faq-phone" style="background:#5a3825;">📱 010-6214-4971 (루티어)</a>
                        <button class="btn-faq-inquiry nav-link" data-route="about_location">📍 공방 위치 안내</button>
                    </div>
                </div>
            </div>
        </div>
    `;
}

export async function renderMyPage() {
    const user = getCurrentUser();

    if (!user) {
        return `
            <div class="page-header">
                <div class="breadcrumb">
                    <a href="#" data-route="home">HOME</a> &gt; <span>MEMBERSHIP</span> &gt; <strong>마이페이지 (MY PAGE)</strong>
                </div>
                <h1 class="page-title">마이페이지</h1>
                <p class="page-description">회원님의 주문 내역, 1:1 질문, A/S 접수 현황 및 회원 정보를 확인하실 수 있습니다.</p>
            </div>
            <div class="section" style="text-align: center; padding: 4.5rem 1rem;">
                <div style="font-size: 3.5rem; margin-bottom: 1rem;">🔒</div>
                <h3 style="font-size: 1.45rem; color: var(--text-primary); margin-bottom: 0.6rem; font-weight: 700;">로그인이 필요한 서비스입니다</h3>
                <p style="color: var(--text-muted); margin-bottom: 1.8rem; font-size: 0.95rem; line-height: 1.6;">
                    마이페이지는 그랑기타 회원 전용 공간입니다.<br>
                    로그인하시면 주문 내역 및 다양한 회원 전용 혜택을 이용하실 수 있습니다.
                </p>
                <div style="display: flex; gap: 0.8rem; justify-content: center;">
                    <button class="btn-primary" id="btn-mypage-open-login" style="padding: 0.75rem 2rem; font-size: 0.95rem;">로그인하기</button>
                    <button class="btn-secondary" id="btn-mypage-open-join" style="padding: 0.75rem 2rem; font-size: 0.95rem;">회원가입</button>
                </div>
            </div>
        `;
    }

    const userProfile = await getUserProfile(user.uid);
    const phone = userProfile?.phone || user.phone || '';
    const email = user.email || '';
    const displayName = user.displayName || '회원';

    // 내가 쓴 글 (게시판 전체)
    let myPosts = [];
    try {
        myPosts = await getMyPosts(user.uid);
    } catch (e) {}

    const orders = await getMyOrders(user.uid);
    const inCart = cartCount();

    return `
        <div class="page-header">
            <div class="breadcrumb">
                <a href="#" data-route="home">HOME</a> &gt; <span>MEMBERSHIP</span> &gt; <strong>마이페이지 (MY PAGE)</strong>
            </div>
            <h1 class="page-title">마이페이지</h1>
            <p class="page-description">그랑기타 회원 전용 마이페이지입니다. 고객님의 주문 내역 및 활동 현황을 관리하실 수 있습니다.</p>
        </div>

        <div class="section mypage-container">
            <!-- 1. Top Member Profile & Summary Card -->
            <div class="mypage-user-card">
                <div class="mypage-user-profile">
                    <div class="mypage-avatar-wrap">
                        ${user.photoURL ? `<img src="${user.photoURL}" alt="${displayName}" class="mypage-avatar-img">` : `<span class="mypage-avatar-placeholder">👤</span>`}
                    </div>
                    <div class="mypage-user-meta">
                        <div class="mypage-user-name-row">
                            <h2 class="mypage-user-name">${displayName} 님</h2>
                            <span class="mypage-badge-tier">정회원 (Standard)</span>
                        </div>
                        <p class="mypage-user-info-text">아이디(이메일): <strong>${email}</strong></p>
                        <p class="mypage-user-info-text">연락처: <strong>${phone}</strong></p>
                    </div>
                </div>
                <div class="mypage-stats-grid">
                    <div class="mypage-stat-box">
                        <span class="stat-label">주문</span>
                        <strong class="stat-value">${orders.length} 건</strong>
                    </div>
                    <div class="mypage-stat-box">
                        <span class="stat-label">장바구니</span>
                        <strong class="stat-value">${inCart} 개</strong>
                    </div>
                    <div class="mypage-stat-box">
                        <span class="stat-label">작성한 글</span>
                        <strong class="stat-value">${myPosts.length} 건</strong>
                    </div>
                </div>
            </div>

            <!-- 2. Sub-tab Navigation (YoungCart / Gnuboard Standard Mypage) -->
            <div class="mypage-tabs-bar">
                <button class="mypage-tab-btn active" data-target="tab-orders">📦 주문 내역 (${orders.length})</button>
                <button class="mypage-tab-btn" data-target="tab-posts">📝 내가 쓴 글 (${myPosts.length})</button>
                <button class="mypage-tab-btn" data-target="tab-profile">⚙️ 회원정보 수정</button>
            </div>

            <!-- 3. Tab Contents -->
            <!-- Tab 1: Orders -->
            <div class="mypage-tab-content" id="tab-orders">
                <div class="mypage-section-head">
                    <h3 class="mypage-content-title">주문 내역</h3>
                    <span class="mypage-note">회원으로 주문하신 내역입니다. 주문번호를 누르면 상세 내용을 볼 수 있습니다.</span>
                </div>
                ${inCart > 0 ? `
                    <div class="mypage-alert-box info">
                        🛒 현재 장바구니에 <strong>${inCart}개</strong>의 상품이 담겨 있습니다.
                        <button class="btn-text" data-route="cart" style="margin-left: 0.8rem; font-weight:700; text-decoration:underline; cursor:pointer;">장바구니 확인하기 &gt;</button>
                    </div>
                ` : ''}
                <div class="table-responsive">
                    <table class="mypage-table">
                        <thead>
                            <tr>
                                <th style="width: 15%;">주문번호</th>
                                <th style="width: 45%;">상품명 / 내역</th>
                                <th style="width: 15%;">주문일자</th>
                                <th style="width: 15%;">결제금액</th>
                                <th style="width: 10%;">진행상태</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${orders.length ? orders.map(o => {
                                const r = escapeHtml(buildRoute('order_view', { id: o.id }));
                                const first = o.items?.[0]?.name || '';
                                const more = (o.items?.length || 0) > 1 ? ` 외 ${o.items.length - 1}건` : '';
                                return `<tr>
                                    <td><a href="#${r}" data-route="${r}">${escapeHtml(o.orderNo)}</a></td>
                                    <td>${escapeHtml(first + more)}</td>
                                    <td>${escapeHtml(o.date)}</td>
                                    <td>${formatWon(o.total)}</td>
                                    <td>${escapeHtml(o.status)}</td>
                                </tr>`;
                            }).join('') : `
                            <tr>
                                <td colspan="5" class="empty-table-cell">
                                    <p>주문 내역이 없습니다.</p>
                                    <button class="btn-primary" data-route="product_10" style="margin-top: 0.8rem; padding: 0.5rem 1.2rem; font-size: 0.85rem;">상품 둘러보기</button>
                                </td>
                            </tr>`}
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Tab 2: 내가 쓴 글 -->
            <div class="mypage-tab-content" id="tab-posts" style="display:none;">
                <div class="mypage-section-head">
                    <h3 class="mypage-content-title">내가 쓴 글</h3>
                    <span class="mypage-note">체험단 리뷰, Q&amp;A, 악보, 연주회 소식 게시판에 작성한 글입니다.</span>
                </div>
                ${myPosts.length === 0 ? `
                    <p class="bd-empty">작성한 글이 없습니다.
                        <a href="#community_qna" data-route="community_qna">Q&amp;A 게시판 가기</a></p>
                ` : `
                    <ul class="mypage-post-list">
                        ${myPosts.map(p => {
                            const r = escapeHtml(buildRoute('post', { b: p.board, id: p.id }));
                            return `<li>
                                <span class="mypage-post-board">${escapeHtml(BOARDS[p.board]?.title || p.board)}</span>
                                <a href="#${r}" data-route="${r}">${p.secret ? '🔒 ' : ''}${escapeHtml(p.title)}</a>
                                <span class="mypage-post-date">${escapeHtml(p.date)}</span>
                            </li>`;
                        }).join('')}
                    </ul>
                `}
            </div>

            <!-- Tab 5: Edit Profile -->
            <div class="mypage-tab-content" id="tab-profile" style="display:none;">
                <div class="mypage-section-head">
                    <h3 class="mypage-content-title">회원정보 수정 및 보안 설정</h3>
                    <span class="mypage-note">회원님의 닉네임과 연락처를 최신 정보로 변경할 수 있습니다.</span>
                </div>
                <div class="mypage-form-card">
                    <form id="form-mypage-profile" class="modal-form" style="max-width: 600px; margin: 0 auto;">
                        <div class="form-group">
                            <label for="mypage-email">가입 아이디 (E-mail)</label>
                            <input type="email" id="mypage-email" value="${email}" disabled style="background: rgba(0,0,0,0.06); cursor: not-allowed;">
                            <span class="auth-helper-note" style="margin-top:0.2rem;">* 아이디(이메일)는 변경할 수 없습니다.</span>
                        </div>
                        <div class="form-group">
                            <label for="mypage-name">이름 / 닉네임 *</label>
                            <input type="text" id="mypage-name" value="${displayName}" required>
                        </div>
                        <div class="form-group">
                            <label for="mypage-phone">휴대폰 번호 *</label>
                            <input type="tel" id="mypage-phone" value="${phone}" required placeholder="010-0000-0000">
                        </div>
                        <div class="form-group" style="padding-top: 0.8rem; border-top: 1px dashed var(--border-gold);">
                            <label>비밀번호 변경</label>
                            <div style="display: flex; gap: 0.6rem; align-items: center;">
                                <input type="text" value="••••••••" disabled style="background: rgba(0,0,0,0.06); cursor: not-allowed; flex: 1;">
                                <button type="button" id="btn-mypage-reset-pw" class="btn-secondary" style="padding: 0.65rem 1rem; white-space: nowrap; font-size: 0.82rem;">재설정 메일 발송</button>
                            </div>
                            <span class="auth-helper-note" style="margin-top:0.3rem;">가입하신 이메일(${email})로 안전한 비밀번호 재설정 링크가 발송됩니다.</span>
                        </div>
                        <div id="mypage-profile-result" style="display:none; margin: 1rem 0;"></div>
                        <button type="submit" id="btn-submit-mypage-profile" class="btn-primary full-width" style="margin-top: 1.5rem; padding: 0.8rem;">회원정보 수정 완료</button>
                    </form>
                </div>
            </div>
        </div>
    `;
}

export function attachPageEvents() {
    // 메인 추천 상품 (원본 카탈로그의 기타 라인업)
    const homeGrid = document.querySelector('[data-home-products]');
    if (homeGrid) {
        loadCatalog().then(catalog => {
            const ids = catalog.categories.filter(c => ['10', '20', '30', '40'].includes(c.id)).flatMap(c => c.items);
            homeGrid.innerHTML = ids.map(id => catalog.items[id]).filter(Boolean).map(p => {
                const r = escapeHtml(`item_${p.id}`);
                return `<li class="sh-card">
                    <a href="#${r}" data-route="${r}" class="sh-card-img">
                        ${p.images?.[0] ? `<img src="${escapeHtml(p.images[0])}" alt="" loading="lazy">` : ''}
                        ${p.soldout ? '<span class="sh-soldout-badge">품절</span>' : ''}
                    </a>
                    <a href="#${r}" data-route="${r}" class="sh-card-name">${escapeHtml(p.name)}</a>
                    ${p.subtitle ? `<p class="sh-card-sub">${escapeHtml(p.subtitle)}</p>` : ''}
                    <strong class="sh-card-price">${formatWon(p.price)}</strong>
                </li>`;
            }).join('');
            homeGrid.removeAttribute('aria-busy');
        }).catch(() => { homeGrid.innerHTML = ''; });
    }

    // Hero Slider Carousel
    const slides = document.querySelectorAll('.hero-slide');
    const dots = document.querySelectorAll('.hero-dot');
    const prevBtn = document.getElementById('hero-prev');
    const nextBtn = document.getElementById('hero-next');

    if (slides.length > 0) {
        let currentSlide = 0;
        let slideInterval = null;

        const goToSlide = (index) => {
            slides.forEach((s, idx) => {
                s.classList.toggle('active', idx === index);
            });
            dots.forEach((d, idx) => {
                d.classList.toggle('active', idx === index);
            });
            currentSlide = index;
        };

        const nextSlide = () => {
            const nextIdx = (currentSlide + 1) % slides.length;
            goToSlide(nextIdx);
        };

        const prevSlide = () => {
            const prevIdx = (currentSlide - 1 + slides.length) % slides.length;
            goToSlide(prevIdx);
        };

        nextBtn?.addEventListener('click', (e) => {
            e.preventDefault();
            nextSlide();
            resetTimer();
        });

        prevBtn?.addEventListener('click', (e) => {
            e.preventDefault();
            prevSlide();
            resetTimer();
        });

        dots.forEach((dot, idx) => {
            dot.addEventListener('click', () => {
                goToSlide(idx);
                resetTimer();
            });
        });

        const resetTimer = () => {
            if (slideInterval) clearInterval(slideInterval);
            slideInterval = setInterval(nextSlide, 4500);
        };

        resetTimer();
    }
    // ----------------------------------------------------------------------
    // MyPage Interaction Handlers
    // ----------------------------------------------------------------------
    // Unauthenticated login/join buttons in mypage
    document.getElementById('btn-mypage-open-login')?.addEventListener('click', () => {
        openModal('auth-modal');
        document.getElementById('tab-login-btn')?.click();
    });

    document.getElementById('btn-mypage-open-join')?.addEventListener('click', () => {
        openModal('auth-modal');
        document.getElementById('tab-join-btn')?.click();
    });

    // MyPage Tabs switching
    document.querySelectorAll('.mypage-tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const targetTabId = e.currentTarget.getAttribute('data-target');
            document.querySelectorAll('.mypage-tab-btn').forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');

            document.querySelectorAll('.mypage-tab-content').forEach(tab => {
                tab.style.display = 'none';
                tab.classList.remove('active');
            });

            const activeContent = document.getElementById(targetTabId);
            if (activeContent) {
                activeContent.style.display = 'block';
                activeContent.classList.add('active');
            }
        });
    });

    // Password Reset Email Trigger in MyPage
    document.getElementById('btn-mypage-reset-pw')?.addEventListener('click', async (e) => {
        const user = getCurrentUser();
        if (!user?.email) return;
        const btn = e.target;
        try {
            btn.disabled = true;
            btn.textContent = '발송 중...';
            const res = await resetPassword(user.email);
            alert(res.message);
        } catch (err) {
            alert(err.message);
        } finally {
            btn.disabled = false;
            btn.textContent = '재설정 메일 발송';
        }
    });

    // Profile Update Form Submit in MyPage
    document.getElementById('form-mypage-profile')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('mypage-name')?.value;
        const phone = document.getElementById('mypage-phone')?.value;
        const submitBtn = document.getElementById('btn-submit-mypage-profile');
        const resBox = document.getElementById('mypage-profile-result');

        try {
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = '수정 저장 중...';
            }
            await updateUserProfile({ displayName: name, phone });
            if (resBox) {
                resBox.style.display = 'block';
                resBox.className = 'auth-result-box success';
                resBox.innerHTML = '✓ 회원정보가 성공적으로 수정되었습니다.';
                setTimeout(() => { resBox.style.display = 'none'; }, 3000);
            }
            alert('회원정보가 성공적으로 수정되었습니다.');
        } catch (err) {
            if (resBox) {
                resBox.style.display = 'block';
                resBox.className = 'auth-result-box error';
                resBox.innerHTML = `✕ ${err.message}`;
            }
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = '회원정보 수정 완료';
            }
        }
    });
}
