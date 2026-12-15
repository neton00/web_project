// express module 불러오기
const express = require('express');
// 라우터 생성
const router = express.Router();
// 라우팅 설정
router.route('/reg')
.get((req, res) => {
    res.render('register');
})
.post(async (req, res) => {
    //post data 얻기
    const { userId, passwd, name, email } = req.body || {};
    if (!userId || !passwd || !name || !email) {
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }
    // 입력값 형식, 길이 확인 (길이는 user 테이블 컬럼 크기 기준)
    if (![userId, passwd, name, email].every(v => typeof v === 'string')) {
        return res.status(400).send('잘못된 입력값입니다.');
    }
    if (!/^[A-Za-z0-9_]{4,20}$/.test(userId)) {
        return res.status(400).send('아이디는 영문, 숫자, _ 로 4~20자까지 입력할 수 있습니다.');
    }
    if (name.length > 20) return res.status(400).send('이름은 20자까지 입력할 수 있습니다.');
    if (email.length > 50 || !/^[^\s@]+@[^\s@]+$/.test(email)) {
        return res.status(400).send('이메일 형식이 올바르지 않거나 50자를 넘었습니다.');
    }
    // mysql 모듈 불러오기
    const dbConn = require('../db/dbConnect');
    // 아이디 중복 여부 확인
    try{
        let sql = 'select * from user where userId = ?';
        let [rows] = await dbConn.query(sql, [userId]);
        if (rows.length > 0) {
            console.error('중복 아이디');
            return res.render('register_res', {error: true, msg: '이미 사용중인 아이디 입니다.'});
        }
    } catch(err) {
        console.error('쿼리 실행 오류:', err);
        return res.status(400).send('쿼리 실행 오류');
    }
    // 사용자 추가
    try{
        let sql = 'insert into user values(?, password(?), ?, ?, now())';
        let [results] = await dbConn.query(sql, [userId, passwd, name, email]);
        console.log('사용자 등록 성공:', results);
        return res.render('register_res', {error:false, name: name});
    } catch(err) {
        console.error('쿼리 실행 오류:' , err);
        return res.status(400).send('쿼리 실행 오류');
    }
});

// 라우팅 설정
router.route('/login')
.get((req, res) => {
    res.render('login');
})
.post(async (req, res) => {
    //post data 얻기
    const { userId, passwd } = req.body || {};
    if (!userId || !passwd) {
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }
    if (typeof userId !== 'string' || typeof passwd !== 'string') {
        return res.status(400).send('잘못된 입력값입니다.');
    }
    // mysql 모듈 불러오기
    const dbConn = require('../db/dbConnect');
    // 사용자 확인
    try{
        let sql = 'select * from user where userId = ? and passwd = password(?)';
        let [rows] = await dbConn.query(sql, [userId, passwd]);
        if (rows.length == 0) {
            console.error('로그인 오류');
            return res.render('login_res', {error: true, msg: '아이디 또는 비밀번호가 일치하지 않습니다.'});
        }
        console.log('사용자 로그인 : ', userId);
        let name = rows[0].name;
        // 로그인할 때 세션 ID를 새로 발급 (세션 고정 공격 방지)
        req.session.regenerate((err) => {
            if (err) {
                console.error('세션 생성 오류:', err);
                return res.status(500).send('로그인 처리 오류');
            }
            // 세션에 인증 정보 저장
            req.session.userId = rows[0].userid; // DB에 저장된 아이디 사용
            req.session.username = name;
            req.session.save((err) => {
                if (err) {
                    console.error('세션 저장 오류:', err);
                    return res.status(500).send('로그인 처리 오류');
                }
                return res.redirect('/board/list');// 로그인 이후 글 목로으로 이동
            });
        });
    } catch(err) {
        console.error('쿼리 실행 오류:', err);
        return res.status(400).send('쿼리 실행 오류');
    }
});

router.route('/info')
.get((req, res) => {
    // 세션에서 인증 정보 얻기
    let userId = req.session.userId;
    let name  = req.session.username;
    if(!userId || !name) {
        return res.status(401).send('로그인이 필요합니다.');
    }
    return res.status(200).send(`사용자 정보: ${userId} / ${name}`);
});

// 로그아웃: 세션을 지우고 로그인 페이지로
router.get('/logout', (req, res) => {
    req.session.destroy(() => {
        res.redirect('/users/login');
    });
});

module.exports = router;