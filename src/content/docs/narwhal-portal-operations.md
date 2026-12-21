---
title: 배포 및 운영
description: Multi-stage 프로덕션 컨테이너 빌드, 헬스 프로브와 GitOps 차트 기준 쿠버네티스 배포 구성.
project: Narwhal Portal
path: narwhal-portal/operations
order: 1203
lastModified: 2026-12-21
---

# 배포 및 운영

> 기준 버전: Narwhal Portal portal/v1.2.1 (2026-12-21, narwhal 저장소 portal/) · 2026-12-22 확인

Narwhal Portal의 프로덕션 배포 및 운영 기준입니다. 배포 매니페스트는 narwhal 저장소의 `gitops/charts/narwhal-platform/templates/narwhal-portal-k8s.yaml`에 있고 ArgoCD가 동기화합니다.

## 컨테이너 빌드 및 보안

- **Multi-Stage Dockerfile**: `portal/Dockerfile`은 `deps`(의존성 설치) → `builder`(`next build`) → `runner` 단계로 나뉘며, 런타임에는 Next.js `standalone` 출력과 정적 파일만 복사해 `node server.js`로 실행합니다. 베이스 이미지는 다이제스트로 고정한 `node:22-alpine`(1.2.0 기준 Node 22.24.0)이며, 1.2.0에서 쓰이지 않던 Bun 설치 단계를 제거해 의존성 설치는 pnpm(`pnpm install --frozen-lockfile`)만 남았습니다.
- **Non-Root 실행**: 이미지는 `nextjs` 사용자(UID 1001, 그룹 `nodejs` GID 1001)로 실행되고, Deployment는 `runAsNonRoot`, `readOnlyRootFilesystem`, 모든 capability 제거, 권한 상승 금지, `seccompProfile: RuntimeDefault`를 적용합니다. 쓰기가 필요한 `/tmp`와 `/app/.next/cache`는 `emptyDir`로 마운트합니다.
- **라이선스 고지**: `LICENSE`, `NOTICE`, `THIRD-PARTY-NOTICES.md`(`pnpm run notices`로 생성)를 이미지에 함께 넣습니다.
- **헬스 프로브 엔드포인트**: readiness는 설정 유효성과 Valkey 연결을 확인해 준비되지 않으면 503을 반환하는 `/api/health/ready`, liveness는 외부 의존성 없이 프로세스 상태만 보는 `/api/health/live`를 씁니다. 관리자 전용 `/api/health/dependencies`는 의존성 상태와 라이브 이벤트 파이프라인 지표를 제공합니다.

## 쿠버네티스 배포 구성

narwhal v1.6.0(2026-12-21) 차트의 `narwhal-portal` Deployment 주요 필드입니다(일부 생략). `portal/v1.2.0` 태그 커밋 시점의 차트는 이미지가 아직 `1.1.43`이었고, 1.2.0 핀은 narwhal v1.6.0에 들어갔습니다.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: narwhal-portal
  namespace: devtools
spec:
  replicas: 1
  template:
    spec:
      serviceAccountName: narwhal-portal
      securityContext:
        runAsNonRoot: true
        runAsUser: 1001
        runAsGroup: 1001
        fsGroup: 1001
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: narwhal-portal
          image: ghcr.io/dasomel/narwhal-portal:1.2.0
          imagePullPolicy: IfNotPresent
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: [ALL]
          ports:
            - containerPort: 3000
          envFrom:
            - secretRef:
                name: narwhal-portal-secrets
          resources:
            requests:
              cpu: 100m
              memory: 256Mi
            limits:
              cpu: 500m
              memory: 512Mi
          readinessProbe:
            httpGet:
              path: /api/health/ready
              port: 3000
            initialDelaySeconds: 10
            periodSeconds: 10
          livenessProbe:
            httpGet:
              path: /api/health/live
              port: 3000
            initialDelaySeconds: 15
            periodSeconds: 15
```

- **서비스와 라우팅**: `narwhal-portal` Service가 3000 포트를 노출하고, APISIX `ApisixRoute`가 `portal.<baseDomain>` 호스트를 이 Service로 연결합니다(기본 `https://portal.local.narwhal.internal`).
- **캐시**: 같은 `devtools` 네임스페이스에 `narwhal-portal-valkey`(narwhal v1.6.0 기준 `docker.io/valkey/valkey:9.2.2-alpine`, 다이제스트 고정, 1 replica)를 TLS와 ACL 사용자로 띄우며, NetworkPolicy로 포털 워크로드만 6379 포트에 접근하게 합니다. 영속성 없이(`--save ""`, `--appendonly no`, PVC 없음) 실행되는 cache-only 구성입니다.
- **승인 원장 (1.2.0)**: 노드 튜닝 승인 원장도 이 Valkey에 `agent-approval-ledger:<approvalId>` 키를 TTL 없이 쌓습니다. Valkey가 재시작되면 소비 이력이 사라져 단일 사용 보장도 그 수명 안으로 한정되며(#971), 키를 보관 정책에 따라 정리하면 정리된 승인 id가 다시 소비 가능해집니다. Valkey가 내려가 있으면 튜닝 적용은 503 `approval-store-unavailable`입니다.
- **RBAC (1.2.0)**: 포털 ClusterRole에 `policies.kyverno.io` 정책 6종의 `get`·`list`·`watch`와 `policyexceptions`의 `list`가 추가되었습니다. 차트에 함께 들어 있으며, 빠지면 Kyverno CEL 정책·예외 조회가 읽기 실패로 표시됩니다.
- **자격 증명 마운트**: Kubernetes API용(audience `https://kubernetes.default.svc.cluster.local`)과 OpenBao용(audience `vault`) projected SA 토큰을 각각 1시간 만료로 마운트하고, 프로바이더 자격 증명은 `/var/run/secrets/narwhal-portal/providers`에 읽기 전용으로 마운트합니다.
- **업그레이드**: 이미지 태그를 올리는 커밋을 GitOps 저장소에 반영하면 ArgoCD가 롤아웃합니다. 차트 주석은 `:latest`를 쓰면 매니페스트 diff가 없어 재배포되지 않는다고 기록합니다.

## 관측과 진단

- **분산 트레이싱**: `OTEL_ENABLED=true`이면 포털이 Node 런타임에서 OpenTelemetry NodeSDK를 시작해 자동 계측(fs 제외) 트레이스를 OTLP/HTTP로 보냅니다. 전송 주소 기본값은 `http://tempo.monitoring.svc.cluster.local:4318`, 서비스 이름 기본값은 `idp-portal`입니다.
- **설정 진단**: cluster-admin 전용 `/api/health/status`는 production 필수 변수 누락, `https://` 위반, 권장 의존성 URL 미설정과 각 의존성의 연결 여부를 보여 줍니다. readiness 실패 원인을 파드 로그 없이 확인할 때 씁니다.
- **이벤트 수신 지표**: `GET /api/events/ingest`(세션 또는 `X-Ingest-Secret`)는 외부 생산자 이벤트의 accepted/rejected/rate_limited 집계를 돌려줍니다.

환경 변수 전체 목록은 "설정 레퍼런스", 엔드포인트별 역할은 "API 레퍼런스" 문서를 참고합니다.
