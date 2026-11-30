# TestGame 작업 지침

- 새 실험은 `prototypes/<영문-이름>/`에 만들고, 루트 `README.md`에 한글 제목과 실행 방법을 추가한다.
- Windows 탐색기에서는 새 실험을 한글 제목으로 표시한다. 실험 폴더에 UTF-16 LE(BOM)로 `desktop.ini`를 만들고, `[.ShellClassInfo]` 섹션에 `LocalizedResourceName=<한글 제목>`을 적는다. `desktop.ini`에는 숨김 및 시스템 속성을, 폴더에는 읽기 전용 속성을 적용한 뒤 탐색기에서 표시 이름을 확인한다. `desktop.ini`는 Git에 추가하지 않는다.
- 기존 실험을 수정할 때는 해당 실험 폴더부터 확인하고, 검색과 수정 범위도 그 안으로 한정한다. 공용 설정이나 다른 폴더의 의존성이 작업에 직접 관련될 때만 범위를 넓힌다.
- 구조를 바꾸거나 규칙·화면을 새로 추가할 때는 `docs/ai/oop-development-prompt.md`의 진행 순서와 원칙 점검을 따른다. 원칙별 역할은 `docs/ai/oop-principles.md`에 있다.
