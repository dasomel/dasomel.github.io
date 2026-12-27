---
title: 공급망 보안 표준
description: 의존성 채택 흐름, 불변 입력, 14일 cooling, 빌드 시점 신뢰 경계, SBOM·provenance, canary·격리·롤백과 생태계별 최소 통제.
project: OpenForge
path: openforge/standards/supply-chain
order: 1024
lastModified: 2026-12-28
---

# 공급망 보안 표준

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

OpenForge는 소프트웨어 공급망 보안을 **포트폴리오 전체의 엔지니어링 통제**로 정의합니다. 호환성은 업그레이드의 필요조건이지만, 호환성만으로 신뢰 결정을 내리지 않습니다.

## 채택 흐름

```text
discover
  → compatibility
  → integrity / provenance
  → release age / cooling
  → dependency diff review
  → isolated build / test
  → security / evidence checks
  → canary
  → progressive adoption
```

"최신 호환 버전"이라는 사실만으로 채택을 정당화해서는 안 됩니다(MUST NOT).

## 불변 입력

릴리스에 중요한 입력은 불변이고 감사 가능한 신원을 가져야 합니다(SHOULD).

- 애플리케이션 의존성에 lockfile과 정확한 버전을 사용합니다.
- 패키지 무결성/체크섬 메타데이터를 검증합니다.
- 컨테이너 이미지, Helm/OCI 산출물, 다운로드 도구를 불변 digest나 검증된 체크섬으로 고정합니다.
- GitHub Actions는 commit SHA로 고정합니다.
- 명시적 예외 없이 릴리스 경로에서 `latest`, 유동 이미지 태그, 범위 제한 없는 의존성, 가변 다운로드 URL을 쓰지 않습니다.
- 소스 리비전, 의존성 lock 상태, 빌더/도구 버전, 산출물 digest를 기록합니다.

## Cooling과 최신성

일상적인 서드파티 의존성 채택의 포트폴리오 기본값은 **최소 14일 release-age/cooling 기간**입니다. Cooling은 리스크 감소 통제이지 취약점 스캔을 대체하지 않습니다. 보안/긴급 업데이트는 정확한 버전, 사유, 영향 범위, 증거, 승인자, 롤백 대상, 재검토일을 기록한 명시적 예외로만 cooling을 우회할 수 있습니다.

### OpenForge 저장소의 Rust 적용

- `Cargo.lock`을 커밋하고 CI와 릴리스 빌드는 `--locked`를 사용합니다.
- 업데이트는 14일 `cooldown`이 설정된 Dependabot PR로 들어오며 semver-major 업데이트는 무시합니다.
- `scripts/check-cargo-cooling.py`가 lock된 crates.io 버전을 14일 기준으로 검사합니다. 위반, crates.io HTTP 오류, 해석할 수 없는 타임스탬프, 일치하는 패키지가 없는 `--allow`, 버전이 아직 14일 미만인데 만료된 `--allow`는 종료 코드 1, crates.io 응답 자체가 없으면 3입니다. 버전이 이미 14일을 넘긴 만료 예외는 제거하라는 경고만 냅니다. `Cargo.lock`이 바뀐 PR이나 `main` push에서 `rust-quality` job으로 실행됩니다.
- 예외는 `--allow NAME@VERSION:YYYY-MM-DD`(날짜는 만료일)로 전달하며, `pin-project-lite 0.2.19` 예외는 2026-12-16에 만료되었습니다. 해당 버전은 그날 14일 기준을 넘겨 이후에는 경고만 내며, 이 기준 커밋의 `ci.yml`에는 `--allow` 인자가 아직 남아 있습니다.

## 의존성 업데이트 리뷰

모든 의존성 업데이트는 다음을 드러내야 합니다.

- 이전·신규 버전
- 직접·전이 의존성 변화
- lockfile/체크섬 변화
- 릴리스 경과 시간/타임스탬프
- 무결성과 provenance 상태
- 빌드/설치 스크립트나 생성 코드 변화
- 보안 권고, 폐기, 철회 상태
- 영향받는 산출물

PR에는 자동화된 의존성 diff 증거를 우선합니다.

## 빌드 시점 신뢰 경계

설치 훅, 빌드 스크립트, proc-macro, 코드 생성기, 플러그인, 테스트 헬퍼, 패키지 매니저 훅은 **실행 가능한 공급망 입력**입니다. 고위험 빌드/테스트 job은 최소 권한 자격증명, 가능한 곳의 격리 runner/컨테이너, allowlist 기반 egress 제한, 예상치 못한 외부 접근 시 실패, 컴파일/테스트에 불필요한 자격증명 배제, 조사 증거 보존을 적용하는 것이 좋습니다. 애플리케이션 테스트 성공이 빌드 과정의 신뢰성을 증명하지는 않습니다.

## SBOM과 provenance

릴리스 증거는 런타임과 빌드 시점 의존성을 모두 다루는 것이 좋습니다.

```text
source revision
  → dependency/tool manifest
  → builder identity/version
  → build/test evidence
  → artifact digest
  → release/promotion record
```

## Canary와 점진적 채택

새로 검증된 의존성 릴리스를 모든 관리 저장소에 한꺼번에 배포해서는 안 됩니다(MUST NOT). 지정된 canary, clean build/회귀 테스트, 보안/provenance 검사, 통제된 승격을 거치고, 유동 범위를 다시 해석하지 말고 검증된 정확한 버전/digest를 승격합니다.

## 격리와 롤백

각 릴리스 라인은 last-known-good 의존성 매니페스트나 lock 스냅샷을 보존하는 것이 좋습니다. 악성, 침해, 철회, 예기치 않은 변경이 의심되면 다음 순서로 대응합니다.

1. 해당 버전/digest 격리
2. 신규 승격 차단
3. 영향받는 저장소/산출물 식별
4. last-known-good 의존성 세트 복원
5. 불변 입력으로 재빌드·검증
6. 사고/증거 기록 보존

롤백은 업스트림 레지스트리가 현재 해석하는 결과에 의존해서는 안 됩니다(MUST NOT).

## 오프라인·에어갭 검증

오프라인 릴리스 프로필은 외부 실시간 해석 없이 승인된 의존성/산출물/캐시 번들로 재현 가능해야 합니다(MUST). 번들에는 정확한 매니페스트/lockfile, 패키지 산출물, 체크섬/서명, 도구 버전, base image나 OCI 참조, SBOM/provenance 증거를 담는 것이 좋고(SHOULD), 누락되거나 검증되지 않은 입력은 fail-closed로 처리하는 것이 좋습니다(SHOULD).

## 긴급 업데이트

보안 긴급성은 cooling 우회를 정당화할 수 있지만 무결성과 provenance 검사 우회는 정당화하지 못합니다. 긴급 업데이트도 정확한 불변 버전/digest, 가능한 무결성/provenance 검증, 집중 회귀 테스트, 승인과 롤백 기록, 사후 리뷰를 거쳐야 합니다(MUST).

## 생태계별 최소 통제

| 생태계 | 최소 통제 |
|---|---|
| npm / pnpm | lockfile, frozen install, 무결성 검증, lifecycle script 리뷰 |
| Go | `go.sum`, 체크섬 검증, 고정된 툴체인/도구 |
| Rust | `Cargo.lock`, locked 빌드, 체크섬/레지스트리 검증 |
| Python | lock 또는 hash 고정 requirements, 고정된 빌드 도구 |
| Maven / Gradle | 의존성/플러그인 버전 관리, 저장소 무결성, 의존성 트리 리뷰 |
| OCI / Helm | 불변 digest, 가능한 경우 provenance/서명 검증 |
| Packer / OS images | 고정된 패키지/도구, 체크섬/서명, 입력 매니페스트 |
| Nix | flake/input lock, 불변 소스 참조, 오프라인 캐시 검증 |
| GitHub Actions | commit SHA 고정과 리뷰된 action 업데이트 |

권한, 산출물 민감도, 배포 환경에 따라 더 엄격한 통제를 추가할 수 있습니다(MAY).

## 거버넌스

OpenForge는 포트폴리오 정책의 레퍼런스 구현입니다. 저장소별 공급망 정책은 호환되지 않는 규칙을 새로 만들지 말고 이 표준을 링크하는 것이 좋습니다. 이 표준은 의존성/런타임/툴체인 변경에 워크플로 전수 영향 분석을 요구하는 [변경 관리 표준](/oss/openforge/standards/change-management)과 함께 유지됩니다.

## 원문 및 권위 소스 (Canonical Source)

- [Supply Chain Security Standard](https://github.com/dasomel/openforge/blob/main/docs/supply-chain.md)
