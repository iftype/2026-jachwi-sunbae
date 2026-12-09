# 자취선배 소개

<img width="1293" height="544" alt="image" src="https://github.com/user-attachments/assets/930a33a9-0dac-4cfb-9f29-78fd61ba10d1" />

자취선배는 여러 플랫폼에서 찾은 매물 후보를 한곳에 모으고,  
방문 전/현장/계약 전 확인 내용을 사진과 메모로 기록해 비교하도록 돕는 임차인용 집 선택 도구입니다.

방을 보러 다니면 사진은 갤러리에, 메모는 메모장에, 나머지는 머릿속에 흩어집니다.  
자취선배에서는 살 동네를 찾고, 방을 보러 가서 체크리스트로 기록하고, 본 방들을 한 화면에서 비교할 수 있습니다.

<p align="center">
  <img width="774" height="436" alt="흩어진 사진·메모(BEFORE)와 자취선배 매물 목록(AFTER) 비교" src="https://github.com/user-attachments/assets/70cb7504-25b2-4e25-8ee0-9e7344c92ed8" />
</p>

🏠 [자취선배 바로가기](https://www.jachwi-sunbae.kr)

## 주요 기능

동네 찾기부터 방 기록, 방 비교까지 집을 고르는 흐름을 한 서비스 안에서 이어갑니다.

<table>
  <tr>
    <td align="center"><img width="280" alt="01 동네 찾기 — 회사까지 걸리는 시간과 환승 횟수로 찾아요" src="https://github.com/user-attachments/assets/795be29f-d80e-435f-86fb-317f1002aa34" /></td>
    <td align="center"><img width="280" alt="02 방 기록 — 매물 정보와 현장 체크리스트를 한곳에 남겨요" src="https://github.com/user-attachments/assets/1920867c-c258-4385-8cbe-874e581cf092" /></td>
    <td align="center"><img width="280" alt="03 방 비교 — 기록한 매물을 한눈에 보고 비교할 방을 골라요" src="https://github.com/user-attachments/assets/885c1946-d134-480a-9ad7-11d45d5dfa7a" /></td>
  </tr>
</table>

<table>
  <tr>
    <td align="center"><img width="400" alt="통근 조건으로 동네 찾기 — 출퇴근 장소와 최대 시간·환승 횟수를 설정해요" src="https://github.com/user-attachments/assets/1668f04d-7447-407c-b5b1-1bacc5c635b0" /></td>
    <td align="center"><img width="370" alt="AI로 매물 정보 자동 입력 — 캡처에서 보증금·월세·관리비 등을 읽어 채워요" src="https://github.com/user-attachments/assets/8a0a3803-138e-4705-8483-f180120d7588" /></td>
  </tr>
</table>

## 가설 검증

가설을 세우고 사용자와 직접 부딪혀 보며, 개선시켜왔습니다.

<img width="1893" height="667" alt="가설 검증 — CYCLE 1 자취 생활 전체에서 방 구하기로, CYCLE 2 체크리스트에 지도 추가, CYCLE 3 볼 방이 정해진 사람에서 방을 찾을 사람으로" src="https://github.com/user-attachments/assets/29ebd718-203b-4e97-aac0-3a86d006a058" />

## 시스템 아키텍처

### 현재 운영 구성 (2026-12-09)

개인 AWS 계정 `370478231524`, 서울 리전 `ap-northeast-2`의 단일 EC2에서 운영합니다. 별도 개발 서버와 성능 테스트 서버는 없습니다.

```mermaid
flowchart LR
    User["웹 브라우저 / React Native 앱"] --> DNS["가비아 DNS"]
    DNS --> Nginx
    subgraph EC2["EC2 t4g.small · Amazon Linux 2023 ARM64"]
        Nginx["Nginx · Let's Encrypt HTTPS"] --> Static["React 정적 파일"]
        Nginx --> Spring["Spring Boot · Java 21 · systemd · 127.0.0.1:8080"]
        Certbot["Certbot 자동 갱신"] --> Nginx
    end
    Spring --> RDS["RDS MySQL 8.4.13 · db.t4g.micro"]
    Spring --> S3["비공개 S3 · 사진 / 배포 산출물"]
    Spring --> Bedrock["Bedrock · Claude Sonnet 4.6 · EC2 Role"]
    Spring --> FCM["Firebase FCM"]
    Main["main push / PR merge"] --> CI["GitHub Actions · BE / FE / Markdown 검사"]
    CI --> OIDC["GitHub OIDC · 배포 역할"]
    OIDC --> S3
    OIDC --> SSM["SSM · 릴리스 전환 / health 및 commit 검증"]
    SSM --> EC2
```

- Frontend: <https://www.jachwi-sunbae.kr>, Backend: <https://api.jachwi-sunbae.kr>
- 기능 개발은 main 기반 작업 브랜치 → 리뷰 PR → main 병합 순서입니다. 병합은 자동 운영 배포를 시작합니다.
- 배포 실패 시 이전 정상 JAR·프론트엔드 산출물로 롤백합니다. DB·Flyway 마이그레이션은 자동으로 되돌리지 않습니다.
- [운영 배포·권한·인증서 관리](backend/docs/operations/deployment.md), [환경변수·Bedrock 모델](backend/docs/guides/environment-variables.md#bedrock-매물-이미지-분석), [롤백](backend/docs/operations/rollback.md)을 따릅니다.
- CodePipeline, CodeDeploy, ALB, ASG, CloudFront, Vault는 현재 운영 구성에 포함하지 않습니다. 기존 공유 AWS 리소스의 삭제 완료 여부는 별도 증빙으로 관리합니다.

<details>
<summary>이전 프로젝트 아키텍처 이미지 (이력 보존)</summary>

아래 이미지는 이전 프로젝트 설계를 보존한 자료이며 현재 운영 구성은 위 다이어그램을 기준으로 합니다.

### Server

<img width="2880" height="2386" alt="자취선배 서버 아키텍처" src="https://github.com/user-attachments/assets/ae32f3cd-0073-4eef-a965-23dcb9695f42" />

### Frontend

<img width="2400" height="1440" alt="자취선배 프론트엔드 아키텍처" src="https://github.com/user-attachments/assets/4cc4023c-0f1e-4180-842a-b5993bce154b" />

</details>

## 기술 스택

| 분야                 | 기술                                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Backend              | Java 21, Spring Boot 3.5, Spring JDBC, Flyway, Caffeine, Springdoc OpenAPI, Thymeleaf·OpenHTMLtoPDF, Firebase Admin |
| Frontend             | React 19, TypeScript, Webpack, React Router, TanStack Query, Emotion                                                |
| Mobile               | React Native, React Native WebView, Firebase Cloud Messaging, Notifee                                               |
| Database             | MySQL 8.4.13(Amazon RDS db.t4g.micro)                                                                               |
| Infra                | AWS VPC, EC2 t4g.small, RDS, 비공개 S3, Bedrock Sonnet 4.6, Nginx, systemd, 가비아 DNS, Let's Encrypt, Certbot      |
| Monitoring 도구·이력 | Prometheus, Grafana, Micrometer, Amazon CloudWatch, Amazon SNS, PostHog, Discord                                    |
| CI/CD                | GitHub Actions, AWS OIDC, SSM                                                                                       |
| Test·QA              | JUnit, Testcontainers, ArchUnit, Vitest, Testing Library, MSW, Storybook, Stryker, Playwright                       |

Prometheus·Grafana·CloudWatch·SNS는 기존 모니터링 도구와 이력을 포함합니다. 새 계정의 수집·경보 적용 여부는 [모니터링 문서](backend/docs/operations/monitoring.md)에서 구분합니다.

## 팀원 소개

<table>
  <tr>
    <td align="center"><a href="https://github.com/iftype"><img src="https://avatars.githubusercontent.com/u/107661542?v=4" width="120" alt="콘티" /></a></td>
    <td align="center"><a href="https://github.com/softmoca"><img src="https://avatars.githubusercontent.com/u/105472863?v=4" width="120" alt="모카" /></a></td>
    <td align="center"><a href="https://github.com/quddaz"><img src="https://avatars.githubusercontent.com/u/127312774?v=4" width="120" alt="쿠다" /></a></td>
    <td align="center"><a href="https://github.com/jeonwonjun"><img src="https://avatars.githubusercontent.com/u/84172525?v=4" width="120" alt="워넬" /></a></td>
  </tr>
  <tr>
    <td align="center"><b>콘티</b></td>
    <td align="center"><b>모카</b></td>
    <td align="center"><b>쿠다</b></td>
    <td align="center"><b>워넬</b></td>
  </tr>
  <tr>
    <td align="center"><a href="https://github.com/iftype">@iftype</a></td>
    <td align="center"><a href="https://github.com/softmoca">@softmoca</a></td>
    <td align="center"><a href="https://github.com/quddaz">@quddaz</a></td>
    <td align="center"><a href="https://github.com/jeonwonjun">@jeonwonjun</a></td>
  </tr>
  <tr>
    <td align="center">Frontend</td>
    <td align="center">Backend</td>
    <td align="center">Backend</td>
    <td align="center">Backend</td>
  </tr>
</table>
