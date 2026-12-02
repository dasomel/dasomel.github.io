---
title: "An award without a company badge: the 5th Korea AI·SW Engineer Award"
description: "Receiving the Electronic Times President's Award at the 5th Korea AI·SW Engineer Award as a community leader, alongside nine company executives and technology leads — five years of open source contribution and knowledge sharing that continued after a ministerial commendation."
pubDate: 2026-12-02
tags: ["Award", "Open Source", "eGovFrame", "OPDC", "Kubernetes", "AI Agent", "Community"]
projects: ["k-paas", "egovframe-launcher", "narwhal", "openforge", "kube-ready-box"]
image: "/images/story/ai-sw-award-2026.jpg"
featured: true
draft: false
---

On December 2, 2026, at the opening of the 11th Korea Software Fair "AI×Softwave 2026" at COEX in Seoul, I received the **Electronic Times President's Award at the 5th Korea AI·SW Engineer Award**.

> Coverage: Electronic Times (Korean), [[Photo] The faces of the 5th Korea AI·SW Engineer Award](https://www.etnews.com/20261202000423)

![Electronic Times President's Award at the 5th Korea AI·SW Engineer Award](/images/story/ai-sw-award-2026.jpg)

*The Electronic Times President's Award ceremony (Photo: Electronic Times)*

## "Community leader" next to my name

There were ten recipients this year. These are the affiliations and titles printed in the captions of the Electronic Times photo stories:

| Affiliation and title in the caption |
| --- |
| Executive Vice President, Doosan Robotics |
| Vice President, Autonomous a2z |
| Division Head, SDT |
| Head of Division, Duru Energy |
| Head of Research Lab, Wooyoung Medical |
| CTO, INTERX |
| Managing Director, Namu AX |
| Director, ICTWAY |
| CTO, GSnC |
| **Leader, OPDC (Open Platform Developer Community) — me** |

Nine of us were company executives or technology leads. Mine was the only name printed with a **community** instead of a company.

The award started in 2022, and this was its fifth year. While preparing the application I went through the official recipient lists for the first four years: all 31 recipients were affiliated with a company at the time. Counting this year, I am the only one of 41 recipients listed under a community.

The other recipients were recognized for building products, shipping them to customers and expanding overseas, and none of that is small. What matters most to me is that my application was filled **only with open source contribution and knowledge sharing**, not with work done for an employer, and that it was recognized on the same stage.

Pull requests sent after hours, seminar slides, and evenings spent debugging a mentee's build can count as a contribution to the industry. Now there is one precedent for that.

## Five years after the ministerial commendation

In December 2021 I received a commendation from the Minister of the Interior and Safety for helping spread the adoption of eGovFrame, Korea's e-Government standard framework. After a big award, activity often slows down, and I could have told myself that I had already made it.

I kept sending pull requests, giving talks and mentoring instead. This application focused on 2022 through 2026, and my code contributions actually grew in that period. In 2026 alone, 217 of my pull requests were merged across 19 official repositories, and I built and released new tools such as K-PaaS Lite and egovframe-launcher. Letters of appreciation, seminars and mentoring continued without a break before and after the commendation.

So I see this award less as recognition of a single achievement and more as recognition of **five years that did not stop after the commendation**. Keeping going after an award is harder than receiving one, which is why this one means more.

## The work behind the award

Here is a short summary, centered on what I wrote in the application.

**1. Code contributions to eGovFrame**
- In 2026, 217 pull requests were merged across 19 repositories in the official eGovFramework GitHub organization.
- I added a personal-data masking utility (EgovPiiMaskUtil) to the common components. It handles six patterns, including resident registration, phone and card numbers, without external dependencies, and ships with 34 unit tests.
- I replaced plaintext database passwords in the template deployment settings with environment variables, so that public-sector projects copying the templates do not carry a default password into production.
- I added Dockerfiles, docker-compose files and Kubernetes manifests to five templates so they can be deployed as containers out of the box.
- I added HWP, HWPX and DOCX readers to the AI RAG project, so administrative documents can feed retrieval-augmented generation without conversion.
- I received contribution letters of appreciation from the NIA eGovFrame Center five times (2021, 2022, 2023, 2025, 2026).

**2. Building and releasing developer tools**
- **K-PaaS Lite**: installs K-PaaS, which normally needs several servers, on a single PC with one `vagrant up`. Released under Apache 2.0 in 2024, for both x86 and Apple Silicon (ARM).
- **egovframe-launcher**: a GUI launcher for contributors who get stuck on JDK, Tomcat and database setup. It turns cloning, building and starting a project into a few clicks.
- Six Spring Boot starters and the launcher, seven projects in total, are listed in the eGovFramework organization's community project list (awesome-egovframe).

**3. Knowledge sharing and mentoring**
- I have spoken at eGovFrame Open Community technical and contribution seminars since 2014, and every year since 2021.
- I mentored the NIA eGovFrame contribution program from 2021 to 2025 and the K-PaaS competition from 2022 to 2025; a team I mentored won a special prize in 2023.
- I have spoken at OpenInfra Days Korea, Open Cloud Platform Summit and Kubernetes Korea meetups, and published every slide deck and the source code.
- I take part in the CloudBro "Ship to Production" technical review team.
- Since March 2026 I teach "SW Framework" as an adjunct professor at Tech University of Korea.

## And what I keep building on GitHub

Apart from eGovFrame, I keep developing open source on my own GitHub. This year, working with AI agents, I have been filling in the pieces a Kubernetes platform needs, one open source project at a time. Centered on the internal developer platform [Narwhal](https://github.com/dasomel/narwhal), including [Kube-Ready-Box](https://github.com/dasomel/kube-ready-box), [NFS Quota Agent](https://github.com/dasomel/nfs-quota-agent), [ClusterDeck](https://github.com/dasomel/clusterdeck) and [OpenForge](https://github.com/dasomel/openforge), I published 17 new repositories in 2026 alone.

Building them taught me a lot:

- In Narwhal, every integration failure is recorded and turned into a check that it has not come back. The incident log has passed 600 entries.
- Kube-Ready-Box rescans its published images for vulnerabilities every day and rebuilds when something turns up. When Vagrant Cloud, where the images lived, shut down, I moved distribution to GitHub myself.
- The Harbor arm64 fork I started after Bitnami's free images ended was retired without regret once upstream shipped official arm64 support.

Publishing brings people in. As of November, seven outside developers had left seven contributions.

- A Figma mockup an outside developer designed for the OpenForge portfolio dashboard became the live dashboard.
- A docs pull request adding a staged verification guide was merged into Narwhal.
- A user reported that Kube-Ready-Box would not boot under VirtualBox on an Apple Silicon Mac; we reproduced it and found a workaround together, and it led to a fix in the image template.
- The maintainer of CuMetal, which KubeMetal builds on, offered to help when issues come up.
- Three outside developers commented on the design of agent execution permissions and approvals, and part of that was reflected in a shared design record (ADR).

Most of the design discussions are still open; nothing has been adopted or agreed as a collaboration yet.

I shared this work at the Kubernetes Korea meetup in October and the AWSKRUG Connect meetup in November. ([talk notes](/en/posts/k8s-platform-vertical-2026/), [OSS overview](https://cne.io.kr/oss/))

## More than ten years in the community

It has been over ten years since I took on leading roles in the eGovFrame Open Community and OPDC in December 2015. It started with a development environment I built from day one to be published, so other developers could use it as is. When I presented it at a seminar, the response was better than I expected: after the 2016 and 2018 seminars, emails kept arriving asking whether I could share it. That showed me that what I publish does reach the people who need it, and it is why I keep publishing what I build.

Open source contribution is easy to overlook. A merged pull request is one line in a commit log, and a build error solved during mentoring often leaves no record at all. So I hope this award means more to people walking the same path than to me. I hope it becomes evidence that steady contribution can be recognized even without a company title and even when it is not part of anyone's job.

## Thank you

Thank you to the eGovFrame Open Community and OPDC leaders who contributed and reviewed alongside me, the NIA eGovFrame Center, OPA and the CloudBro community. The developers who asked questions at seminars and filed issues kept these tools improving. Thanks also to the Korea AI·SW Industry Association and Electronic Times for the award, and to my family for the weekends and nights.

I will keep sending pull requests, publishing seminar materials, and helping first-time contributors get through their first build.

---

**Links**
- Electronic Times photo story (Korean): https://www.etnews.com/20261202000423
- K-PaaS Lite: https://github.com/dasomel/k-paas
- egovframe-launcher: https://github.com/dasomel/egovframe-launcher
- awesome-egovframe: https://github.com/eGovFramework/awesome-egovframe
- Narwhal: https://github.com/dasomel/narwhal
- OpenForge: https://github.com/dasomel/openforge
- OSS overview: https://cne.io.kr/oss/
