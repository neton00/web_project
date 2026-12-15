//환경변수 불러오괴
require('dotenv').config();
// express 모듈
const express =  require('express');
// path 모듈
const path = require('path');
// crypto 모듈
const crypto = require('crypto');

// 서버생성
const app = express();
// 포트 설정
const PORT = Number(process.env.PORT) || 3000;

//뷰 엔진 설정
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

//정적 파일 서비스 설정
app.use(express.static(path.join(__dirname, 'public')));

// 바디파서
app.use(express.json()); // application/json
app.use(express.urlencoded({ extended: true })); // application/x-www-form-urlencoded

// 세션 설정
const session = require('express-session');
app.use( session({
    secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false, // 로그인 전에는 세션을 만들지 않음
    cookie: {
        httpOnly: true, // 자바스크립트로 쿠키를 읽지 못하게
        sameSite: 'lax', // 다른 사이트에서 보낸 POST 요청에는 쿠키를 보내지 않음 (CSRF 방지)
        maxAge: 1000 * 60 * 60 * 24
    }

}));

// '/' 접속 시 로그인 여부에 따라 이동
app.get('/', (req, res) => {
    if (req.session.userId) return res.redirect('/board/list');
    return res.redirect('/users/login');
});

// 라우터 미들웨어 등록
app.use('/users', require('./routes/userRoutes'));
app.use('/board', require('./routes/boardRoutes'));

//서버실행
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is renning on port:${PORT}`);
});
