// express module 불러오기
const express = require('express');
// 라우터 생성
const router = express.Router();

router.use((req, res, next) => {
    if (!req.session.userId) return res.redirect('/users/login');
    // 모든 게시판 화면에서 로그인 사용자 이름을 쓸 수 있게 저장
    res.locals.userId = req.session.userId;
    res.locals.username = req.session.username;
    next();
});

// 글 번호(:idx), 댓글 번호(:cidx)는 1 이상의 정수만 허용
function checkNumber(req, res, next, value) {
    if (!/^[1-9]\d{0,9}$/.test(value)) return res.status(400).send('잘못된 글 번호입니다.');
    next();
}
router.param('idx', checkNumber);
router.param('cidx', checkNumber);

// 제목, 내용 확인: 문제가 있으면 안내 문구, 없으면 null
function checkPost(title, content) {
    if (typeof title !== 'string' || typeof content !== 'string') return '잘못된 입력값입니다.';
    if (!title.trim() || !content.trim()) return '필수값이 입력되지 않았습니다.';
    if (title.length > 256) return '제목은 256자까지 입력할 수 있습니다.';
    if (Buffer.byteLength(content) > 65535) return '내용이 너무 깁니다.'; // text 컬럼 크기
    return null;
}

function nl2br(str) {
    if (typeof str !== 'string') return str;

    // HTML을 먼저 escape해 글 내용이 태그로 실행되지 않게 한 뒤 줄바꿈 태그를 넣습니다.
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/\r\n|\r|\n/g, '<br>');
}

// 라우팅 설정
router.route('/write')
.get((req, res) => {
    res.render('write', {userId: req.session.userId});
})
.post(async (req, res) => {
 //post data 얻기
    const userId = req.session.userId; // 로그인한 아이디로 작성
    const { title, content } = req.body || {};
    if (!userId || !title || !content) {
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }
    const msg = checkPost(title, content);
    if (msg) return res.status(400).send(msg);
    // mysql 모듈 불러오기
    const dbConn = require('../db/dbConnect');
    // 글 등록
    try{
        let sql = `insert into board values(NULL, ?, ?, ?, 0,now(), '')`;
        let [results] = await dbConn.query(sql, [userId, title, content]);
        console.log('글 등록 성공:', results);
        return res.render('write_res', {error:false});
    } catch(err) {
        console.error('쿼리 실행 오류:' , err);
        return res.status(400).send('쿼리 실행 오류');
    }
});
//글 목록
router.route('/list{/:page}') //선택적 파라미터로 page 받기
.get(async (req, res) => {
    // Express 5의 와일드카드 파라미터는 배열일 수 있으므로 첫 값을 정수로 변환
    const pageParam = Array.isArray(req.params.page) ? req.params.page[0] : req.params.page;
    let page = Number.parseInt(pageParam, 10);
    if (!Number.isFinite(page) || page < 0) page = 0;
    // 변수 설정
    let totalCount = 0; // 전체 글의 수
    let pageCount = 5; // 페이지 당 글의 수
    let totalPage = 0; // 전체 페이지 수
    let offset = 0; // 페이지 시작 글 번호
    // db 연결
    let dbConn = require('../db/dbConnect');
    // 검색어 (?q=검색어) - 제목 또는 내용에 포함된 글만
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const where = q ? 'where title like ? or content like ?' : '';
    const whereParams = q ? [`%${q}%`, `%${q}%`] : [];

    try {
        // 전체 글의 수 조회
        let sql =  `select count(*) as cnt from board ${where}`;
        let [results] = await dbConn.query(sql, whereParams);
        totalCount = results[0].cnt;
        totalPage = Math.ceil(totalCount / pageCount);
        if (totalPage === 0) page = 0;
        else if (page >= totalPage) page = totalPage - 1;
        offset = page * pageCount;
    } catch(err) {
        console.error('전체 글수 조회 오류:', err);
        return res.status(400).send('전체 글수 조회 오류');
    }
    //페이지 글 목록 조회
    try {
        let sql = `select idx, userid, title, reg_date, hit, (select count(*) from comment c where c.idx = board.idx) as cmt_cnt from board ${where} order by idx desc limit ${offset}, ${pageCount}`;
        let [rows] = await dbConn.query(sql, whereParams);
        const hotIds = await getHotIds(dbConn);
        return res.render('list', {rows: rows, page: page, totalPage: totalPage, q: q, hotIds: hotIds, isHot: false});
    }
    catch(err) {
        console.error(`${page}페이지 글 목록 조회 오류:`, err);
        return res.status(400).send('게시판 목록 조회 오류');
    }


});
// Hot 게시물: 최근 일주일 동안 올라온 글 중 조회수 상위 5개 (조회수 0인 글은 제외)
const HOT_SQL = `select idx, userid, title, reg_date, hit, (select count(*) from comment c where c.idx = board.idx) as cmt_cnt from board
                 where reg_date >= now() - interval 7 day and hit > 0
                 order by hit desc, idx desc limit 5`;
async function getHotIds(dbConn) {
    let [rows] = await dbConn.query(HOT_SQL);
    return rows.map(r => r.idx);
}
router.get('/hot', async (req, res) => {
    let dbConn = require('../db/dbConnect');
    try {
        let [rows] = await dbConn.query(HOT_SQL);
        return res.render('list', {rows: rows, page: 0, totalPage: 1, q: '', hotIds: rows.map(r => r.idx), isHot: true});
    } catch(err) {
        console.error('Hot 게시물 조회 오류:', err);
        return res.status(400).send('Hot 게시물 조회 오류');
    }
});

//글 보기
router.get('/view', (req, res) => {
    // 글 번호가 없으면 목록으로 이동
    return res.redirect('/board/list');
});


router.route('/view/:idx')
.get(async (req, res) => {
    let idx = req.params.idx;
    //db연결
    let dbConn = require('../db/dbConnect');

    try{
        let sql = 'select * from board where idx = ?';
        let [rows] = await dbConn.query(sql, [idx]);
        if(rows.length == 0) return res.status(400).send('글이 존재하지 않습니다.');
        // 작성자가 아니면 조회수 증가
        const isOwner = rows[0].userid === req.session.userId;
        if (!isOwner) {
            await dbConn.query('update board set hit = hit + 1 where idx = ?', [idx]);
            rows[0].hit += 1; // 화면에도 올라간 값 표시
        }
        rows[0].content = nl2br(rows[0].content); // 줄바꿈 처리
        // 목록에서 넘어온 페이지 번호 (?page=)
        let page = Number.parseInt(req.query.page, 10);
        if (!Number.isFinite(page) || page < 0) page = 0;
        // 댓글 목록
        let [comments] = await dbConn.query('select * from comment where idx = ? order by cidx', [idx]);
        return res.render('view', {row: rows[0], isOwner: isOwner, page: page, comments: comments});

    } catch(err) {
        console.error(`${idx}번 글 조회 오류:`, err);
        return res.status(400).send('글 조회 오류');
    }
});

//글 수정
router.route('/edit/:idx')
.get(async (req, res) => {
    let idx = req.params.idx;
    //db연결
    let dbConn = require('../db/dbConnect');

    try{
        let sql = 'select * from board where idx = ?';
        let [rows] = await dbConn.query(sql, [idx]);
        if(rows.length == 0) return res.status(400).send('글이 존재하지 않습니다.');
        if (rows[0].userid !== req.session.userId)
            return res.status(403).send('작성자만 글을 수정할 수 있습니다.');
        return res.render('edit', {row: rows[0]});

    } catch(err) {
        console.error(`${idx}번 글 조회 오류:`, err);
        return res.status(400).send('글 조회 오류');
    }
})
.post(async (req, res) => {
    //글 번호 파라메터 
    let idx = req.params.idx;

 //post data 얻기
    const { title, content } = req.body || {};
    if (!title || !content) {
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }
    const msg = checkPost(title, content);
    if (msg) return res.status(400).send(msg);
    // mysql 모듈 불러오기
    const dbConn = require('../db/dbConnect');
    // 글 수정
    try{
        let sql = 'update board set title = ?, content = ? where idx = ? and userid = ?';
        let [results] = await dbConn.query(sql, [title, content, idx, req.session.userId]);
        if (results.affectedRows == 0) return res.status(403).send('글 작성자만 수정할 수 있습니다.');
        return res.render('edit_res', {error:false});
    } catch(err) {
        console.error('업데이트 쿼리 실행 오류:' , err);
        return res.render('edit_res', {error:true});
    }
});
//글 삭제
router.route('/del/:idx')
.get(async (req, res) => {
    let idx = req.params.idx;
    const dbConn = require('../db/dbConnect');
    let [rows] = await dbConn.query('select userid from board where idx = ?', [idx]);
    if (rows.length == 0 || rows[0].userid !== req.session.userId) return res.status(403).send('글 작성자만 삭제할 수 있습니다.');
    return res.render('del');
})
.post(async (req, res) => {
    let idx = req.params.idx;
        // mysql 모듈 불러오기
    const dbConn = require('../db/dbConnect');
    // 글 삭제
    try{
        let sql = 'delete from board where idx = ? and userid = ?';
        let [results] = await dbConn.query(sql, [idx, req.session.userId]);
        if (results.affectedRows == 0) return res.status(403).send('글 작성자만 삭제할 수 있습니다.');
        await dbConn.query('delete from comment where idx = ?', [idx]); // 글의 댓글도 삭제
        return res.render('del_res', {error:false});
    } catch(err) {
        console.error('삭제 쿼리 실행 오류:' , err);
        return res.render('del_res', {error:true});
    }

});






//댓글 작성
router.post('/view/:idx/comment', async (req, res) => {
    let idx = req.params.idx;
    const content = req.body && typeof req.body.content === 'string' ? req.body.content.trim() : '';
    if (!content) return res.redirect(`/board/view/${idx}`);
    if (content.length > 1000) return res.status(400).send('댓글은 1000자까지 입력할 수 있습니다.');
    let dbConn = require('../db/dbConnect');
    try {
        let [posts] = await dbConn.query('select idx from board where idx = ?', [idx]);
        if (posts.length == 0) return res.status(400).send('글이 존재하지 않습니다.');
        await dbConn.query('insert into comment (idx, userid, content) values (?, ?, ?)', [idx, req.session.userId, content]);
        return res.redirect(`/board/view/${idx}`);
    } catch(err) {
        console.error('댓글 등록 오류:', err);
        return res.status(400).send('댓글 등록 오류');
    }
});
//댓글 삭제 (작성자 본인만)
router.post('/comment/:cidx/del', async (req, res) => {
    let cidx = req.params.cidx;
    let dbConn = require('../db/dbConnect');
    try {
        let [rows] = await dbConn.query('select idx from comment where cidx = ? and userid = ?', [cidx, req.session.userId]);
        if (rows.length == 0) return res.status(403).send('댓글 작성자만 삭제할 수 있습니다.');
        await dbConn.query('delete from comment where cidx = ?', [cidx]);
        return res.redirect(`/board/view/${rows[0].idx}`);
    } catch(err) {
        console.error('댓글 삭제 오류:', err);
        return res.status(400).send('댓글 삭제 오류');
    }
});

module.exports = router;

