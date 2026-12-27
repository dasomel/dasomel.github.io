---
title: "egovframe-boot-starters"
description: "eGovFrame 5.0 세대 Spring Boot 애플리케이션을 위한 커뮤니티 스타터 6종"
github: "https://github.com/dasomel?tab=repositories&q=egovframe-boot-starter"
tags: ["eGovFrame", "Spring Boot", "Java", "Spring AI", "Observability", "Security"]
order: 15
type: "own"
problem: "접속기록, 국산 블록암호, LLM 호출 횡단관심사, Log4j2·MyBatis 관측, 공공데이터 API 호출, RAG 평가를 프로젝트마다 다시 구현하게 됨"
solution: "관심사별로 독립된 Spring Boot 스타터 저장소를 만들어 필요한 것만 로컬에 설치해 사용"
---

> 기준: 저장소별 main(아래 표의 커밋) · 2026-12-28 확인

## 프로젝트 소개

여섯 저장소를 묶은 페이지입니다. 모두 **개인/커뮤니티 구현이며 표준프레임워크 센터의 공식 배포가 아닙니다.** groupId `org.egovframe.boot`는 README가 센터 소유 네임스페이스라고 밝힌 것입니다.

- GitHub 릴리스가 있는 저장소는 없습니다.
- Maven Central에 배포되지 않습니다. 버전은 모두 `0.1.0-SNAPSHOT`이고, 소스를 내려받아 `mvn install`로 로컬 저장소에 설치해야 합니다.
- 빌드 파일 기준 Java 17, Spring Boot 3.5.6입니다. Spring AI를 쓰는 저장소는 1.0.1입니다.

| 저장소 | 용도 | 커밋 (날짜) |
|---|---|---|
| [access-log](https://github.com/dasomel/egovframe-boot-starter-access-log) | 어노테이션 기반 접속기록과 해시체인 | `b9b83d4` (2026-07-05) |
| [ai](https://github.com/dasomel/egovframe-boot-starter-ai) | Spring AI 횡단관심사 | `bfc5222` (2026-07-02) |
| [korean-crypto](https://github.com/dasomel/egovframe-boot-starter-korean-crypto) | SEED·LEA 암복호화 | `50cc548` (2026-07-02) |
| [observability](https://github.com/dasomel/egovframe-boot-starter-observability) | Log4j2·MyBatis·HikariCP·JPA 관측 | `7b449d2` (2026-07-02) |
| [opendata](https://github.com/dasomel/egovframe-boot-starter-opendata) | 공공데이터포털 형식 Open API 클라이언트 | `5a44c17` (2026-07-02) |
| [rag-eval](https://github.com/dasomel/egovframe-boot-starter-rag-eval) | LLM-judge 없는 RAG 평가 유틸 | `5a00e92` (2026-07-05) |

각 커밋의 GitHub Actions CI는 성공으로 기록되어 있습니다. 이 페이지를 작성하면서 직접 빌드하거나 실행하지는 않았습니다.

## 설치

```bash
git clone https://github.com/dasomel/egovframe-boot-starter-ai.git   # 필요한 저장소로 바꿉니다
cd egovframe-boot-starter-ai
mvn install
```

```xml
<dependency>
    <groupId>org.egovframe.boot</groupId>
    <artifactId>egovframe-boot-starter-ai</artifactId>
    <version>0.1.0-SNAPSHOT</version>
</dependency>
```

## access-log

`@EgovAccessLog`가 붙은 메서드 호출의 접속자, 시각, IP, 정보주체 식별자, 업무, 결과를 JDBC로 `EGOV_ACCESS_LOG` 테이블에 적재하고, 각 레코드에 직전 레코드의 SHA-256 해시를 연결합니다.

- 캡처·저장·해시 연결 수단만 제공합니다. 개인정보보호법 등 법령 준수를 보장하지 않으며, 필수 항목·보존기간·열람 절차는 사용 기관이 판단해야 합니다.
- 저장소 전체를 교체하거나 다시 계산하면 탐지할 수 없습니다. 저장된 체인을 검증하는 API는 없습니다.
- 직전 해시 조회와 저장 사이에 잠금이나 트랜잭션 처리가 코드에 없어, 동시 요청의 체인 순서는 보장되지 않습니다.
- `retention-years` 설정은 자동 파기를 수행하지 않습니다. DDL은 H2로 검증했고 MySQL은 자동증가 구문을 바꿔야 합니다.

## ai

`ChatClient`에 호출 추적, safeguard(금칙어·인젝션 패턴), 개인정보 마스킹, 폴백, 감사 이벤트, 토큰 사용량 advisor를 자동 배선하고 프롬프트 템플릿 매니저를 제공합니다.

- **실제 LLM 연동은 검증되지 않았습니다.** 단위·슬라이스 테스트와 스텁 기반 통합 테스트만 수행했습니다.
- 마스킹과 인젝션 탐지는 패턴 매칭이라 오탐과 미탐이 있을 수 있습니다. 개인정보 유출 방지를 보장하지 않습니다.
- 마스킹 대상은 user 메시지이며, 스트리밍 호출의 감사 이벤트에는 응답 텍스트가 담기지 않습니다.
- `spring-ai-bom 1.0.1` 기준이며 상위 버전은 별도 검증이 필요합니다.

## korean-crypto

BouncyCastle의 SEED와 LEA 구현을 감싼 서비스 빈을 제공합니다. 알고리즘을 직접 구현하지 않습니다.

- CBC + PKCS7Padding만 지원하고 결과는 `IV || 암호문`을 Base64로 인코딩한 값입니다. MAC 같은 무결성 검증은 없습니다.
- 키 길이는 SEED 128비트, LEA 128·192·256비트입니다. 테스트에는 공식 테스트 벡터 대조가 포함되어 있습니다.
- 키 발급·보관·교체·폐기는 범위 밖입니다.
- 암호 모듈 검증이나 보안 규정 준수를 보장하지 않습니다. 운영 도입 전 자체 보안 검토가 필요합니다.
- 센터의 `egovframe-boot-starter-crypto`와는 별개 모듈입니다.

## observability

Log4j2 `ThreadContext`로 traceId/spanId를 옮기는 브릿지, MyBatis statement observation, HikariCP Micrometer 메트릭 연결, Spring Data JPA 레포지토리 observation을 제공합니다.

- 브릿지는 트레이스를 만들지 않으며 이미 활성화된 Tracer가 필요합니다. JPA 계측은 AOP 지원이 필요합니다.
- **OTLP 백엔드(Zipkin, Tempo 등)로의 실제 전송은 검증되지 않았습니다.** 데모는 콘솔 exporter만 사용합니다.
- actuator 환경에서는 Hikari 메트릭이 중복될 수 있어 해당 설정을 끄는 것을 README가 권장합니다.

## opendata

`response.header`/`response.body.items` 구조의 JSON 응답을 `WebClient`로 호출하고, 단일 객체로 오는 `items.item`을 목록으로 정규화하며, 재시도 가능한 결과코드에 backoff 재시도를 적용합니다.

- **실제 공공데이터포털 API에 대한 End-to-End 검증은 하지 않았습니다.** WireMock 테스트로만 검증했습니다.
- JSON만 지원하며 XML 응답은 파싱하지 않습니다.
- 재시도는 응답의 `resultCode`에 따른 것이며, HTTP 오류 상태나 타임아웃 예외는 재시도 대상이 아닙니다.
- `connect-timeout-ms`와 `service-key-encoded`는 설정 항목으로 선언되어 있지만 현재 코드에서 사용되지 않습니다. `read-timeout-ms`는 적용됩니다.

## rag-eval

고정된 골든 QA 코퍼스로 recall@K, precision@K, MRR과 토큰 일치 기반 faithfulness를 계산하는 JUnit5용 유틸입니다. Spring AI의 `VectorStore`·`ChatClient` 어댑터는 선택 사항입니다.

- faithfulness는 형태소 분석 없는 토큰 비율이라 동의어나 추론한 답변을 낮게 평가할 수 있습니다. 답변의 사실성을 보장하지 않습니다.
- 콘솔 데모는 인메모리 스텁을 사용합니다. 실제 벡터DB·LLM과의 연동을 검증한 기록은 저장소에 없습니다.

## 관련 링크

- **GitHub**: [저장소 목록](https://github.com/dasomel?tab=repositories&q=egovframe-boot-starter)
