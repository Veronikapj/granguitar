/* ==========================================================================
   GRAN GUITAR - 관리자 데이터 계층
   관리자 판별은 firestore.rules의 isAdmin()과 같은 목록을 쓴다.
   (화면에서 버튼을 보여 줄지만 정하고, 실제 권한은 보안 규칙이 막는다)
   ========================================================================== */

import {
    db,
    isFirestoreAvailable,
    collection,
    getDocs,
    getDoc,
    doc,
    setDoc,
    updateDoc,
    deleteDoc,
    query,
    where,
    serverTimestamp,
    getCol
} from './firebase.js?v=71';
import { formatDate } from './utils.js?v=71';

// firestore.rules의 isAdmin()과 반드시 같게 유지한다.
export const ADMIN_UIDS = ['d2keqiezhJNpjFLEmLVKmgk7tPd2'];

// 관리자 글에 쓰는 이름 (회원은 이 이름을 쓸 수 없다)
export const ADMIN_NAME = '그랑기타';

export function isAdmin(user) {
    return !!user?.uid && ADMIN_UIDS.includes(user.uid);
}

function ready() {
    return isFirestoreAvailable && !!db;
}

// --------------------------------------------------------------------------
// 원본에서 옮겨 온 글 숨기기 (정적 JSON이라 지울 수 없으므로 숨김 목록으로 관리)
// --------------------------------------------------------------------------
let hiddenPromise = null;

export function loadHiddenPosts() {
    if (!ready()) return Promise.resolve(new Set());
    if (!hiddenPromise) {
        hiddenPromise = getDocs(collection(db, getCol('hidden_posts')))
            .then(snap => new Set(snap.docs.map(d => d.id)))
            .catch(() => { hiddenPromise = null; return new Set(); });
    }
    return hiddenPromise;
}

export async function hideArchivePost(post) {
    try {
        await setDoc(doc(db, getCol('hidden_posts'), post.id), { board: post.board, hiddenAt: serverTimestamp() });
        hiddenPromise = null;
        return { success: true };
    } catch {
        return { success: false, error: '숨기지 못했습니다. 관리자 권한을 확인해 주세요.' };
    }
}

// --------------------------------------------------------------------------
// 주문 관리
// --------------------------------------------------------------------------
export const ORDER_STATUSES = ['입금대기', '입금확인', '배송중', '배송완료', '주문취소'];

export async function listOrders() {
    if (!ready()) return [];
    try {
        const [snap, notes] = await Promise.all([
            getDocs(collection(db, getCol('orders'))),
            getDocs(collection(db, getCol('order_notes'))),
        ]);
        const memo = new Map(notes.docs.map(d => [d.id, d.data().memo || '']));
        return snap.docs.map(d => ({ id: d.id, ...d.data(), adminMemo: memo.get(d.id) || '' }))
            .sort((a, b) => String(b.orderNo).localeCompare(String(a.orderNo)));
    } catch (err) {
        console.warn('[admin] 주문 목록 실패:', err.message);
        return null; // 권한 없음
    }
}

/** 상태·송장번호는 주문 문서에(고객도 봄), 관리자 메모는 관리자만 읽는 order_notes에 저장한다. */
export async function updateOrder(id, { status, trackingNo = '', adminMemo = '' }) {
    if (!ORDER_STATUSES.includes(status)) return { success: false, error: '알 수 없는 주문 상태입니다.' };
    try {
        await updateDoc(doc(db, getCol('orders'), id), {
            status,
            trackingNo: String(trackingNo).trim().slice(0, 50),
            updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, getCol('order_notes'), id), {
            memo: String(adminMemo).trim().slice(0, 500),
            updatedAt: serverTimestamp(),
        });
        return { success: true };
    } catch {
        return { success: false, error: '저장하지 못했습니다. 관리자 권한을 확인해 주세요.' };
    }
}

// --------------------------------------------------------------------------
// 상품문의 답변
// --------------------------------------------------------------------------
export async function listNewItemQa() {
    if (!ready()) return [];
    try {
        const snap = await getDocs(query(collection(db, getCol('item_posts')), where('type', '==', 'qa')));
        return snap.docs.map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    } catch {
        return [];
    }
}

/**
 * 공개 문의는 답변을 문의 문서에, 비밀 문의는 비밀 본문 문서에 저장한다
 * (비밀 문의의 답변이 공개 문서에 남지 않게).
 */
export async function answerItemQa(post, answer) {
    const text = String(answer || '').trim().slice(0, 5000);
    if (!text) return { success: false, error: '답변 내용을 입력해 주세요.' };
    const answeredAt = formatDate(new Date());
    try {
        if (post.secret) {
            await updateDoc(doc(db, getCol('item_secrets'), post.id), { answer: text });
            await updateDoc(doc(db, getCol('item_posts'), post.id), { answered: true, answeredAt });
        } else {
            await updateDoc(doc(db, getCol('item_posts'), post.id), { answer: text, answered: true, answeredAt });
        }
        return { success: true };
    } catch {
        return { success: false, error: '저장하지 못했습니다. 관리자 권한을 확인해 주세요.' };
    }
}

export async function deleteItemPostAsAdmin(post) {
    try {
        if (post.secret) await deleteDoc(doc(db, getCol('item_secrets'), post.id));
        await deleteDoc(doc(db, getCol('item_posts'), post.id));
        return { success: true };
    } catch {
        return { success: false, error: '삭제하지 못했습니다.' };
    }
}
