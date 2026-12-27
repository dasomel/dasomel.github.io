---
title: "egovframe-boot-starters"
description: "Six community starters for eGovFrame 5.0 generation Spring Boot applications"
github: "https://github.com/dasomel?tab=repositories&q=egovframe-boot-starter"
tags: ["eGovFrame", "Spring Boot", "Java", "Spring AI", "Observability", "Security"]
order: 15
type: "own"
problem: "Access records, Korean block ciphers, LLM cross-cutting concerns, Log4j2 and MyBatis observability, public data API calls, and RAG evaluation get reimplemented in every project"
solution: "One independent Spring Boot starter repository per concern, so you install locally only what you need"
---

> Based on main of each repository (commits in the table below) · checked 2026-12-28

## Overview

This page covers six repositories. All are **personal/community implementations, not official distributions of the eGovFrame Center.** Their READMEs state that the groupId `org.egovframe.boot` is a namespace owned by the Center.

- None of the repositories has a GitHub release.
- They are not published to Maven Central. All are at `0.1.0-SNAPSHOT`, so you clone the source and install it locally with `mvn install`.
- The build files target Java 17 and Spring Boot 3.5.6. Repositories using Spring AI pin 1.0.1.

| Repository | Purpose | Commit (date) |
|---|---|---|
| [access-log](https://github.com/dasomel/egovframe-boot-starter-access-log) | Annotation-based access records with a hash chain | `b9b83d4` (2026-07-05) |
| [ai](https://github.com/dasomel/egovframe-boot-starter-ai) | Cross-cutting concerns for Spring AI | `bfc5222` (2026-07-02) |
| [korean-crypto](https://github.com/dasomel/egovframe-boot-starter-korean-crypto) | SEED and LEA encryption | `50cc548` (2026-07-02) |
| [observability](https://github.com/dasomel/egovframe-boot-starter-observability) | Log4j2, MyBatis, HikariCP, and JPA observability | `7b449d2` (2026-07-02) |
| [opendata](https://github.com/dasomel/egovframe-boot-starter-opendata) | Client for data.go.kr-style Open APIs | `5a44c17` (2026-07-02) |
| [rag-eval](https://github.com/dasomel/egovframe-boot-starter-rag-eval) | RAG evaluation utility without an LLM judge | `5a00e92` (2026-07-05) |

GitHub Actions CI is recorded as successful for each of these commits. Nothing was built or run while writing this page.

## Installation

```bash
git clone https://github.com/dasomel/egovframe-boot-starter-ai.git   # replace with the repository you need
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

For calls to methods annotated with `@EgovAccessLog`, it writes the actor, time, IP, data subject identifier, task, and result to the `EGOV_ACCESS_LOG` table over JDBC, linking each record to the previous one with a SHA-256 hash.

- It only provides capture, storage, and hash linking. It does not guarantee compliance with the Personal Information Protection Act or other law; required fields, retention, and review procedures are for the adopting organization to decide.
- Replacing or recomputing the whole store cannot be detected. There is no API that verifies a stored chain.
- The code has no lock or transaction between reading the previous hash and saving, so chain order under concurrent requests is not guaranteed.
- The `retention-years` setting performs no automatic deletion. The DDL was verified on H2; MySQL needs a different auto-increment clause.

## ai

It auto-wires advisors for call tracing, safeguards (blocked words and injection patterns), personal data masking, fallback, audit events, and token usage into `ChatClient`, and provides a prompt template manager.

- **Integration with a real LLM is not verified.** Only unit and slice tests and stub-based integration tests were run.
- Masking and injection detection are pattern matching, so false positives and misses are possible. It does not guarantee prevention of personal data leaks.
- Masking applies to the user message, and audit events for streaming calls carry no response text.
- It is pinned to `spring-ai-bom 1.0.1`; newer versions need separate verification.

## korean-crypto

It provides service beans around the SEED and LEA implementations in BouncyCastle. It does not implement the algorithms itself.

- Only CBC with PKCS7Padding is supported, and the output is `IV || ciphertext` in Base64. There is no integrity check such as a MAC.
- Key length is 128 bits for SEED and 128, 192, or 256 bits for LEA. The tests include checks against official test vectors.
- Key issuance, storage, rotation, and disposal are out of scope.
- It does not guarantee cryptographic module validation or compliance with security regulations. Do your own security review before production use.
- It is a separate module from the Center's `egovframe-boot-starter-crypto`.

## observability

It provides a bridge that copies traceId/spanId into the Log4j2 `ThreadContext`, MyBatis statement observations, HikariCP Micrometer metrics wiring, and Spring Data JPA repository observations.

- The bridge does not create traces; an active Tracer is required. JPA instrumentation needs AOP support.
- **Actual export to an OTLP backend (Zipkin, Tempo, and so on) is not verified.** The demo uses a console exporter only.
- With actuator, Hikari metrics can be duplicated, and the README recommends turning that setting off.

## opendata

It calls JSON APIs shaped as `response.header`/`response.body.items` with `WebClient`, normalizes a single-object `items.item` into a list, and retries with backoff on retryable result codes.

- **No end-to-end verification against the real data.go.kr API was done.** It is verified with WireMock tests only.
- Only JSON is supported; XML responses are not parsed.
- Retries follow the `resultCode` in the response; HTTP error statuses and timeout exceptions are not retried.
- `connect-timeout-ms` and `service-key-encoded` are declared as settings but are not used by the current code. `read-timeout-ms` is applied.

## rag-eval

A JUnit5 utility that computes recall@K, precision@K, MRR, and token-overlap faithfulness over a fixed golden QA corpus. Adapters for Spring AI `VectorStore` and `ChatClient` are optional.

- Faithfulness is a token ratio without morphological analysis, so answers using synonyms or inference can score low. It does not guarantee that answers are factual.
- The console demo uses in-memory stubs. The repository has no record of verification against a real vector database or LLM.

## Links

- **GitHub**: [Repository list](https://github.com/dasomel?tab=repositories&q=egovframe-boot-starter)
