# TestGame

게임 프로토타입, 인터랙션 실험, 개발 도구를 모아 두는 저장소입니다. 각 실험은 `prototypes/` 아래에 있으며 개별 폴더에서 실행합니다.

## 실험 목록

브라우저용 HTML은 로컬 브라우저에서 엽니다. HTTP가 필요한 실험은 저장소 루트에서 `python -m http.server 8000 --bind 127.0.0.1`을 실행한 뒤 `http://127.0.0.1:8000/` 아래에서 같은 경로를 엽니다. 일부 실험은 CDN의 폰트나 라이브러리를 사용합니다.

| 실험 | 실행 링크 | 내용 |
| --- | --- | --- |
| 광석 선별소 | [index.html](prototypes/ore-sorting/index.html) | 브라우저에서 HTML을 바로 엽니다. `Space`로 시작하고 선별 라인을 가동합니다. 4턴에 중간 목표를 확인하고 8턴에 최종 목표 금액을 제출합니다. [실험 개요](prototypes/ore-sorting/BRIEF.md) |
| 이동 전장 체스 | [index.html](prototypes/chess/index.html) | 브라우저에서 한 화면으로 두 사람이 대국합니다. 전장을 열어 증원을 얻고, 턴 끝에 이동을 예약할 수 있습니다. 테스트 모드에서 기물별 공격과 체크메이트 연출을 바로 볼 수 있습니다. |
| 포켓몬 기술 탐정 | [index.html](prototypes/pokemon-move-quiz/index.html) | 기술을 한 장씩 공개하며 포켓몬을 맞히는 게임입니다. 스칼렛·바이올렛 기준 733종. `Start.cmd` 또는 HTML을 직접 열거나, `cd prototypes/pokemon-move-quiz` 후 `npm start`로 `http://127.0.0.1:4186`에서 실행합니다. |
| 동전 뒤집기 연출 | [coin.html](prototypes/coin-flip/coin.html) | 동전 뒤집기 |
| 달잎 관리실 | [index.html](prototypes/moonleaf-salon/index.html) | HTML 파일을 브라우저에서 바로 엽니다. 손님의 요청을 읽고 코스 두 개를 직접 진행합니다. 하루를 마감하면 다음 날 손님이 늘고, 7일차까지 새 관리 미니게임이 열립니다. [코스 표](prototypes/moonleaf-salon/COURSES.md) · [캐릭터와 의상 모드](prototypes/moonleaf-salon/MODDING.md) |
| 백야선 | [index.html](prototypes/white-night-line/index.html) | 브라우저에서 **원정 시작** 또는 **5대2 테스트**를 누릅니다. 설치 없이 주사위 이동과 코인 합을 재생하는 자동 전투 실험입니다. [연출과 테스트](prototypes/white-night-line/VISUAL_DESIGN.md) |
| 루치아 · 빈콜리의 등불 | [웹판](prototypes/collapsed-passage/index.html)<br>[Godot판](prototypes/collapsed-passage-godot/project.godot)<br>[연출 실험실](prototypes/collapsed-passage-fx-lab/index.html) | 웹판은 수녀 루치아가 동료와 함께 지하 감옥을 탈출하며 부위별 부상과 추격을 관리하는 덱빌딩 오토배틀러입니다. ES 모듈을 쓰므로 로컬 HTTP 서버로 엽니다. [기획서](prototypes/collapsed-passage/DESIGN.md)<br>Godot판은 Godot 4.7.2에서 프로젝트를 가져온 뒤 F5로 실행합니다. 오프닝과 튜토리얼을 거쳐 격리문부터 지상 출구까지 플레이합니다. [실행 안내](prototypes/collapsed-passage-godot/README.md)<br>연출 실험실에서는 일반·치명타·부상·결손 피해 숫자와 컷인·컷신을 조정합니다. 웹판 원화를 상대 경로로 읽으므로 로컬 HTTP 서버로 엽니다. |
| 주사위 굴리기 · 땅따먹기 | [dice2d.html](prototypes/dice/dice2d.html), [dice_land_phase7.html](prototypes/dice/dice_land_phase7.html) | 2D 주사위와 주사위 땅따먹기 |
| 마음의 표정 | [index.html](prototypes/emotion-buttons/index.html) | 버튼으로 바꾸는 감정 표현 |
| 이동 애니메이션 연습 | [stamina-demo.html](prototypes/envy-movement/envy-v3/stamina-demo.html) | 캐릭터 이동과 스태미나 애니메이션. 초기 에셋은 같은 폴더의 `envy/`, `envy-v2/`에 있습니다. |
| 감정변화 애니메이션 | [mood-slider.html](prototypes/mood-slider/mood-slider.html) | 기분 슬라이더 |
| 패링 타이밍 실험 | [parry-prototype.html](prototypes/parry-prototype/parry-prototype.html) | 패링 타이밍 실험 |
| 프로젝트Z(구진우) | [project-z.html](prototypes/project-z/project-z.html) | Three.js를 사용하는 게임 프로토타입 |
| 시드링 가챠 | [seedring-gacha.html](prototypes/seedring-gacha/seedring-gacha.html) | 시드링 뽑기 시뮬레이터 |
| 태양계 시뮬레이션 테스트 | [index.html](prototypes/지구/index.html) | 태양계 장거리 포격 시뮬레이션 |

## 별도 실행 환경

| 실험 | 실행 방법 |
| --- | --- |
| [HEX · 전장](prototypes/hex-war-lobby/README.md) | `cd prototypes/hex-war-lobby` 후 `npm ci`, `npm start`. 브라우저에서 `http://localhost:4173`을 엽니다. |
| [판타지 모험록](prototypes/dungeon-chronicle/README.md) | Node.js 18 이상에서 `cd prototypes/dungeon-chronicle` 후 `npm start`. `http://127.0.0.1:4173`에서 플레이하고 `npm test`로 검증합니다. |
| [림버스 판정 확률 도우미](prototypes/limbus-check-panel/사용법.txt) | Windows x64와 Node.js가 필요합니다. 한국어 OCR을 설치하고 폴더의 `Start.cmd`를 실행합니다. |
| [Steam 일일 게임 브리핑 스킬](prototypes/steam-epic-daily-brief/steam-epic-daily-brief/SKILL.md) | 매일 오전 9시 Steam 신작·할인·무료 배포를 14개 장르별로 조사합니다. 성인 게임 모아보기와 장르·유형 필터를 제공합니다. `$steam-epic-daily-brief 오늘 전체 장르 조사`로 실행합니다. 저장된 조사 예시는 `cd prototypes/steam-epic-daily-brief` 후 `python steam-epic-daily-brief/scripts/preview_report.py reports/steam-all-genres-2026-11-18.json reports/preview.html --serve`로 엽니다. 검증은 같은 폴더에서 `npm ci`, `npm test`를 실행합니다. |

HEX · 전장과 판타지 모험록은 기본 포트가 모두 `4173`입니다. 동시에 실행하려면 하나의 포트를 환경 변수 `PORT`(HEX) 또는 `DUNGEON_PORT`(Dungeon)로 바꿉니다.

Windows 탐색기에서 루치아의 세 버전이 한 항목에 보이게 하려면 저장소 루트에서 `.\scripts\Set-LuciaExplorerGroup.ps1`을 실행합니다. `prototypes`에 세 바로가기를 담은 폴더를 만들고, 원본 폴더는 기본 탐색기 목록에서 숨깁니다.

## 새 실험 추가

[브라우저 실험 템플릿](templates/browser-prototype/)은 설치 없이 실행할 수 있는 HTML, CSS, JavaScript 기본 틀입니다. 저장소 루트에서 `my-experiment`를 새 폴더 이름으로 바꿔 아래 명령을 실행합니다.

```powershell
Copy-Item -Recurse templates/browser-prototype prototypes/my-experiment
Invoke-Item prototypes/my-experiment/index.html
```

복사한 폴더에서 화면과 동작을 수정하고 전용 에셋을 함께 넣습니다. 위 표에 한글 제목과 실행 방법을 추가합니다. Codex로 작업할 때는 실험별로 채팅을 열고 대상 폴더를 지정합니다.

## AI 개발 문서

AI에게 구조 개선이나 기능 추가를 맡길 때는 [객체지향 개발 실행 프롬프트](docs/ai/oop-development-prompt.md)를 붙여 넣습니다. 캡슐화·추상화·상속·다형성과 SOLID가 각각 어떤 역할을 하는지는 [객체지향 원칙 정리](docs/ai/oop-principles.md)에 있습니다. 루치아 웹판의 클래스별 역할은 [CLASSES.md](prototypes/collapsed-passage/CLASSES.md)를 봅니다.
