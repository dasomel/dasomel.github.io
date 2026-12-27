---
title: OSS 공개 준비도
description: 파일 존재가 곧 외부 준비도는 아니다 — 링크 해석, 발견 메타데이터, 실행된 quickstart, 기여 조건, 작동하는 보안 신고 채널, CoC 연락처, 공개 전 확인.
project: OpenForge
path: openforge/standards/oss-release-readiness
order: 1052
lastModified: 2026-12-28
---

# OSS 공개 준비도

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

**파일이 있다고 외부에 공개할 준비가 된 것은 아닙니다.** 저장소가 기존 OpenForge 메트릭(이중 언어 문서, 초록 CI, LICENSE)을 모두 통과해도 처음 방문한 사람이나 처음 기여하는 사람에게는 실패할 수 있습니다. 이 표준은 그 격차를 다룹니다. 원문에 따르면 `dasomel/nfs-quota-agent`(기존 메트릭 81.8%)를 여러 모델(Claude, Codex/GPT, Gemini/agy)로 독립 교차 리뷰했고, 세 리뷰가 같은 격차로 수렴했으며 각 격차는 실제 저장소에서 확인했습니다.

## 규칙

- **링크는 존재가 아니라 해석되어야 합니다.** `README-ko.md`가 있는지 확인해도 `README.md`가 `README_ko.md`로 링크하는 오류는 잡지 못합니다. 내부 Markdown 링크(주기적으로 외부 링크도)를 CI에서 검증합니다.
- **발견 메타데이터를 게시합니다.** 공개 저장소에는 GitHub `topics`, `description`, 권장되는 소셜 미리보기 이미지와 homepage URL이 필요합니다. 이 정보는 작업 트리에 없으므로 파일 존재 감사로는 보이지 않습니다.
- **Quickstart는 쓰는 것이 아니라 실행되어야 합니다.** README의 Quick Start는 주장이지 증거가 아닙니다. 가능하면 깨끗한 환경에서 문서 단계를 따라 빌드/설치/실행하는 스모크 테스트를 CI에 연결합니다.
- **들어오는 기여에는 명시적 조건이 필요합니다.** 외부 PR에는 최소한 Developer Certificate of Origin(`Signed-off-by`)을 요구합니다. 전체 CLA는 프로젝트별 판단입니다.
- **보안 신고는 양식이 아니라 작동해야 합니다.** GitHub Private Vulnerability Reporting 같은 실제 비공개 신고 채널, 명시한 응답 기대 시간, 지원 버전 정책이 있어야 합니다.
- **행동 강령 집행에는 실제 연락처가 필요합니다.** 이름이나 주소, 양식 없이 "커뮤니티 리더"에게 신고하라는 CoC는 집행할 수 없습니다. 1인 메인테이너 프로젝트도 실제 연락 경로를 밝힙니다.
- **공개 전 확인은 판단의 문제입니다.** 저장소를 공개로 바꾸기 전에 상표, 수출 통제, 제3자 개인정보 차단 요인이 없는지 가볍게 스스로 확인합니다. 필수 파일은 아닙니다.

## 포트폴리오 전체에 요구하지 않는 것

`CITATION.cff`와 `FUNDING.yml`은 연구 관련이거나 후원을 받는 프로젝트에 적절하지만 프로젝트별 판단이며, 없다고 준수 격차로 표시하지 않습니다.

## 자동 감사와의 관계

`audit-portfolio.py`는 현재 파일 존재를 채점하며, 위 규칙(해석된 링크, 작동하는 GitHub API 호출, 실행된 quickstart)은 파일시스템 사실이 아니므로 평가하지 못합니다. 이 문서는 수동/CI 보조 체크리스트입니다. 릴리스 무결성, 메인테이너 거버넌스, 기본 라이선스 준수는 각각 [릴리스](/oss/openforge/standards/release), [메인테이너 거버넌스](/oss/openforge/standards/maintainer-governance), [OSS 컴플라이언스](/oss/openforge/standards/oss-compliance) 표준이 다룹니다.

## 원문 및 권위 소스 (Canonical Source)

- [OSS Release Readiness Standard](https://github.com/dasomel/openforge/blob/main/docs/oss-release-readiness.md)
- [OSS 공개 준비도 (한국어)](https://github.com/dasomel/openforge/blob/main/docs/oss-release-readiness-ko.md)
