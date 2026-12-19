# 위스키 시음 노트 (정적 사이트)

파일 두 개로 된 보기 전용 사이트입니다.

- `index.html`: 페이지
- `notes.json`: 노트 데이터 (이 파일만 고치면 사이트가 바뀜)

## 노트 추가·수정

`notes.json`을 열어 연필 아이콘으로 고치거나, 새 `notes.json`을 다시 업로드합니다.
노트 하나의 모양:

```json
{
 "id": "n46",
 "name": "위스키 이름",
 "dist": "증류소",
 "cat": "싱글몰트",
 "region": "스페이사이드",
 "bottler": "오피셜",
 "age": "12",
 "abv": "46",
 "cask": "셰리",
 "date": "2026-12-19",
 "nose": "향",
 "palate": "맛",
 "finish": "피니시",
 "comment": "한줄평",
 "score": 7.5,
 "flavor": {"fruit": 3, "floral": 1, "sweet": 3, "spice": 2, "oak": 2, "peat": 0},
 "created": 1797660000000
}
```

`cat`은 싱글몰트, 싱글 그레인, 블렌디드 몰트, 블렌디드, 버번, 라이, 기타 중 하나.
`flavor` 값은 0~5. `id`는 겹치지 않게. 쉼표 하나만 빠져도 사이트가 비니 주의하세요.

## 위스키별 페이지와 Whiskybase 링크

- `w/<slug>/` 아래에 위스키마다 페이지가 있습니다. `notes.json`을 고치면 GitHub Actions가 자동으로 페이지와 `sitemap.xml`을 다시 만듭니다. 직접 만들려면 `python3 tools/build.py`.
- 노트마다 `en`(영어 이름)과 `slug`(페이지 주소)가 있습니다. 새 노트에 `slug`가 없으면 `en`으로 만들어 주세요.
- Whiskybase 링크: `wb`가 비어 있으면 `en`으로 Whiskybase 검색 링크를 겁니다. 정확한 페이지를 알면 `wb`에 Whiskybase 번호(예: `123456`)나 전체 주소를 넣으면 그 페이지로 바로 연결됩니다.
