// express module 불러오기
const express = require('express');
// 라우터 생성
const router = express.Router();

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
    res.render('write');
})
.post(async (req, res) => {
 //post data 얻기
    const { userId, title, content } = req.body;
    if (!userId || !title || !content) {
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }
    // mysql 모듈 불러오기
    const dbConn = require('../db/dbConnect');
    // 글 등록
    try{
        let sql = `insert into board values(NULL, '${userId}', '${title}', '${content}', 0,now(), '')`;
        let [results] = await dbConn.query(sql);
        console.log('글 등록 성공:', results);
        return res.render('write_res', {error:false});
    } catch(err) {
        console.error('쿼리 실행 오류:' , err);
        return res.status(400).send('쿼리 실행 오류');
    }
});
//글 목록
router.route('/list{*page}') //선택적 파라미터로 page 받기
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

    try {
        // 전체 글의 수 조회
        let sql =  `select count(*) as cnt from board`;
        let [results] = await dbConn.query(sql);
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
        let sql = `select idx, userid, title, reg_date, hit from board order by idx desc limit ${offset}, ${pageCount}`;
        let [rows] = await dbConn.query(sql);
        return res.render('list', {rows: rows, page: page, totalPage: totalPage});
    }
    catch(err) {
        console.error(`${page}페이지 글 목록 조회 오류:`, err);
        return res.status(400).send('게시판 목록 조회 오류');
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
        let sql = `select * from board where idx = ${idx}`;
        let [rows] = await dbConn.query(sql);
        if(rows.length == 0) return res.status(400).send('글이 존재하지 않습니다.');
        rows[0].content = nl2br(rows[0].content); // 줄바꿈 처리
        return res.render('view', {row: rows[0]});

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
        let sql = `select * from board where idx = ${idx}`;
        let [rows] = await dbConn.query(sql);
        if(rows.length == 0) return res.status(400).send('글이 존재하지 않습니다.');
        return res.render('edit', {row: rows[0]});

    } catch(err) {
        console.error(`${idx}번 글 조회 오류:`, err);
        return res.status(400).send('글 조회 오류');
    }
})
.post(async (req, res) => {
    return res.status(501).send('게시글 수정 기능은 아직 구현되지 않았습니다.');
});
module.exports = router;
