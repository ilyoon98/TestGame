# 광석 선별소 클래스

`OreSortingRun`의 `#focus`는 현재 스테이지에 계약한 광물 하나를 보관한다. `snapshot().focus`는 광물 ID, `focusCost`는 현재 계약비이며 계약할 수 없는 시점에는 `null`이다. 잔액이 부족해도 견적은 열 수 있다. `previewFocus(mineral)`은 네 광물의 예상 분포를 돌려준다. `focusVein(mineral)`은 준비 상태·시점·중복·광물·잔액 조건을 검사하고 성공할 때만 차감한다. 계약은 설비 소유 목록과 별개다.

`OreSortingRun.submissionPreview()`는 조기 제출 가능 상태에서만 다음 상점의 추가 상품과 예상 가격, 마감 후 이월량을 읽기 전용으로 반환한다. `submitEarly()`에서 첫 진열을 확정하고 다음 `#beginTurn()`에서 한 번 사용한다. 보상으로 설비를 줄이면 실제 가격이 내려갈 수 있다.

제출 목표는 `OreCatalog.RULES.goals`에 둔다. `stageGoal(round)`에서 목표액을 읽고 `OreSortingRun.advance()`와 `submitEarly()`가 같은 마감 판정을 쓴다. `snapshot().early`는 제출 가능한 준비 화면에서만 생략할 턴과 남을 잔액을 제공한다. `tools/stage-balance.cjs`는 일반 마감을 유지하며 최초 제출 가능 시점을 집계한다.

`OreForecast(items, motor)`는 가동마다 생성한다. `reveal(event)`에 화면에 공개된 파쇄와 출발한 납품 또는 직접 이월을 한 번씩 전달한다. `current()`는 가장 우선하는 예고 한 개 또는 `null`을 반환한다. 매출과 실제 이벤트에는 쓰지 않는다.

판의 snapshot()은 stageRevenue(이번 스테이지에 정산된 매출의 합)와 submittable(매출과 현재 잔액 중 작은 금액)을 제공한다. 별도 누적 변수를 두지 않고 가동 기록에서 계산한다. 새 스테이지 첫 턴은 매출 0이며 보상 선택 중에는 아직 이전 단계 기록이다.

`OreReceipt.report(batch)`는 정산된 한 턴에서 광물별 기본·추가 수량, 가공 미발동 여부, 단가·배율·보너스 내역과 최고 매출 광물을 읽는다. `OreReceipt.peak(history)`는 동점이면 가장 이른 턴을 반환한다. 현재 설비나 다음 턴의 가격을 참조하지 않는다.

`OreSortingRun`은 특수 가공 중인 전용 통의 ID를 별도로 관리한다. `binOptions(id)`는 현재 단가와 적용 여부를 미리 보고 `configureBin(id, special)`은 가동 전 무료 전환을 요청한다. `snapshot().specialBins`와 가동 기록의 동명 필드는 읽기 전용 복사본이다. `SortingAudio.switchBin(special)`은 선택이 바뀌는 순간만 소리를 낸다. `OreLinks`는 상태가 없는 표시용 함수 모음이다.

`OreSortingRun`은 미리보기와 가동에 현재 턴을 전달한다. 황철석의 초반 단가와 통별 한계 돌파 배율은 `OreBatch`가 계산하므로 추가 저장 상태는 없다.

`OreSortingRun`은 `settle()`에서 다음 턴 공작석 수량을 한 번 저장한다. `snapshot().carry`로 조회하고 `startSorting()`에서 `OreBatch`에 전달한다. `ConveyorTimeline`은 납품량이 많은 턴의 재생 속도와 추가 광물이 없는 정산 이벤트를 처리한다. 공개 메서드는 유지한다.

`OreSortingRun`은 자수정 재투입 능력에 따라 선택·교체 후보를 구성하고 `snapshot().refeed`로 턴당 확정 수량과 이후 확률을 노출한다. 턴별 재투입 횟수는 `OreBatch.processBatch()` 호출 안에서만 유지한다. 별도 클래스나 저장 상태는 추가하지 않는다.

| 클래스 | 책임 | 상태 | 공개 메서드 | 협력 |
| --- | --- | --- | --- | --- |
| `OreSortingRun` | 스테이지·증강·상점·가동·제출 및 무한 모드 진행 | 시드, 진행 단계, 잔액, 턴, 증강, 설비, 확장 횟수, 최근 평균 매출, 장착대, 턴 시작 설비 수, 소각·리롤 상태, 모터 연결, 예약 광물, 숙련도, 가동 결과 | `snapshot()`, `chooseAugment(id, drop?)`, `rerollAugment(index)`, `buy(id, retiredId?)`, `expandSlots()`, `connectMotor(id)`, `previewSwap(id, retiredId)`, `rerollShop()`, `startSorting()`, `settle()`, `advance()`, `submitEarly()`, `continueEndless()` | `OreCatalog` 데이터와 `OreBatch` 순수 계산 함수, 시드 난수 |
| `ConveyorTimeline` | 원석의 투입·재투입 위치와 파쇄·이송 타이밍, 긴 연쇄의 재생 속도와 잭팟·999개 도달 후의 표시 시간을 계산한다. | 초기 원석 수, 투입구 위치, 재투입 및 파쇄 시점, 벨트 속도, 재생 이벤트 | `frame(tick)`, `rockAt(index, tick, travel)`, `visibleReturns(tick)`, `playbackTick(tick)`, `crackTick(index)`, `cues`, `rockCount`, `infeed`, `endTick`, `loadTick`, `moveTick` | `startSorting()`의 이벤트를 받는다. 브라우저가 위치와 도착 연출을 갱신한다. |
| `SortingAudio` | 원석 투입·파쇄, 광물과 매출 도착, 잭팟, 종이, 도장, 상점 걸쇠와 리롤·구매 소리를 합성한다. | 오디오 출력과 노이즈 버퍼 | `beginBatch()`, `feed(index)`, `crack(index)`, `land(streak, audible)`, `collectCoins(count)`, `comboLevel(streak)`, `jackpot()`, `marketLatch()`, `paperSlide(index)`, `approvalStamp()`, `augmentReroll()`, `marketReroll()`, `shopPurchase(delay)` | 브라우저가 오디오 컨텍스트 생성 함수를 주입하고 가동과 화면에서 소리가 날 시점을 전달한다. |
