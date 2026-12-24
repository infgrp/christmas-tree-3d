# 거대한 크리스마스 트리

**바로 보기: https://infgrp.github.io/christmas-tree-3d/**

글을 입력하면 유리로 깎은 글자가 되어 트리 둘레를 돕니다. 눈 쌓인 산등성이와 초록 침엽수 숲, 산타클로스, 선물을 가득 실은 눈썰매가 있고 함박눈이 내립니다.

- **썰매 출발**: 썰매에 탄 사람의 눈으로 트리와 설산을 내려다봅니다. 끌면 둘러보고, `밖에서 보기`로 바꿀 수 있습니다.
- **음악 켜기**: 전통 캐럴 We Wish You a Merry Christmas가 나옵니다.
- **TV(16:9)**: `전체 화면`을 누르면 됩니다. 리모컨 방향키와 확인 단추로 조작하고, 9초 동안 가만히 두면 버튼이 사라집니다.
- **4K**: 카메라가 멈춰 있으면 풍경을 화면 해상도 그대로(최대 3840×2160) 여러 번 겹쳐 그립니다. 움직이는 동안에는 해상도를 낮춥니다.

`index.html` 하나에 모두 들어 있습니다. 내려받아 더블클릭하면 열리고, 인터넷이 없어도 됩니다(글꼴만 기본체로 바뀝니다).

| 언어·라이브러리 | 맡은 일 | 파일 |
|---|---|---|
| Rust → WebAssembly | 산등성이 지형과 침식, 숲 배치, 눈송이 계산, 글자 윤곽선 추출 | `rust/src/lib.rs` |
| Rust → WebAssembly (조각 엔진) | 산타·순록·곰 인형의 몸을 거리장(SDF)으로 빚어 색, 털 길이, 뼈대 가중치까지 계산 | `rust/src/sculpt.rs` |
| Rust → WebAssembly (정밀 지형) | 바위 결, 햇그림자, 그늘을 담은 2048 지형 텍스처와 정밀 메시 | `rust/src/relief.rs` |
| AssemblyScript → WebAssembly | 전구 7,600개의 색과 다섯 가지 점등 방식 | `assembly/lights.ts` |
| WebAssembly 텍스트(WAT) | 별 2,600개 배치 | `wat/stars.wat` |
| Python (numpy, Pillow) | 가지·포장지 그림, 캐럴 합성 | `python/bake.py` |
| TypeScript + GSAP | 산타의 탑승·비행·착륙, 카메라 도입부 | `src/choreo.ts` |
| GLSL | 오로라, 달, 눈, 털과 천의 질감, 전구 빛, 색 보정 | `src/glsl/` |
| Three.js + GLSL (4K 원판) | 멈춘 풍경을 겹쳐 그려 부드러운 그림자와 그늘을 만들고, 그 위에 움직이는 것만 그림 | `src/plate.js` |
| JavaScript + Three.js | 트리, 산, 숲, 산타, 순록, 썰매, 전체 화면 | `src/*.js` |
| Three.js + 캔버스 | 입력한 글을 풍경이 비치는 유리 글자로 세워 회전 | `src/letters.js` |
| Babylon.js | 카메라 앞을 스치는 육각 눈 결정 | `src/crystals.js` |
| Rapier (Rust 물리 엔진) | 떨어져 쌓이는 선물 | `src/physics.js` |

## 다시 빌드하기
Node, Rust(`wasm32-unknown-unknown`), Python(numpy, Pillow), ffmpeg가 필요합니다. 바뀐 부분만 다시 만듭니다.

    npm install
    node build.mjs

결과는 `index.html`에 생깁니다. 글자 윤곽선, 조각 엔진, 지형 테스트는 `rust` 폴더에서 `cargo test`로 돌립니다.
