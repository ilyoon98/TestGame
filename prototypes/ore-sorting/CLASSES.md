# 광석 선별소 클래스

| 클래스 | 책임 | 상태 | 공개 메서드 | 협력 |
| --- | --- | --- | --- | --- |
| `OreSortingRun` | 시작·2턴·4턴 마감·6턴 증강, 상점, 가동, 정산과 마감을 진행한다. | 시드, 잔액, 턴, 선택한 증강, 보유 설비, 상품 후보, 개별 증강 교체 및 상점 리롤 기록, 가동 결과 | `snapshot()`, `chooseAugment(id)`, `rerollAugment(index)`, `buy(id)`, `rerollShop()`, `startSorting()`, `settle()`, `advance()` | 시드 난수, 상품·증강 데이터, 재투입을 포함한 파쇄·회수·판매 계산 함수. 브라우저는 생성과 입력을 담당한다. |
| `ConveyorTimeline` | 원석의 투입·재투입 위치와 파쇄·이송 타이밍, 긴 연쇄의 재생 속도를 계산한다. | 초기 원석 수, 투입구 위치, 재투입 및 파쇄 시점, 벨트 속도, 재생 이벤트 | `frame(tick)`, `rockAt(index, tick, travel)`, `visibleReturns(tick)`, `playbackTick(tick)`, `crackTick(index)`, `cues`, `rockCount`, `infeed`, `endTick`, `loadTick`, `moveTick` | `startSorting()`의 이벤트를 받는다. 브라우저가 위치와 도착 연출을 갱신한다. |
| `SortingAudio` | 원석 투입·파쇄, 광물과 매출 도착, 종이, 도장, 상점 걸쇠와 리롤·구매 소리를 합성한다. | 오디오 출력과 노이즈 버퍼 | `beginBatch()`, `feed(index)`, `crack(index)`, `land(streak, audible)`, `collectCoins(count)`, `comboLevel(streak)`, `marketLatch()`, `paperSlide(index)`, `approvalStamp()`, `augmentReroll()`, `marketReroll()`, `shopPurchase(delay)` | 브라우저가 오디오 컨텍스트 생성 함수를 주입하고 가동과 화면에서 소리가 날 시점을 전달한다. |
