# Firebase Setup

현재 프로젝트에는 Firebase CLI, Hosting 설정, Firestore 규칙, 그리고
클라이언트 Firestore 연동 코드가 들어가 있습니다.

권장 순서:

1. 전체 점검

```powershell
npm run firebase:check
```

MCP 서버 실행:

```powershell
npm run firebase:mcp
```

Firestore 도구만 열기:

```powershell
npm run firebase:mcp:firestore
```

2. 웹 설정 파일 생성

```powershell
npm run firebase:init:web
```

3. 로그인 + 프로젝트 연결

```powershell
npm run firebase:setup
```

브라우저 리디렉션이 어려운 환경이면:

```powershell
npm run firebase:login:device
```

4. Firebase 웹 앱 설정값 입력

Firebase 콘솔에서 웹 앱을 만든 뒤 `firebaseConfig` 값을 아래 파일에 넣으세요.

파일:

```text
firebase.web.json
```

형식 예시:

```json
{
  "apiKey": "YOUR_API_KEY",
  "authDomain": "YOUR_PROJECT_ID.firebaseapp.com",
  "projectId": "YOUR_PROJECT_ID",
  "storageBucket": "YOUR_PROJECT_ID.firebasestorage.app",
  "messagingSenderId": "YOUR_MESSAGING_SENDER_ID",
  "appId": "YOUR_APP_ID"
}
```

없으면 `firebase.web.example.json`이 대신 복사되고, 그 경우 앱은 Firestore 대신 로컬 API 폴백으로만 동작합니다.

5. Hosting 배포

```powershell
npm run deploy:hosting
```

6. Firestore 규칙 배포

```powershell
npm run deploy:firestore
```

둘 다 한 번에:

```powershell
npm run deploy:firebase
```

주의:

- 현재 앱은 `firebase.web.json`이 있으면 Firestore를 사용하고,
  없으면 로컬 파일/API 폴백을 사용합니다.
- Firebase Hosting에서 실제 투표를 공유하려면 반드시 `firebase.web.json`을 넣고
  Firestore 데이터베이스를 생성해야 합니다.
