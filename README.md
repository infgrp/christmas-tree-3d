# 거대한 크리스마스 트리

**바로 보기: https://infgrp.github.io/christmas-tree-3d/**

글을 입력하면 입체 글자가 되어 트리 둘레를 돕니다. 눈 쌓인 산등성이와 초록 침엽수 숲, 산타클로스, 선물을 가득 실은 눈썰매가 있고 함박눈이 내립니다.

`index.html` 하나에 모두 들어 있습니다. 내려받아 더블클릭하면 열리고, 인터넷이 없어도 됩니다(글꼴만 기본체로 바뀝니다).

| 언어·라이브러리 | 맡은 일 | 파일 |
|---|---|---|
| Rust → WebAssembly | 산등성이 지형과 침식, 숲 배치, 눈송이 계산, 글자 윤곽선 추출 | `rust/src/lib.rs` |
| Rust → WebAssembly (조각 엔진) | 산타·순록·곰 인형의 몸을 거리장(SDF)으로 빚어 색, 털 길이, 뼈대 가중치까지 계산 | `rust/src/sculpt.rs` |
| AssemblyScript → WebAssembly | 전구 7,600개의 색과 다섯 가지 점등 방식 | `assembly/lights.ts` |
| WebAssembly 텍스트(WAT) | 별 2,600개 배치 | `wat/stars.wat` |
| Python (numpy, Pillow) | 가지·포장지 그림, 오르골 음악 합성 | `python/bake.py` |
| TypeScript + GSAP | 산타의 탑승·비행·착륙, 카메라 도입부 | `src/choreo.ts` |
| GLSL | 오로라, 달, 눈, 털과 천의 질감, 전구 빛, 색 보정 | `src/glsl/` |
| JavaScript + Three.js | 트리, 산, 숲, 산타, 순록, 썰매, 전체 화면 | `src/*.js` |
| Three.js + 캔버스 | 입력한 글을 입체 글자로 세워 회전 | `src/letters.js` |
| Babylon.js | 카메라 앞을 스치는 육각 눈 결정 | `src/crystals.js` |
| Rapier (Rust 물리 엔진) | 떨어져 쌓이는 선물 | `src/physics.js` |

## 다시 빌드하기
Node, Rust(`wasm32-unknown-unknown`), Python(numpy, Pillow), ffmpeg가 필요합니다. 바뀐 부분만 다시 만듭니다.

    npm install
    node build.mjs

결과는 `index.html`에 생깁니다. 글자 윤곽선과 조각 엔진 테스트는 `rust` 폴더에서 `cargo test`로 돌립니다.
