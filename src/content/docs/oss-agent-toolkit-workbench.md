---
title: Maintainer Workbench (prototype)
description: 증거 검토와 관계 변경 제안 승인을 위한 단일 메인테이너용 로컬 CLI oss-workbench의 범위와 한계.
project: oss-agent-toolkit
path: oss-agent-toolkit/workbench
order: 1902
lastModified: 2026-12-30
---

# Maintainer Workbench (prototype)

> 기준 버전: oss-agent-toolkit main 1da7c25 (2026-12-23) · 2026-12-30 확인

`oss-workbench`는 포트폴리오를 유지보수하는 사람이 증거를 검토하고 OpenForge 관계 변경을 제안·승인하는 로컬 CLI입니다. 서버, UI, 네트워크, GitHub 접근이 없고 OpenForge checkout에 직접 쓰지 않습니다. 승인한 제안은 patch로 출력되고, 사람이 그 patch로 OpenForge PR을 엽니다. 정식 반영 관문은 여전히 OpenForge 리뷰입니다(ADR 0002, Accepted).

## 공개 대시보드와의 차이

| 흐름 | 공개 포트폴리오 대시보드 | Workbench |
|---|---|---|
| 승인된 상태 표시 | 예 | 아니오 |
| 누락·미검증 증거 분류 | 아니오 | `review` |
| 변경 제안·승인·거절 | 아니오 | `propose`, `decide` |
| 정식 변경 생성 | 아니오 | `export`가 사람이 열 PR용 patch 출력 |

## 사용 예

```bash
export OPENFORGE_REPO_PATH=../openforge
export OSS_WORKBENCH_STATE_DIR="$HOME/.local/state/oss-workbench"   # OpenForge 밖이어야 함
cargo run --bin oss-workbench -- review --project narwhal
cargo run --bin oss-workbench -- propose --file proposal.json
cargo run --bin oss-workbench -- list
cargo run --bin oss-workbench -- show p-1
cargo run --bin oss-workbench -- decide p-1 --approve --reviewer NAME --reason TEXT
cargo run --bin oss-workbench -- export p-1 > p-1.patch
git -C "$OPENFORGE_REPO_PATH" apply --check "$PWD/p-1.patch"
```

- `review`는 프로젝트별로 CI, 테스트, 보안, runtime, 신선도, 누락 항목을 소스 파일·commit과 함께 따로 보여 주며 점수로 합치지 않습니다. `unknown`은 기록 없음이지 실패가 아닙니다.
- 제안 종류는 관계 추가(`add`)와 관계 상태 변경(`status`)뿐입니다. 근거(rationale)와 증거 참조가 하나 이상 필요하고, `implemented`·`tested` 상태는 `https://github.com/` 증거 URL이 필요합니다. 자기 자신과의 관계, 어휘에 없는 유형·상태, 중복은 거부합니다.
- 상태는 append-only `audit.jsonl`을 재생해 만듭니다. 결정은 되돌릴 수 없고, 제안의 기준인 `relationships.json`이 한 바이트라도 바뀌면 승인과 export가 거부됩니다.

## 한계와 남은 작업

- 접근 제어는 파일 권한뿐이고 reviewer 이름은 자기 선언 값입니다. 여러 사람이 쓰려면 인증, 역할, 작성자·검토자 분리가 먼저 필요합니다.
- capability coverage, maintenance planning, `review`의 소유 참조, 결과 OpenForge PR 링크는 아직 없습니다.
- 실제 메인테이너 사용 검증 전에는 저장소, 신원 공급자, 배포 형태를 정하지 않습니다.

## 원문 및 권위 소스 (Canonical Source)

- [Workbench MVP Boundary](https://github.com/dasomel/oss-agent-toolkit/blob/main/docs/workbench-mvp.md)
- [ADR 0002](https://github.com/dasomel/oss-agent-toolkit/blob/main/docs/decisions/0002-workbench-approval-workflow.md)
