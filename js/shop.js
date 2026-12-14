/* ==========================================================================
   GRAN GUITAR - 쇼핑몰 데이터 계층
   상품: 원본 쇼핑몰에서 옮긴 data/products.json (tools/import_products.py)
   장바구니: localStorage / 주문·상품후기·상품문의: Firestore
   ========================================================================== */

import {
    db,
    isFirestoreAvailable,
    collection,
    addDoc,
    getDocs,
    getDoc,
    deleteDoc,
    doc,
    setDoc,
    query,
    where,
    serverTimestamp,
    getCol
} from './firebase.js?v=71';
import { formatDate } from './utils.js?v=71';

// --------------------------------------------------------------------------
// 쇼핑몰 설정 — 운영자가 채워야 하는 값
// --------------------------------------------------------------------------
export const SHOP_CONFIG = {
    // 무통장입금 계좌. 비워 두면 "주문 후 문자로 안내" 문구가 나온다.
    bankAccounts: [
        // { bank: '국민은행', number: '000000-00-000000', holder: '(주)그랑기타' },
    ],
    contactPhone: '02-3446-9286',
};

// 원본 배송정보: 주문금액 20,000원 이하 2,500원 / 20,000~40,000원 2,000원 / 40,000원 이상 무료
export function shippingFee(subtotal) {
    if (subtotal <= 0) return 0;
    if (subtotal >= 40000) return 0;
    if (subtotal > 20000) return 2000;
    return 2500;
}

// 상품 메뉴 (원본 PRODUCT 메뉴 + 목록 좌측의 특수악기)
export const PRODUCT_MENU = [
    { id: '10', route: 'product_10', label: '교육용' },
    { id: '20', route: 'product_20', label: '중급용' },
    { id: '30', route: 'product_30', label: '연주용' },
    { id: '40', route: 'product_40', label: '전문가용' },
    { id: '45', route: 'product_45', label: '특수악기' },
    { id: '50', route: 'product_50', label: '악세서리' },
];

// --------------------------------------------------------------------------
// 카탈로그
// --------------------------------------------------------------------------
let catalogPromise = null;

export function loadCatalog() {
    if (!catalogPromise) {
        catalogPromise = fetch('data/products.json')
            .then(r => {
                if (!r.ok) throw new Error(`products.json ${r.status}`);
                return r.json();
            })
            .catch(err => {
                catalogPromise = null;
                throw err;
            });
    }
    return catalogPromise;
}

export async function getCategory(catId) {
    const cat = await loadCatalog();
    return cat.categories.find(c => c.id === catId) || null;
}

export async function getItem(itemId) {
    const cat = await loadCatalog();
    return cat.items[itemId] || null;
}

/** 상품이 처음 나오는 카테고리 (빵부스러기·관련상품 표시용) */
export async function categoryOf(itemId) {
    const cat = await loadCatalog();
    return cat.categories.find(c => c.items.includes(itemId)) || null;
}

/** 옵션 조합 → { path, price, stock } */
export function findOption(item, path) {
    if (!item.optionLabels?.length) return null;
    return item.options.find(o => o.path.length === path.length && o.path.every((v, i) => v === path[i])) || null;
}

/** 다음 단계에서 고를 수 있는 값 (원본의 연결 옵션 동작) */
export function nextOptionValues(item, pathSoFar) {
    const depth = pathSoFar.length;
    const values = [];
    for (const o of item.options) {
        if (pathSoFar.every((v, i) => o.path[i] === v) && !values.includes(o.path[depth])) {
            values.push(o.path[depth]);
        }
    }
    return values;
}

export function formatWon(n) {
    return `${Number(n || 0).toLocaleString()}원`;
}

// --------------------------------------------------------------------------
// 장바구니 (localStorage)
// --------------------------------------------------------------------------
const CART_KEY = 'gg_cart_v2';
const listeners = new Set();

export function onCartChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

function readCart() {
    try {
        const list = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

function writeCart(list) {
    try { localStorage.setItem(CART_KEY, JSON.stringify(list)); } catch { /* 저장 공간 부족 */ }
    listeners.forEach(fn => fn(list));
}

export function getCart() {
    return readCart();
}

export function cartCount() {
    return readCart().reduce((s, l) => s + l.qty, 0);
}

function lineKey(itemId, path) {
    return `${itemId}|${(path || []).join('\u001e')}`;
}

/**
 * 장바구니에 담는다. 같은 상품·같은 옵션이면 수량만 늘린다.
 * @returns {{success: boolean, error?: string}}
 */
export async function addToCart(itemId, path = [], qty = 1) {
    const item = await getItem(itemId);
    if (!item) return { success: false, error: '상품을 찾을 수 없습니다.' };
    if (item.soldout) return { success: false, error: '품절된 상품입니다.' };
    if (item.optionLabels?.length) {
        const opt = findOption(item, path);
        if (!opt) return { success: false, error: '옵션을 선택해 주세요.' };
        if (opt.stock < 1) return { success: false, error: '선택하신 옵션은 재고가 없습니다.' };
    }
    const n = Math.max(1, Math.min(99, parseInt(qty, 10) || 1));
    const key = lineKey(itemId, path);
    const cart = readCart();
    const line = cart.find(l => l.key === key);
    if (line) line.qty = Math.min(99, line.qty + n);
    else cart.push({ key, itemId, path: item.optionLabels?.length ? path : [], qty: n });
    writeCart(cart);
    return { success: true };
}

export function setCartQty(key, qty) {
    const cart = readCart();
    const line = cart.find(l => l.key === key);
    if (!line) return;
    line.qty = Math.max(1, Math.min(99, parseInt(qty, 10) || 1));
    writeCart(cart);
}

export function removeFromCart(key) {
    writeCart(readCart().filter(l => l.key !== key));
}

export function clearCart(keys = null) {
    writeCart(keys ? readCart().filter(l => !keys.includes(l.key)) : []);
}

/**
 * 장바구니 줄을 현재 카탈로그 가격으로 다시 계산한다(저장된 가격은 믿지 않는다).
 * 품절·옵션 소멸 등으로 살 수 없는 줄은 problem에 이유를 담는다.
 */
export async function priceCart(lines = readCart()) {
    const out = [];
    for (const l of lines) {
        const item = await getItem(l.itemId);
        if (!item) {
            out.push({ ...l, name: '(판매 종료된 상품)', unitPrice: 0, lineTotal: 0, problem: '판매가 종료된 상품입니다.' });
            continue;
        }
        let extra = 0;
        let problem = item.soldout ? '품절' : '';
        if (item.optionLabels?.length) {
            const opt = findOption(item, l.path);
            if (!opt) problem = '옵션 정보가 바뀌었습니다. 다시 담아 주세요.';
            else {
                extra = opt.price;
                if (opt.stock < 1) problem = '옵션 품절';
            }
        }
        const unitPrice = item.price + extra;
        out.push({
            ...l,
            name: item.name,
            image: item.images?.[0] || null,
            optionText: item.optionLabels?.length
                ? item.optionLabels.map((lab, i) => `${lab}: ${l.path[i] ?? ''}`).join(' / ')
                : '',
            unitPrice,
            lineTotal: unitPrice * l.qty,
            problem,
        });
    }
    const subtotal = out.filter(l => !l.problem).reduce((s, l) => s + l.lineTotal, 0);
    const shipping = shippingFee(subtotal);
    return { lines: out, subtotal, shipping, total: subtotal + shipping };
}

// --------------------------------------------------------------------------
// 주문 (무통장입금) — Firestore orders
// 주문 문서 id(무작위 20자)가 비회원 주문조회 열쇠 역할을 한다.
// --------------------------------------------------------------------------
function orderNo() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    const rand = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
    return `${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${String(rand).padStart(6, '0')}`;
}

const clip = (v, n) => String(v ?? '').trim().slice(0, n);

/**
 * @param {object} form 주문서 입력값
 * @param {object|null} user 로그인 회원 (getCurrentUser)
 * @param {string[]} keys 주문할 장바구니 줄 key (없으면 전체)
 */
export async function placeOrder(form, user, keys = null) {
    const all = readCart();
    const lines = keys ? all.filter(l => keys.includes(l.key)) : all;
    const priced = await priceCart(lines);
    const ok = priced.lines.filter(l => !l.problem);
    if (!ok.length) return { success: false, error: '주문할 수 있는 상품이 없습니다.' };
    if (ok.length !== priced.lines.length) return { success: false, error: '품절되었거나 바뀐 상품이 있습니다. 장바구니를 확인해 주세요.' };

    const order = {
        orderNo: orderNo(),
        uid: user?.uid || null,
        status: '입금대기',
        payMethod: 'bank',
        items: ok.map(l => ({
            itemId: l.itemId,
            name: clip(l.name, 200),
            option: clip(l.optionText, 200),
            unitPrice: l.unitPrice,
            qty: l.qty,
        })),
        subtotal: priced.subtotal,
        shipping: priced.shipping,
        total: priced.total,
        buyer: {
            name: clip(form.buyerName, 30),
            phone: clip(form.buyerPhone, 20),
            email: clip(form.buyerEmail, 100),
        },
        receiver: {
            name: clip(form.receiverName, 30),
            phone: clip(form.receiverPhone, 20),
            zip: clip(form.zip, 10),
            address1: clip(form.address1, 200),
            address2: clip(form.address2, 200),
            memo: clip(form.memo, 300),
        },
        depositor: clip(form.depositor || form.buyerName, 30),
        date: formatDate(new Date()),
    };

    if (!isFirestoreAvailable || !db) {
        return { success: false, error: '지금은 주문을 접수할 수 없습니다. 전화(02-3446-9286)로 주문해 주세요.' };
    }
    try {
        const ref = await addDoc(collection(db, getCol('orders')), { ...order, createdAt: serverTimestamp() });
        clearCart(lines.map(l => l.key));
        rememberGuestOrder(ref.id, order.orderNo);
        return { success: true, id: ref.id, orderNo: order.orderNo };
    } catch (err) {
        console.warn('[shop] 주문 저장 실패:', err.message);
        return { success: false, error: '주문 저장 중 오류가 발생했습니다. 잠시 후 다시 시도하시거나 전화로 문의해 주세요.' };
    }
}

// 비회원이 같은 브라우저에서 주문을 다시 찾을 수 있게 주문 열쇠를 기억해 둔다.
const GUEST_ORDERS_KEY = 'gg_guest_orders';
function rememberGuestOrder(id, no) {
    try {
        const list = JSON.parse(localStorage.getItem(GUEST_ORDERS_KEY) || '[]');
        list.unshift({ id, no });
        localStorage.setItem(GUEST_ORDERS_KEY, JSON.stringify(list.slice(0, 20)));
    } catch { /* 무시 */ }
}

export function getRememberedOrders() {
    try { return JSON.parse(localStorage.getItem(GUEST_ORDERS_KEY) || '[]'); } catch { return []; }
}

export async function getOrder(id) {
    if (!isFirestoreAvailable || !db || !id) return null;
    try {
        const snap = await getDoc(doc(db, getCol('orders'), id));
        return snap.exists() ? { id: snap.id, ...snap.data() } : null;
    } catch (err) {
        console.warn('[shop] 주문 조회 실패:', err.message);
        return null;
    }
}

export async function getMyOrders(uid) {
    if (!isFirestoreAvailable || !db || !uid) return [];
    try {
        const snap = await getDocs(query(collection(db, getCol('orders')), where('uid', '==', uid)));
        return snap.docs.map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(b.orderNo).localeCompare(String(a.orderNo)));
    } catch (err) {
        console.warn('[shop] 내 주문 조회 실패:', err.message);
        return [];
    }
}

// --------------------------------------------------------------------------
// 상품 사용후기 / 상품문의 (원본 글 + Firestore item_posts)
// --------------------------------------------------------------------------
function nowParts() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return { date: formatDate(d), time: `${p(d.getHours())}:${p(d.getMinutes())}` };
}

export async function getItemPosts(itemId, type) {
    if (!isFirestoreAvailable || !db) return [];
    try {
        const snap = await getDocs(query(collection(db, getCol('item_posts')), where('itemId', '==', itemId)));
        return snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .filter(p => p.type === type)
            .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    } catch (err) {
        console.warn('[shop] 상품 글 조회 실패:', err.message);
        return [];
    }
}

export async function addItemPost(itemId, type, user, { title, content, secret = false, score = 5 }) {
    if (!user?.uid) return { success: false, error: '로그인 후 작성할 수 있습니다.' };
    if (!isFirestoreAvailable || !db) return { success: false, error: '지금은 저장할 수 없습니다.' };
    const { date, time } = nowParts();
    const body = clip(content, 5000);
    const data = {
        itemId,
        type,
        title: clip(title, 200),
        content: type === 'qa' && secret ? '' : body,
        author: clip(user.displayName || '회원', 50),
        uid: user.uid,
        secret: type === 'qa' ? !!secret : false,
        score: type === 'review' ? Math.max(1, Math.min(5, parseInt(score, 10) || 5)) : 0,
        date,
        time,
        createdAt: serverTimestamp(),
    };
    try {
        const ref = await addDoc(collection(db, getCol('item_posts')), data);
        if (data.secret) {
            await setDoc(doc(db, getCol('item_secrets'), ref.id), { uid: user.uid, content: body });
        }
        return { success: true, id: ref.id };
    } catch (err) {
        return {
            success: false,
            error: err?.code === 'permission-denied' ? '권한이 없습니다. 로그인 상태를 확인해 주세요.' : '저장 중 오류가 발생했습니다.',
        };
    }
}

export async function deleteItemPost(post, user) {
    if (!user?.uid || user.uid !== post.uid) return { success: false, error: '본인이 쓴 글만 삭제할 수 있습니다.' };
    try {
        if (post.secret) await deleteDoc(doc(db, getCol('item_secrets'), post.id));
        await deleteDoc(doc(db, getCol('item_posts'), post.id));
        return { success: true };
    } catch {
        return { success: false, error: '삭제 중 오류가 발생했습니다.' };
    }
}

export async function loadItemSecret(post, user) {
    // 작성자 본인과 관리자만 읽을 수 있다 (보안 규칙으로 강제)
    if (!user?.uid || !isFirestoreAvailable || !db) return null;
    try {
        const snap = await getDoc(doc(db, getCol('item_secrets'), post.id));
        if (!snap.exists()) return null;
        const d = snap.data();
        return { content: d.content || '', answer: d.answer || '' };
    } catch {
        return null;
    }
}
