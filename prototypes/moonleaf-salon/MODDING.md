# 달잎 관리실 캐릭터 모드

게임의 **모드 → 예시 의상 적용**을 누르면 모모의 조끼와 바지가 바뀐다. 메뉴의 전신 미리보기에서는 카운터에 가려지는 하의와 발까지 볼 수 있다. 전신 마사지에서는 발 아래의 수건이 붉은 천으로 바뀐다.

직접 모드를 만들 때는 `manifest.json`과 그 안에서 참조하는 그림을 한 폴더에 넣는다. **모드 파일 가져오기**에서 JSON과 그림을 함께 선택한다. 그림은 PNG, WebP, JPEG를 사용할 수 있다. 몸체 위에 얹을 옷과 표정은 투명 PNG가 편하다. 브라우저가 로컬 저장을 지원하면 다시 열 때 설치한 모드를 불러온다.

같은 손님을 대상으로 모드가 여러 개 있으면 마지막으로 적용한 모드가 우선한다. 목록에서 **이 손님 접수**를 누르면 그 모드를 우선으로 바꾼다. 이미 관리가 시작된 방문에는 그 방문을 마친 뒤 변경이 적용된다.

## 교체할 수 있는 레이어

| 화면 | 설정 위치 | 바꿀 수 있는 것 |
| --- | --- | --- |
| 접수·정산 손님 | `portrait` | `body` 몸체, `expressions` 표정, `underlay` 안에 받치는 옷, `shoes` 신발, `lower` 하의, `upper` 상의, `accessory` 장식, `overcoat` 겉옷 |
| 접수·정산 공간 | `scenes.reception`, `scenes.checkout` | `background` 배경과 `foreground` 카운터처럼 손님을 앞에서 가리는 그림. 정산은 접수 설정 위에 덮어쓴다. |
| 코스 작업 화면 | `courses.<코스 ID>` | `background` 배경, `base` 전체 그림, `body` 작업 부위, 의상 레이어 6개, `cover` 수건·덮개, `foreground` 전경 |
| 도구가 닿는 위치 | `courses.<코스 ID>.controls` | 길게 누르거나 터치하는 `spots`, 출발점과 끝점 `strokes`, 밝은 지점을 순서대로 지나는 `routes` |

의상은 표에 적힌 순서로 쌓인다. 항목을 생략하면 해당 화면의 기본 그림을 쓰고, `null`을 넣으면 그 레이어를 비운다. 기본 손님과 코스 그림에 이미 그려진 옷까지 지우려면 옷을 분리한 `portrait.body` 또는 `courses.<코스 ID>.base` 그림을 사용한다. 특정 코스에 `background`만 지정하면 기본 코스 전체 그림을 비우고 배경 위에 부위와 의상을 따로 올릴 수 있다.

## 예제 manifest

아래 예제는 새 손님을 추가하고, 정산 배경과 마사지 수건을 별도로 지정한다. 기존 손님의 의상만 바꾸려면 `guest.id`에 `momo`, `sol`, `bam`, `bori` 중 하나를 쓴다. 새 손님은 영문 ID, 이름, 몸체 그림이 필요하다.

```json
{
  "version": 2,
  "id": "naru-tailor",
  "title": "나루와 푸른 작업복",
  "guest": { "id": "naru", "name": "나루", "role": "옷감 상인" },
  "portrait": {
    "body": "body.png",
    "expressions": { "delighted": "smile.png" },
    "lower": "trousers.png",
    "upper": "vest.png",
    "shoes": "boots.png"
  },
  "scenes": {
    "checkout": { "background": "counter.png", "foreground": "counter-front.png" }
  },
  "courses": {
    "massage": {
      "cover": { "file": "towel.png", "x": 25, "y": 88, "width": 50, "height": 11 }
    }
  }
}
```

그림 이름만 적으면 레이어 전체를 채운다. `x`, `y`, `width`, `height`로 배치하거나 `clip`에 `[위, 오른쪽, 아래, 왼쪽]` 순서로 잘라낼 퍼센트를 넣을 수 있다. 접수 스탠딩 캔버스는 2:3, 코스와 카운터는 4:3이다. 표정 키는 `calm`, `delighted`, `thoughtful`이다.

코스 ID는 `massage`, `aroma`, `brush`, `warm`, `ears`, `bath`, `trim`, `wash`, `dry`이다. 작업 좌표는 0~100 퍼센트 좌표로 지정한다. `spots`는 `{ "x": 25, "y": 40 }`, `strokes`는 `{ "start": { "x": 25, "y": 60 }, "end": { "x": 75, "y": 30 } }`, `routes`는 `{ "start": { "x": 25, "y": 60 }, "targets": [{ "x": 75, "y": 30 }] }`의 배열이다. 배열의 길이는 해당 코스의 기본 단계 수와 맞춘다. 경로의 밝은 지점 수는 바꿀 수 있다.

`version`이 2인 모드는 `massage`에 전신 작업 구역 7개를 사용한다. 기존 `version: 1` 모드에 `courses.massage`가 들어 있으면 이전 어깨·등 화면과 3개 구역을 사용한다. 기존 마사지 모드를 전신으로 옮기려면 버전을 2로 올리고 코스 그림과 작업 지점 7개를 맞춘다.
