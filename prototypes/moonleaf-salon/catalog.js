"use strict";

const point = (x, y, radius) => ({ x, y, radius });
const toolRoute = (tool, label, guide, start, targets) => ({ tool, label, guide, start, targets });

const massageRoute = (label, x, y, radius = 7.1) => {
  const vertical = radius * 4 / 3;
  const hitRadius = Math.min(4.4, radius * 0.68);
  const top = point(x, y - vertical, hitRadius);
  return {
    ...toolRoute("hand", label, "밝은 점을 따라 원을 한 바퀴 그려요.", point(x, y), [
      top, point(x + radius, y, hitRadius), point(x, y + vertical, hitRadius), point(x - radius, y, hitRadius), top,
    ]),
    circle: { x, y, diameter: radius * 2 },
  };
};

const upperBodyMassage = {
  art: "course-massage.png", alt: "수건을 두른 손님의 어깨와 등 위쪽",
  instruction: "손 모양 도구를 누른 채 원을 그려 어깨와 등을 풀어요.",
  reply: "어깨가 가벼워졌어요. 오늘 멘 가방이 이제야 내려간 기분이에요.",
  count: 3,
  routes: [
    massageRoute("왼쪽 어깨 마사지", 28, 41),
    massageRoute("오른쪽 어깨 마사지", 72, 41),
    massageRoute("등 위쪽 마사지", 50, 59),
  ],
};

const services = {
  massage: {
    title: "전신 마사지", symbol: "≈", detail: "목과 어깨부터 양팔, 등, 다리까지 풀어 줘요.",
    day: 1, input: "route",
    art: "course-full-massage.png", alt: "마사지 매트에 엎드린 손님의 목부터 양팔, 등, 다리, 발까지 보이는 모습",
    instruction: "손 모양 도구를 누른 채 원을 그려요. 목과 어깨부터 양팔, 등과 허리, 양다리로 이어집니다.",
    unit: "부위", count: 7, reply: "목부터 다리까지 풀리니까 온몸이 한결 가벼워요.",
    routes: [
      massageRoute("목과 어깨 마사지", 48.5, 26, 6.2),
      massageRoute("왼팔 마사지", 35.8, 36, 5.2),
      massageRoute("오른팔 마사지", 63.1, 36, 5.2),
      massageRoute("등 마사지", 49.6, 37.8, 6.1),
      massageRoute("허리 마사지", 49.5, 48.1, 5.8),
      massageRoute("왼다리 마사지", 42.9, 70.2, 5.2),
      massageRoute("오른다리 마사지", 55.6, 70.2, 5.2),
    ],
  },
  aroma: {
    title: "향 테라피", symbol: "♧", detail: "향을 골라 은은하게 데워요.",
    day: 1, input: "route", needsScent: true,
    art: "course-aroma.png", alt: "심지가 꺼진 초와 도자기 향로",
    instruction: "향 재료를 고른 뒤 향로 윗그릇에 넣고, 라이터를 심지까지 끌어요.",
    unit: "향 피우기", count: 2,
    routes: [
      toolRoute("herb", "선택한 향 재료", "재료를 향로 윗그릇에 끌어놓아요.", point(22, 84), [point(49.6, 27)]),
      toolRoute("lighter", "라이터", "라이터를 심지까지 끌어놓아요.", point(78, 85), [point(49.6, 63)]),
    ],
  },
  brush: {
    title: "꼬리 빗질", symbol: "≋", detail: "넓은 꼬리를 끝까지 고르게 빗어요.",
    day: 1, input: "stroke",
    art: "course-brush.png", alt: "초록 쿠션에 놓인 풍성한 꼬리",
    instruction: "빗을 꼬리 끝으로 길게 밀고 놓아요.",
    unit: "빗질", count: 4, reply: "꼬리 끝이 한결 차분해요. 다음에 또 부탁할게요.",
    strokes: [{ start: { x: 26, y: 72 }, end: { x: 76, y: 29 } }],
  },
  warm: {
    title: "등 온찜질", symbol: "☀", detail: "따뜻한 수건으로 굳은 등을 데워요.",
    day: 2, input: "warm",
    art: "course-massage.png", alt: "온찜질할 손님의 등과 따뜻한 수건",
    instruction: "수건을 길게 누르다가 원 안이 초록색으로 바뀌면 손을 떼요.",
    unit: "온찜질", count: 2, reply: "수건 온기가 등 안쪽까지 전해지는 것 같아요.",
    spots: [{ label: "등 위쪽 온찜질", x: 50, y: 44 }, { label: "등 아래쪽 온찜질", x: 50, y: 71 }],
  },
  ears: {
    title: "귀 관리", symbol: "◈", detail: "양쪽 귀에 앉은 먼지를 살살 털어요.",
    day: 3, input: "tap",
    art: "course-ears.png", alt: "수건 위로 보이는 양쪽 귀",
    instruction: "양쪽 귀에 표시된 먼지를 한 번씩 톡 눌러요.",
    unit: "먼지 제거", count: 4, reply: "귀가 한결 개운해요. 바깥 바람 소리도 맑게 들리네요.",
    spots: [
      { label: "왼쪽 귀 위 먼지", x: 22, y: 38 }, { label: "왼쪽 귀 아래 먼지", x: 30, y: 63 },
      { label: "오른쪽 귀 위 먼지", x: 78, y: 38 }, { label: "오른쪽 귀 아래 먼지", x: 70, y: 63 },
    ],
  },
  bath: {
    title: "발 담그기", symbol: "∿", detail: "물을 저어 미지근한 족욕을 만들어요.",
    day: 4, input: "stroke",
    art: "course-bath.png", alt: "두 발을 담근 따뜻한 물 대야",
    instruction: "손잡이를 점선 끝까지 밀고 놓아요. 표시가 옮겨가면 물을 다시 저어요.",
    unit: "물 저어주기", count: 3, reply: "차가웠던 발끝까지 따뜻해졌어요. 이제 걸어 나갈 수 있겠어요.",
    strokes: [
      { start: { x: 29, y: 55 }, end: { x: 50, y: 74 } },
      { start: { x: 50, y: 74 }, end: { x: 72, y: 55 } },
      { start: { x: 72, y: 55 }, end: { x: 31, y: 47 } },
    ],
  },
  trim: {
    title: "털 깎기", symbol: "✂", detail: "튀어나온 가장자리 털을 정리해요.",
    day: 5, input: "route",
    art: "course-trim.png", alt: "수건 위로 보이는 길고 보송한 등 털",
    instruction: "클리퍼를 잡고 털의 양쪽 가장자리를 따라 밀어요.",
    unit: "다듬은 구역", count: 2, reply: "복슬한 느낌은 그대로인데 가장자리가 훨씬 깔끔해요.",
    routes: [
      toolRoute("clipper", "왼쪽 털 깎기", "점선을 따라 왼쪽 털을 다듬어요.", point(29, 22), [point(25, 37), point(21, 55), point(23, 75)]),
      toolRoute("clipper", "오른쪽 털 깎기", "점선을 따라 오른쪽 털을 다듬어요.", point(70, 22), [point(75, 38), point(80, 55), point(77, 75)]),
    ],
  },
  wash: {
    title: "거품 목욕", symbol: "○", detail: "스펀지로 씻고 거품을 헹궈요.",
    day: 6, input: "route", surface: "foam",
    art: "course-wash.png", alt: "물에 몸을 담근 손님의 등과 꼬리",
    instruction: "스펀지를 움직여 거품을 낸 뒤 샤워기를 끌어 헹궈요.",
    unit: "목욕 단계", count: 2, reply: "비누 거품이 다 씻겨서 개운해요. 오늘은 정말 잘 잘 수 있겠어요.",
    routes: [
      toolRoute("sponge", "비누 스펀지", "스펀지를 등 위의 점선으로 밀어 거품을 내요.", point(33, 32), [point(43, 43), point(61, 37), point(74, 51), point(62, 65)]),
      toolRoute("rinse", "샤워기", "샤워기를 거품 위로 끌어 물로 헹궈요.", point(81, 76), [point(62, 65), point(74, 51), point(61, 37), point(43, 43)]),
    ],
  },
  dry: {
    title: "털 말리기", symbol: "≋", detail: "드라이어 바람으로 물기를 없애요.",
    day: 7, input: "route", surface: "moisture",
    art: "course-dry.png", alt: "줄무늬 수건 위 손님의 젖은 털",
    instruction: "드라이어를 누른 채 물방울 표시를 지나가며 털을 말려요.",
    unit: "말린 구역", count: 3, reply: "이제 물기가 떨어지지 않아요. 털이 가벼워서 기분도 좋네요.",
    routes: [
      toolRoute("dryer", "어깨 털 말리기", "어깨의 물방울을 따라 바람을 보내요.", point(22, 48), [point(35, 38), point(48, 44), point(54, 55)]),
      toolRoute("dryer", "다리 털 말리기", "아래쪽의 물방울을 차례로 말려요.", point(26, 77), [point(37, 64), point(45, 70), point(53, 63)]),
      toolRoute("dryer", "꼬리 털 말리기", "꼬리 끝까지 바람을 보내요.", point(82, 75), [point(73, 62), point(70, 48), point(74, 33)]),
    ],
  },
};

const scents = {
  cedar: {
    label: "삼나무", detail: "은은한 나무 향",
    reply: "아, 이 나무 향. 비가 그친 숲길에서 잠깐 쉬는 것 같아요.",
  },
  citrus: {
    label: "귤껍질", detail: "상큼한 과일 향",
    reply: "기분이 맑아지는 향이네요. 귤껍질을 막 벗긴 것 같아요.",
  },
  lavender: {
    label: "라벤더", detail: "포근한 꽃 향",
    reply: "바람에 말린 베개에서 나던 포근한 향이에요.",
  },
};

const guests = [
  { id: "momo", name: "모모", role: "숲길 배달부", appearance: "rust", day: 1 },
  { id: "sol", name: "솔이", role: "정원사", appearance: "silver", day: 2 },
  { id: "bam", name: "밤이", role: "야간 순찰대", appearance: "umber", day: 3 },
  { id: "bori", name: "보리", role: "차 가게 주인", appearance: "honey", day: 4 },
];

const orders = [
  { plan: ["massage", "aroma"], scent: "cedar",
    text: "숲길을 오래 걸었더니 어깨랑 다리가 뻐근해요. 온몸을 먼저 풀고 은은한 삼나무 향으로 쉬고 싶어요.",
    review: "어깨랑 다리가 풀린 뒤 나무 향을 맡으니 숨도 한결 편해요. 다음에도 이 순서로 부탁할게요." },
  { plan: ["aroma", "brush"], scent: "citrus",
    text: "오늘은 상큼한 귤껍질 향을 먼저 맡고 싶어요. 그다음엔 꼬리 끝을 빗어 주세요.",
    review: "상큼한 향을 맡으니 꼬리 빗질 받는 동안 기분이 좋았어요." },
  { plan: ["brush", "massage"],
    text: "꼬리에 낙엽이 자꾸 걸려요. 꼬리를 먼저 빗고, 그다음엔 온몸을 마사지해 주실래요?",
    review: "꼬리가 차분하고 몸도 가벼워요. 돌아가는 길이 한결 편하겠어요." },
  { plan: ["massage", "aroma"], scent: "lavender",
    text: "짐을 오래 들었더니 팔과 허리가 굳었어요. 전신 마사지부터 받고 라벤더 향으로 마무리하고 싶어요.",
    review: "온몸이 풀리니까 라벤더 향이 더 포근하게 느껴지네요." },
  { plan: ["warm", "massage"],
    text: "찬 바람을 맞아서 등이 굳었어요. 따뜻한 수건으로 등을 먼저 데우고 온몸을 풀어 주세요.",
    review: "등을 먼저 데우고 마사지를 받으니 다리까지 편안해졌어요." },
  { plan: ["brush", "warm"],
    text: "꼬리에 먼지가 잔뜩 묻었어요. 먼저 빗어 주시고, 마지막에 등 온찜질 부탁드려요.",
    review: "꼬리를 정리한 뒤 따뜻한 수건을 덮으니 오늘 하루가 마무리되는 느낌이에요." },
  { plan: ["ears", "aroma"], scent: "citrus",
    text: "바람에 흙먼지가 들어가서 귀가 간질간질해요. 귀 먼저 살펴 주시고 귤껍질 향을 피워 주세요.",
    review: "귀도 개운하고 귤 향도 상큼해요. 바람이 불어도 이제 괜찮겠어요." },
  { plan: ["warm", "ears"],
    text: "등이 쌀쌀하고 귀에 먼지가 붙었어요. 등부터 따뜻하게 해주고 귀는 그다음에 부탁해요.",
    review: "등이 따뜻해지니 가만히 앉아서 귀 관리 받기도 좋았어요." },
  { plan: ["bath", "massage"],
    text: "발끝이 차갑고 몸이 무거워요. 발을 먼저 따뜻한 물에 담그고 전신 마사지도 해 주세요.",
    review: "발끝이 따뜻해져서인지 마사지 뒤엔 온몸이 가벼워졌어요." },
  { plan: ["aroma", "bath"], scent: "lavender",
    text: "라벤더 향으로 먼저 긴장을 풀고 싶어요. 그다음에 따뜻한 물에 발을 담글래요.",
    review: "라벤더 향을 맡으며 발을 담그니 오늘은 바로 잠들 수 있겠어요." },
  { plan: ["trim", "brush"],
    text: "등 가장자리 털이 삐죽삐죽 나왔어요. 거기부터 깎고 마지막에 꼬리를 빗어 주세요.",
    review: "삐져나온 털이 정리되고 꼬리도 보드라워졌어요." },
  { plan: ["ears", "trim"],
    text: "귀에 붙은 먼지를 먼저 털어 주세요. 그 뒤에 등 가장자리 털도 조금 깎고 싶어요.",
    review: "귀가 개운하고 털도 단정해졌어요. 길이는 이 정도가 딱 좋아요." },
  { plan: ["wash", "aroma"], scent: "cedar",
    text: "오늘은 몸에 먼지가 많이 묻었어요. 거품 목욕부터 하고 삼나무 향으로 쉬고 싶어요.",
    review: "개운하게 씻고 나무 향을 맡으니 먼 길을 걸은 기분이 싹 가셨어요." },
  { plan: ["wash", "trim"],
    text: "먼저 거품으로 씻겨 주세요. 다 씻고 나서 삐져나온 털만 가볍게 다듬고 싶어요.",
    review: "털이 깨끗해지고 가장자리도 가지런해졌어요." },
  { plan: ["wash", "dry"],
    text: "거품 목욕부터 하고 나서 털도 끝까지 말려 주세요. 젖은 채로 나가면 바람이 차거든요.",
    review: "거품도 물기도 다 빠졌어요. 밤바람에도 따뜻하게 돌아갈 수 있겠어요." },
  { plan: ["dry", "brush"],
    text: "빗속을 뛰어왔더니 털이 흠뻑 젖었어요. 먼저 털을 말려 주시고 꼬리도 빗어 주세요.",
    review: "말리고 나서 꼬리를 빗으니 부드러워졌어요. 빗속을 뛰어온 것도 잊을 만큼요." },
];
