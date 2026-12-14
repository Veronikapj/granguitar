/* ==========================================================================
   GRAN GUITAR - 게시판 데이터 계층
   원본 사이트에서 옮겨온 글(data/boards/<board>.json, 읽기 전용)과
   새로 작성된 글(Firestore board_posts)을 하나의 목록으로 합친다.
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
    updateDoc,
    query,
    where,
    serverTimestamp,
    increment,
    getCol
} from './firebase.js?v=71';
import { isAdmin, ADMIN_NAME, loadHiddenPosts, hideArchivePost } from './admin.js?v=71';
import { formatDate } from './utils.js?v=71';

// --------------------------------------------------------------------------
// 게시판 설정 (원본 사이트 메뉴/스킨 기준)
// --------------------------------------------------------------------------
// skin: list(표) | thumbList(썸네일 표) | webzine(썸네일+요약) | movie(동영상 카드)
// columns: list 계열에서 보여줄 열
// write: 'member' = 로그인 회원 작성 가능, 'admin' = 관리자만
export const BOARDS = {
    news:    { title: '뉴스',          group: 'NEWS',      route: 'news_news',        skin: 'thumbList', columns: ['num', 'thumb', 'subject', 'date', 'views'], write: 'admin',  pageSize: 6 },
    notice:  { title: '공지사항',      group: 'NEWS',      route: 'news_notice',      skin: 'list',      columns: ['num', 'subject', 'date', 'views'],          write: 'admin',  pageSize: 6 },
    concert: { title: '연주회 소식',   group: 'NEWS',      route: 'news_concert',     skin: 'list',      columns: ['num', 'subject', 'author', 'date', 'views'], write: 'member', pageSize: 6, calendar: true },
    review:  { title: '체험단 리뷰',   group: 'COMMUNITY', route: 'community_review', skin: 'webzine',   write: 'member', pageSize: 6 },
    qna:     { title: 'Q&A',           group: 'COMMUNITY', route: 'community_qna',    skin: 'list',      columns: ['num', 'subject', 'author', 'date', 'views'], write: 'member', pageSize: 6, secret: true },
    movie:   { title: '연주 동영상',   group: 'COMMUNITY', route: 'community_movie',  skin: 'movie',     write: 'admin',  pageSize: 6 },
    music:   { title: '악보',          group: 'COMMUNITY', route: 'community_music',  skin: 'list',      columns: ['num', 'subject', 'author', 'date', 'views'], write: 'member', pageSize: 6 },
    as:      { title: 'A/S',           group: 'SUPPORT',   route: 'support_as',       skin: 'webzine',   write: 'admin',  pageSize: 6 },
    guitar:  { title: '기타관련 상식', group: 'SUPPORT',   route: 'support_guitar',   skin: 'webzine',   write: 'admin',  pageSize: 6 },
};

export const ROUTE_TO_BOARD = Object.fromEntries(
    Object.entries(BOARDS).map(([key, cfg]) => [cfg.route, key])
);

export const SEARCH_FIELDS = [
    { value: 'subject', label: '제목' },
    { value: 'content', label: '내용' },
    { value: 'subject_content', label: '제목+내용' },
    { value: 'author', label: '글쓴이' },
];

// --------------------------------------------------------------------------
// 원본 글 (정적 JSON)
// --------------------------------------------------------------------------
const archiveCache = new Map();

async function loadArchive(board) {
    if (!archiveCache.has(board)) {
        const p = fetch(`data/boards/${board}.json`)
            .then(r => (r.ok ? r.json() : { posts: [] }))
            .then(d => (d.posts || []).map(post => ({
                ...post,
                source: 'archive',
                commentCount: (post.comments || []).length,
            })))
            .catch(err => {
                console.warn(`[boards] ${board} 원본 글을 불러오지 못했습니다:`, err);
                archiveCache.delete(board);
                return [];
            });
        archiveCache.set(board, p);
    }
    return archiveCache.get(board);
}

// --------------------------------------------------------------------------
// 새 글 (Firestore board_posts)
// --------------------------------------------------------------------------
const LOCAL_KEY = 'gg_board_posts';

function readLocalPosts() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); } catch { return []; }
}

function writeLocalPosts(list) {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(list)); } catch { /* 저장 공간 부족 등 */ }
}

function normalizeNewPost(id, data) {
    return {
        id,
        board: data.board,
        source: 'new',
        notice: !!data.notice,
        reply: !!data.replyTo,
        replyTo: data.replyTo || null,
        secret: !!data.secret,
        title: data.title || '',
        author: data.author || '회원',
        uid: data.uid || null,
        date: data.date || formatDate(data.createdAt),
        time: data.time || '',
        content: data.content || '',
        contentType: 'text',
        files: data.files || [],
        thumb: data.thumb || null,
        youtube: data.youtube || null,
        views: 0,
        comments: [],
        commentCount: data.commentCount || 0,
    };
}

async function loadNewPosts(board) {
    if (isFirestoreAvailable && db) {
        try {
            const snap = await getDocs(query(collection(db, getCol('board_posts')), where('board', '==', board)));
            return snap.docs.map(d => normalizeNewPost(d.id, d.data()));
        } catch (err) {
            console.warn('[boards] 새 글 조회 실패, 로컬 데이터 사용:', err.message);
        }
    }
    return readLocalPosts().filter(p => p.board === board).map(p => normalizeNewPost(p.id, p));
}

// --------------------------------------------------------------------------
// 조회수 (원본 조회수 + post_views 카운터)
// --------------------------------------------------------------------------
async function loadViewCounts(board) {
    const counts = new Map();
    if (!isFirestoreAvailable || !db) return counts;
    try {
        const snap = await getDocs(query(collection(db, getCol('post_views')), where('board', '==', board)));
        snap.forEach(d => counts.set(d.id, d.data().count || 0));
    } catch (err) {
        console.warn('[boards] 조회수 조회 실패:', err.message);
    }
    return counts;
}

/** 같은 브라우저 세션에서는 글 하나당 한 번만 센다. */
export async function recordView(post) {
    const key = `gg_viewed_${post.id}`;
    try {
        if (sessionStorage.getItem(key)) return false;
        sessionStorage.setItem(key, '1');
    } catch { /* 사생활 보호 모드 */ }
    if (!isFirestoreAvailable || !db) return false;
    const ref = doc(db, getCol('post_views'), post.id);
    try {
        await updateDoc(ref, { count: increment(1) });
    } catch {
        try {
            await setDoc(ref, { board: post.board, count: 1 });
        } catch (err) {
            console.warn('[boards] 조회수 기록 실패:', err.message);
            return false;
        }
    }
    return true;
}

// --------------------------------------------------------------------------
// 목록 / 상세
// --------------------------------------------------------------------------
function sortPosts(list) {
    // 공지 먼저, 그다음 최신순. 답글은 원글 바로 아래에 둔다.
    const byDate = (a, b) =>
        (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')) || (b.wrId || 0) - (a.wrId || 0);
    const roots = list.filter(p => !p.replyTo);
    const replies = list.filter(p => p.replyTo);
    roots.sort(byDate);
    const out = [];
    for (const r of roots) {
        out.push(r);
        replies.filter(x => x.replyTo === r.id)
            .sort((a, b) => a.date.localeCompare(b.date))
            .forEach(x => out.push(x));
    }
    // 원글을 찾지 못한 답글은 날짜순으로 끼워 넣는다.
    replies.filter(x => !out.includes(x)).forEach(x => out.push(x));
    return out;
}

/** 게시판의 모든 글(공지 포함)을 원본 순서대로 돌려준다. */
export async function getAllPosts(board) {
    const [archiveAll, fresh, counts, hidden] = await Promise.all([
        loadArchive(board),
        loadNewPosts(board),
        loadViewCounts(board),
        loadHiddenPosts(),
    ]);
    // 관리자가 숨긴 원본 글은 뺀다.
    const archive = archiveAll.filter(p => !hidden.has(p.id));
    // 원본 글에 단 새 답글은 그 원본 글 바로 아래로 보낸다.
    const archiveIds = new Set(archive.map(p => p.id));
    const toArchive = fresh.filter(p => p.replyTo && archiveIds.has(p.replyTo));
    const ordered = [];
    for (const p of archive) {
        ordered.push(p);
        toArchive.filter(r => r.replyTo === p.id)
            .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
            .forEach(r => ordered.push(r));
    }
    // 원본 글은 원본 목록 순서(답글 위치 포함)를 그대로 쓰고, 새 글은 그 앞에 둔다.
    const merged = [...sortPosts(fresh.filter(p => !toArchive.includes(p))), ...ordered].map(p => ({
        ...p,
        views: (p.views || 0) + (counts.get(p.id) || 0),
    }));
    const notices = merged.filter(p => p.notice);
    const normal = merged.filter(p => !p.notice);
    return { notices, posts: normal, all: merged };
}

function matches(post, field, keyword) {
    const k = keyword.toLowerCase();
    const plain = s => String(s || '').replace(/<[^>]+>/g, ' ').toLowerCase();
    switch (field) {
        case 'content': return plain(post.content).includes(k);
        case 'subject_content': return plain(post.title).includes(k) || plain(post.content).includes(k);
        case 'author': return plain(post.author).includes(k);
        default: return plain(post.title).includes(k);
    }
}

/**
 * 목록 한 페이지. 원본 스킨처럼 공지는 일반 글 앞에 이어 붙고 함께 페이지로 나뉜다.
 * 번호는 일반 글에만 매긴다(공지는 '공지' 표시).
 */
export async function getBoardPage(board, { page = 1, field = 'subject', keyword = '' } = {}) {
    const cfg = BOARDS[board];
    const { notices, posts } = await getAllPosts(board);
    const k = keyword.trim();
    const pool = [...notices, ...posts].filter(p => !k || matches(p, field, k));
    const total = pool.length;
    const totalPages = Math.max(1, Math.ceil(total / cfg.pageSize));
    const current = Math.min(Math.max(1, page), totalPages);
    const start = (current - 1) * cfg.pageSize;
    const normalTotal = pool.filter(p => !p.notice).length;
    const normalBefore = pool.slice(0, start).filter(p => !p.notice).length;
    let n = normalTotal - normalBefore;
    const rows = pool.slice(start, start + cfg.pageSize).map(p => (p.notice ? { ...p } : { ...p, num: n-- }));
    return { notices: [], rows, total, page: current, totalPages };
}

export async function getPost(board, id) {
    const { all, notices, posts } = await getAllPosts(board);
    const post = all.find(p => p.id === id);
    if (!post) return null;
    if (post.source === 'new' && isFirestoreAvailable && db) {
        post.comments = await loadNewComments(post.id);
    } else if (post.source === 'archive') {
        const extra = await loadNewComments(post.id);
        post.comments = [...(post.comments || []), ...extra];
    }
    // 이전글/다음글: 원본처럼 목록 순서 기준 (공지 → 일반 글)
    const ordered = [...notices, ...posts];
    const idx = ordered.findIndex(p => p.id === id);
    return {
        post,
        prev: idx > 0 ? ordered[idx - 1] : null,
        next: idx >= 0 && idx < ordered.length - 1 ? ordered[idx + 1] : null,
    };
}

// --------------------------------------------------------------------------
// 댓글 (Firestore board_comments) — 원본 글에도 새 댓글을 달 수 있다
// --------------------------------------------------------------------------
async function loadNewComments(postId) {
    if (!isFirestoreAvailable || !db) return [];
    try {
        const snap = await getDocs(query(collection(db, getCol('board_comments')), where('postId', '==', postId)));
        return snap.docs
            .map(d => ({ id: d.id, source: 'new', ...d.data(), date: d.data().date || formatDate(d.data().createdAt) }))
            .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    } catch (err) {
        console.warn('[boards] 댓글 조회 실패:', err.message);
        return [];
    }
}

function nowParts() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return { date: formatDate(d), time: `${p(d.getHours())}:${p(d.getMinutes())}` };
}

function permissionMessage(err) {
    return err?.code === 'permission-denied'
        ? '권한이 없습니다. 로그인 상태를 확인해 주세요.'
        : '저장 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
}

/** 회원 글쓰기. user는 auth.js의 getCurrentUser() 결과. */
export async function addBoardPost(board, user, { title, content, secret = false, replyTo = null, youtube = null, notice = false, reader = null }) {
    if (!user?.uid) return { success: false, error: '로그인 후 작성할 수 있습니다.' };
    const admin = isAdmin(user);
    const { date, time } = nowParts();
    const data = {
        board,
        title: String(title).slice(0, 200),
        content: String(content).slice(0, 20000),
        author: admin ? ADMIN_NAME : String(user.displayName || '회원').slice(0, 50),
        uid: user.uid,
        secret: !!secret,
        replyTo: admin ? replyTo : null,
        youtube: admin ? youtube : null,
        date,
        time,
    };
    if (admin && notice) data.notice = true;
    if (isFirestoreAvailable && db) {
        try {
            const body = data.content;
            const ref = await addDoc(collection(db, getCol('board_posts')), {
                ...data,
                content: data.secret ? '' : body,
                createdAt: serverTimestamp(),
            });
            if (data.secret) {
                // 비밀글에 단 관리자 답글은 원글 작성자(reader)도 읽을 수 있다.
                await setDoc(doc(db, getCol('board_secrets'), ref.id),
                    admin && reader ? { uid: user.uid, content: body, reader } : { uid: user.uid, content: body });
            }
            return { success: true, id: ref.id };
        } catch (err) {
            console.warn('[boards] 글 저장 실패:', err.message);
            return { success: false, error: permissionMessage(err) };
        }
    }
    const id = `local-${Date.now()}`;
    writeLocalPosts([{ id, ...data }, ...readLocalPosts()]);
    return { success: true, id };
}

export async function deleteBoardPost(post, user) {
    const admin = isAdmin(user);
    if (post.source === 'archive') {
        return admin ? hideArchivePost(post) : { success: false, error: '삭제할 수 없는 글입니다.' };
    }
    if (!user?.uid || (user.uid !== post.uid && !admin)) return { success: false, error: '본인이 쓴 글만 삭제할 수 있습니다.' };
    if (isFirestoreAvailable && db && !post.id.startsWith('local-')) {
        try {
            if (post.secret) {
                await deleteDoc(doc(db, getCol('board_secrets'), post.id));
            }
            await deleteDoc(doc(db, getCol('board_posts'), post.id));
            return { success: true };
        } catch (err) {
            return { success: false, error: permissionMessage(err) };
        }
    }
    writeLocalPosts(readLocalPosts().filter(p => p.id !== post.id));
    return { success: true };
}

export async function addComment(post, user, content) {
    if (!user?.uid) return { success: false, error: '로그인 후 댓글을 작성할 수 있습니다.' };
    if (!isFirestoreAvailable || !db) return { success: false, error: '오프라인 상태에서는 댓글을 저장할 수 없습니다.' };
    const { date, time } = nowParts();
    try {
        await addDoc(collection(db, getCol('board_comments')), {
            postId: post.id,
            board: post.board,
            author: String(user.displayName || '회원').slice(0, 50),
            uid: user.uid,
            content: String(content).slice(0, 2000),
            date: `${date} ${time}`,
            createdAt: serverTimestamp(),
        });
        return { success: true };
    } catch (err) {
        return { success: false, error: permissionMessage(err) };
    }
}

export async function deleteComment(comment, user) {
    if (!user?.uid || (user.uid !== comment.uid && !isAdmin(user))) return { success: false, error: '본인이 쓴 댓글만 삭제할 수 있습니다.' };
    try {
        await deleteDoc(doc(db, getCol('board_comments'), comment.id));
        return { success: true };
    } catch (err) {
        return { success: false, error: permissionMessage(err) };
    }
}

/** 비밀글 본문: 작성자 본인, 관리자, 관리자 답글을 받은 원글 작성자만 (보안 규칙으로 강제). */
export async function loadSecretContent(post, user) {
    if (post.source !== 'new' || !user?.uid) return null;
    if (!isFirestoreAvailable || !db) return post.content || null;
    try {
        const snap = await getDoc(doc(db, getCol('board_secrets'), post.id));
        return snap.exists() ? snap.data().content : null;
    } catch (err) {
        console.warn('[boards] 비밀글 본문 조회 실패:', err.message);
        return null;
    }
}

/** 마이페이지: 내가 쓴 글 (모든 게시판) */
export async function getMyPosts(uid) {
    if (!uid) return [];
    if (isFirestoreAvailable && db) {
        try {
            const snap = await getDocs(query(collection(db, getCol('board_posts')), where('uid', '==', uid)));
            return snap.docs.map(d => normalizeNewPost(d.id, d.data()))
                .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
        } catch (err) {
            console.warn('[boards] 내 글 조회 실패:', err.message);
        }
    }
    return readLocalPosts().filter(p => p.uid === uid).map(p => normalizeNewPost(p.id, p));
}

// --------------------------------------------------------------------------
// 전체 게시판 검색 (원본 bbs/search.php: 제목+내용, 비밀글 제외)
// --------------------------------------------------------------------------
const plainText = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * @param {string} q 검색어 (공백으로 나눈 낱말이 모두 들어간 글)
 * @param {{field?: 'subject_content'|'subject'|'content'|'author'}} opts
 * @returns {Promise<Array<{board: string, posts: Array}>>} 결과가 있는 게시판만
 */
export async function searchBoards(q, { field = 'subject_content' } = {}) {
    const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const out = [];
    for (const board of Object.keys(BOARDS)) {
        const { all } = await getAllPosts(board);
        const posts = all.filter(p => {
            // 비밀글 본문은 검색하지 않는다 (제목·글쓴이로만 찾을 수 있음)
            const f = p.secret && (field === 'content' || field === 'subject_content') ? 'subject' : field;
            const text = (f === 'subject' ? plainText(p.title)
                : f === 'content' ? plainText(p.content)
                : f === 'author' ? plainText(p.author)
                : `${plainText(p.title)} ${plainText(p.content)}`).toLowerCase();
            return words.every(w => text.includes(w));
        });
        if (posts.length) out.push({ board, posts: posts.map(p => ({ ...p, snippet: p.secret ? '' : plainText(p.content) })) });
    }
    return out;
}
