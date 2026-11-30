# 객체와 공개 계약

| 파일 | 객체 | 책임 | 공개 계약 |
| --- | --- | --- | --- |
| domain.js | MoveOrderPolicy | 중복 학습 경로 병합, 4묶음 공개 우선순위 | order(pokemon, moveCatalog) |
| domain.js | PokemonNameCatalog | 출제 대상과 독립된 전국도감 이름·식별자 조회 | resolve(value) |
| domain.js | QuizRound | 기술 공개·답안 판정·포기·정답 보호 | reveal(), guess(value), giveUp(), snapshot() |
| domain.js | QuizSession | 시드 셔플 덱, 중복 없는 출제, 점수 집계 | next(), complete(), snapshot() |
| playback.js | RevealPlayback | 자동 공개 간격, 일시정지·재생, 중복 예약·공개 방지 | reset(available), pause(), resume(), slower(), faster(), step(), stop(), snapshot() |
| effects.js | AnswerEffects | 오답 흔들림·붉은 카드, 정답 등장, 포기 실패 효과와 취소 | wrong(), reveal(kind), clear() |
| view.js | QuizView | 안전한 텍스트 렌더링, 결과 이미지, 카드 연쇄 이동, 재생·입력 오류 UI | render(round, session, reset), renderPlayback(snapshot), addMove(move, intervalMs), setBusy(value), showMessage(message, kind), showGuessFeedback(kind, message), clearGuessFeedback(), announce(message) |

`normalizeAnswer`, `seededRandom`은 순수 함수/클로저입니다. 타입·분류 테이블과 기술·포켓몬 데이터는 별도 클래스로 만들지 않습니다. `main.js`의 `createGameServices`가 의존성을 조립하고 이벤트를 연결합니다. 저장소·외부 API에 의존하는 도메인 객체는 없습니다.

`data-loader.js`가 실행 방식에 따라 데이터를 읽은 다음 `startPokemonQuiz(quizData, nameData)`를 호출합니다. `createGameServices`는 시작 함수 안에서 이름 사전과 세션을 생성합니다.

`RevealPlayback`은 `Scheduler.after(delay, callback)`, `cancel(timer)`, `now()`를 주입받습니다. 비동기 공개 함수는 한 장 공개가 끝난 뒤 남은 기술이 있으면 true를 돌려줍니다. 스냅샷은 재생 여부·추가 공개 가능 여부·진행 중 여부·간격·속도 조절 가능 여부를 반환합니다. 선택 속도는 새 문제에도 유지되고, 이전 문제의 비동기 작업 결과는 세대 번호로 무시합니다.

`QuizRound`의 네 번째 인자는 이름 조회 객체입니다. 앱에서는 `data/pokemon-names.json`에서 가져온 이름으로 `PokemonNameCatalog`를 만들어 `invalid-name`과 `wrong`을 구분합니다. 기존 세 인자 호출은 호환을 위해 유지합니다. 알려진 종 ID가 같은 한글·영문 답안은 중복 시도로 처리합니다. `AnswerEffects`는 카드·사진 요소와 motion 설정을 조립부에서 받으며, 정답/포기 연출은 `QuizView`의 결과 키로 한 번만 실행됩니다.
