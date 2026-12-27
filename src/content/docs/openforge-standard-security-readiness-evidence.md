---
title: 보안 준비도 증거
description: 저장소의 보안·공급망 신호를 도구 중립적인 하나의 레코드로 정규화하는 계약 — 6개 신호, 검증 규칙, 재스캔, Scorecard 어댑터, 포트폴리오 뷰.
project: OpenForge
path: openforge/standards/security-readiness-evidence
order: 1053
lastModified: 2026-12-28
---

# 보안 준비도 증거

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

OpenForge는 저장소의 보안·공급망 신호를 하나의 도구 중립 레코드로 정의합니다. 업스트림 도구(OpenSSF Scorecard, SBOM 생성기, Sigstore, SLSA 빌더 등)가 보고한 결과를 **정규화할 뿐 재구현하지 않습니다**.

## 파이프라인

```text
upstream check -> normalized evidence -> gap/remediation or exception -> re-scan -> portfolio status
```

1. 업스트림 도구나 직접 관찰이 결과를 만듭니다.
2. 결과는 `portfolio/security-readiness/<repo>.json`에 신호로 기록되며, 정확한 명령이나 URL을 `source.ref`에 남깁니다.
3. 격차는 finding과 개선 상태, 또는 소유자가 있는 예외가 됩니다.
4. 재스캔은 이전 관찰을 가리키는 `rescan` 블록을 추가하고 `improved`, `unchanged`, `regressed`를 표시합니다.
5. `generate-portfolio.py`가 결과를 `portfolio/dashboard.json`과 대시보드 페이지에 저장소별로 노출합니다.

## 파일

| 경로 | 역할 |
|------|------|
| `schemas/security-readiness-evidence-v1.schema.json` | 버전 계약 (`openforge-security-readiness-evidence/v1`) |
| `portfolio/security-readiness/<repo>.json` | 저장소별 관찰 증거 (OpenForge에 중앙 보관) |
| `portfolio/security-readiness/scorecard/<repo>.json` | 편집하지 않은 `scorecard --format=json` 원본 출력 |
| `templates/scripts/validate-security-readiness.py` | 스키마 + 의미 검증, CI에서 실행 |
| `templates/scripts/import-scorecard.py` | Scorecard v5 어댑터 |
| `tests/fixtures/security-readiness/` | 합성 fixture 전용, `portfolio/`로 복사하지 않음 |

## 신호

| 신호 id | 대응 영역 (Scorecard / OSPS Baseline) | 일반적인 출처 |
|---------|----------------------------------------|---------------|
| `scorecard` | OpenSSF Scorecard 전체 결과 | Scorecard API 또는 action |
| `security-policy` | Scorecard `Security-Policy` | `SECURITY.md` 존재 |
| `actions-pinning` | Scorecard `Pinned-Dependencies` (workflow actions) | 전체 커밋 SHA로 고정된 `uses:` |
| `sbom` | OSPS 릴리스 SBOM 기대치 | SBOM 생성 단계 또는 릴리스 자산 |
| `provenance` | SLSA 빌드 provenance | `attest-build-provenance`, `slsa-github-generator` |
| `release-signing` | Scorecard `Signed-Releases`, Sigstore | `cosign` / 서명 자산 |

"대응 영역"은 방향 안내이지 적합성 선언이 아닙니다. 상태는 `pass`, `fail`, `partial`, `not-run`, `not-applicable`이며, 측정하지 않은 신호는 `not-run`으로 남습니다.

## 검증 규칙

- `revision`은 실제로 관찰한 전체 git SHA이고, 시각은 모두 UTC입니다. `observed_at`은 미래일 수 없습니다.
- `fail`에는 finding·예외·개선 중 하나가 필요하고, `partial`에는 finding이 필요하며, `pass`와 `not-run`에는 finding이나 예외가 없어야 합니다.
- 예외와 재스캔의 `finding_ids`는 같은 레코드의 **현재** finding을 가리켜야 합니다. 해결된 finding은 `rescan.resolved_findings[]`에 `{id, summary, resolved_by}`로 기록합니다.
- `summary` 집계는 `signals`에서 계산되어 검사됩니다.
- 예외에는 `owner`, `rationale`, `expires`가 필요합니다. **만료된 예외는 CI에서 경고가 아니라 검증 오류**입니다(fail-closed).
- 문자열은 비밀 패턴으로 스캔되며, 증거에는 참조만 담고 자격 증명은 담지 않습니다.

## Scorecard 어댑터

`import-scorecard.py`는 Scorecard v5 원본 출력을 기존 레코드에 반영하는 update 모드로 동작합니다. 전체 점수가 10/10이고 10 미만인 검사가 없을 때만 `pass`, 0이면 `fail`, 그 밖에는 `partial`이며, 결론이 난(`-1`이 아닌) 10 미만 검사는 각각 하나의 finding이 됩니다. `Security-Policy`, `Pinned-Dependencies`, `Signed-Releases`, `SBOM` 검사는 해당 신호가 없거나 `not-run`일 때만 채웁니다. 점수 `-1`(결정 불가)은 `not-run`이며 `pass`가 되지 않습니다. `provenance`에는 Scorecard 대응 항목이 없어 채우지 않습니다. 잘못된 입력(Scorecard JSON이 아님, 메이저 버전이 5가 아님, 점수 범위 밖 등)이면 아무것도 쓰지 않고 0이 아닌 코드로 종료합니다.

```bash
python3 templates/scripts/validate-security-readiness.py
python3 templates/scripts/generate-portfolio.py
```

## 현재 범위

첫 단계에서 스키마, 검증기, 테스트와 관찰 샘플 3개(`narwhal`, `kubemetal`, `clusterdeck`)를 정의했고, 재스캔 단계에서 `actions-pinning` 개선 후 `narwhal`과 `kubemetal`을 다시 관찰했습니다. Scorecard 단계에서 어댑터를 추가하고 세 샘플의 Scorecard 신호를 실제 Scorecard v5.6.0 출력(2026-10-15 실행)으로 바꿨으며, `dashboard.json`에 추가형 `security_readiness` 요약을 넣었습니다. SBOM, Sigstore, SLSA용 어댑터는 아직 범위 밖입니다.

## 원문 및 권위 소스 (Canonical Source)

- [Security Readiness Evidence Contract](https://github.com/dasomel/openforge/blob/main/docs/security-readiness-evidence.md)
- [보안 준비도 증거 (한국어)](https://github.com/dasomel/openforge/blob/main/docs/security-readiness-evidence-ko.md)
