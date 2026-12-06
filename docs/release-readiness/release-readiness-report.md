# Langslate Release A - Original-Scope Corrections

Report date: 2026-12-05
Branch: `handover/final-scope-corrections`
Baseline commit: `c678ce5` (`fix(365): secure public landing auth controls`)
Production-aligned refs at inspection: local `main`, `origin/main`, and `origin/HEAD` all pointed to `c678ce5`
Final recommendation: **GO — release verification complete; deployment still requires explicit authorization**

## 1. Baseline

The requested handover branch already existed and was checked out at the same commit as `main` and `origin/main`. It contained preserved uncommitted work in:

- `components/corporate/CorporateSept14Landing.tsx`
- `components/shared/LoadingState.tsx`
- `components/shared/ProductExperienceFrame.tsx`
- `tests/product-runtime.test.mjs`
- `tsconfig.tsbuildinfo`

The first four files were relevant partially implemented corrections and were audited rather than replaced. `tsconfig.tsbuildinfo` was already modified at baseline and remains outside the intended release source changes. Existing untracked `docs/admin-persistence-*` files were not changed.

Initial checks against the preserved work-in-progress:

- TypeScript: PASS (`npx tsc --noEmit`)
- Automated tests: PASS (27/27)

The deployed product roots and main hub returned HTTP 200 during baseline inspection. The public Corporate production page still rendered an application-added 1 px border and 24 px outer radius around the client source.

## 2. Correction status

| Correction | Status | Summary |
|---|---|---|
| FIX-001 Corporate landing borders | **COMPLETE AND VERIFIED** | Removed the React iframe wrapper's border and radius; client HTML remains byte-identical to the September 14 source. |
| FIX-002 Authentication transitions | **COMPLETE AND VERIFIED** | Added branded loading/error/expired-session/logout states. Client marked all 20 manual authentication checks passed across the four apps. QA URLs and browser records identify the tested frontend as local (`http://<product-host>:3000`), distinct from the separately recorded production HTTPS pages. |
| FIX-003 Academy title reconciliation | **COMPLETE AND VERIFIED** | Rebuilt the authoritative catalog from 553 source files, mapped all 552 workspace rows uniquely, and corrected 295 runtime display titles without changing identifiers, paths, order, or content. |
| FIX-004 Langslate 365 replacement | **COMPLETE AND VERIFIED** | Integrated the user-confirmed source byte-for-byte. Existing protected route and Supabase session check remain in place; course interactions and desktop/mobile layout were browser-checked. The client-marked local authentication matrix also passed. |
| FIX-005 Regression/release readiness | **COMPLETE AND VERIFIED** | Final full test suite (28/28), TypeScript check, production build (234/234 pages), browser evidence, and user-marked authentication matrix passed. |

### Additional client correction: main-app product launch tabs (2026-12-05)

Requirement: launching Langslate Corporate, Academy, Flow, or 365 from the main application must open the existing public product landing URL in a new tab while leaving the main application open.

Root cause: the four product sidebar entries resolve to their existing custom-domain landing URLs, but the shared `NavLink` rendered every entry as an ordinary same-tab Next.js link.

Implementation: `components/shared/AppShell.tsx` now applies native `target="_blank"` and `rel="noopener noreferrer"` only when a navigation item is a product launch (`item.product`). Product destination URLs and the product host map are unchanged. All internal navigation items and auth redirects retain their existing same-tab behavior.

Verification: `node --test tests/domain-routing.test.mjs` passed 13/13 tests. The updated focused assertions cover all four product navigation entries, destination URLs, and conditional `target`/`rel` attributes. Follow-up real browser clicks against the locally running development server also passed for all four links:

| Main-app control | Browser result |
|---|---|
| Langslate Corporate | Opened `langslatecorporate.com/` in a separate tab |
| Langslate Academy | Opened `langslateacademy.com/` in a separate tab |
| Langslate Flow | Opened `langslateflow.com/` in a separate tab |
| Langslate 365 | Opened `langslate365.com/` in a separate tab |

After each click, the original `http://localhost:3001/dashboard` tab remained open and selectable. The existing main dashboard contains no Corporate/Academy/Flow/365 cards or buttons; its Quick Launch cards are internal tools. The shared sidebar is the main-app platform launcher on desktop and mobile. The admin Application Directory has a separate set of four product launch cards and now uses the same new-tab behavior. No JavaScript navigation handler intercepted these links. Auth redirects and internal links are unchanged.

Server note: at verification start, port 3000 was occupied but did not accept HTTP connections. `npm run dev` launched the current worktree on port 3001; the authenticated dashboard rendered there and the browser-click checks above used that server. No production or OAuth configuration was changed.

## 3. Root causes and implementation

### FIX-001

Root cause: `CorporateSept14Landing` wrapped the client source in a Tailwind border and 24 px radius. The embedded HTML itself is byte-identical to `Migration effort files/Sept 14 migration/LANGSLATE CORPORATE LANDING.html` (SHA-256 `a6525040941ab104601e16162c7580b7d0846285cd7e4b1a1248a4eefd554018`), so the discrepancy came from the application wrapper.

Implementation: removed only the wrapper border and radius and made the iframe a block element. No client HTML, typography, colors, content, functionality, or global CSS changed.

Verification:

- Production before: `border-top-width: 1px`, `border-radius: 24px`.
- Release candidate after: `border-top-width: 0px`, `border-radius: 0px`.
- Desktop, tablet, and mobile: no horizontal overflow and no broken in-frame images.
- Automated regression assertion prevents reintroducing the wrapper border.

### FIX-002

Root cause: the shared protected product iframe was rendered immediately with no application-owned loading or error surface. Slow iframe loads and protected endpoints returning the plain `Authentication required.` response could therefore appear blank or visually incomplete even though the outer auth guard and OAuth callback already had visible messages.

Implementation:

- Added a `loading -> slow -> error/ready` state model to `ProductExperienceFrame`.
- Added branded loading copy for each product, an 8-second slow-state message, a 25-second recoverable error state, and retry.
- Kept the iframe hidden and non-interactive until ready.
- Detects the existing same-origin 401 body and returns the user to `/auth` with the exact protected route in `next`.
- Shows `Signing out securely...` during the existing Supabase logout flow.
- Reused and made `LoadingState` accessible with `role=status` and `aria-live=polite`.
- Did not modify Google screens, Supabase architecture, route boundaries, or access checks.

Verification completed:

- All four protected routes showed `Checking session...` before redirecting unauthenticated users to the correct product-specific `/auth?next=...` URL.
- All four protected assets returned HTTP 401 with `Authentication required.` without a session.
- All four callback routes showed `Signing you in...`; a callback with no OAuth code returned to the correct auth error URL without a loop.
- All four public landing actions routed to their correct protected destination through auth.
- All four workspace overlays were rendered in an isolated local browser harness with a non-production fake session and delayed iframe response.
- A Corporate-host request for Academy was redirected to the Corporate root, confirming route isolation.

Final manual authentication verification: the client marked all 20 checks passed across the four products. The retained URL evidence points to the local frontend (`http://<product-host>:3000`); the exact checklist rows are not in the repository. This closes the auth-transition release gate. It does not claim separate authenticated content interactions beyond those user-marked authentication checks.

### FIX-003

Root cause: the original 552-row Academy workspace manifest derived many display titles from filenames, while the authoritative generated catalog derives titles from each client-supplied HTML `<title>`. The existing runtime adapter reconciled content URLs but did not reconcile display titles.

Implementation: the server now includes the authoritative Academy title in the existing identity map, and the Academy-only adapter replaces the display title while mapping the content URL. Corporate title behavior is unchanged.

This preserves:

- Original workspace row IDs.
- Filename/content identity.
- R2 content keys and URLs.
- Ordering.
- Local progress storage keys and migration behavior.
- Lesson HTML content.

The four reported examples now resolve to the source-backed titles:

- `B2_Lesson59_FinTechCompanies.html` -> `The Rise of FinTech Companies`
- `B2_Lesson60_SalesStrategies.html` -> `Sales Strategies in Competitive Markets`
- `B2_Lesson61_WorkplaceConflict.html` -> `Workplace Conflict Resolution`
- `B2_Lesson62_FinancialLiteracy.html` -> `Financial Literacy for Professionals`

### FIX-004

The client confirmed `/Users/soufimacmini/Documents/Client Projects /Brice Gadeau/265 file/Langslate_265_P.html` as the replacement (SHA-256 `4cf2172f1f5fb62e6e4a0c3266a46c3400a384f8c7fa928512e82f040a283120`). It was copied byte-for-byte to `content-library/langslate-365/course.html` (5,417,010 bytes); the original file was not modified. Its 365 lesson records, inline logos/art, course data, and course interactions are present. The only external asset references are Google Fonts; course images are embedded data URLs.

The existing authenticated `/apps/365/course` route and public landing remain unchanged. The content route continues to verify the Supabase user before serving the course. The source Log Out handler pointed to a sibling `Langslate_365_Landing.html`; the existing server injection now overrides that handler to send the existing sign-out message to the parent app, which performs Supabase logout. No other source behavior was rewritten.

Browser verification covered desktop 1440px and responsive mobile 390px. At 390px, document and body widths equal the viewport. Day 1 to Day 2 navigation, vocabulary reveal, and timer start worked in Chrome. The built app returned `Authentication required.` for an unauthenticated course content request. Google-authentication/session/logout checks are covered by the client's 20/20 manual auth matrix; separate authenticated course-interaction replay is not claimed.

## 4. Files changed

Application/test changes:

- `components/corporate/CorporateSept14Landing.tsx`
- `components/shared/LoadingState.tsx`
- `components/shared/ProductExperienceFrame.tsx`
- `content-library/langslate-365/course.html` (FIX-004 confirmed client source)
- `lib/productContentSecurity.mjs` (route original course logout through Supabase host sign-out)
- `lib/productRuntimeServer.ts`
- `lib/standaloneLessonMapping.mjs`
- `tests/product-runtime.test.mjs`

Release evidence added under `docs/release-readiness/`:

- `release-readiness-report.md`
- `academy-title-reconciliation.json`
- `academy-title-reconciliation.csv`
- `browser-qa.json`
- `auth-transition-qa.json`
- Screenshot evidence under `screenshots/`
- No FIX-004 screenshot file was saved; the local browser rendering was visually inspected and viewport widths recorded.

No database, environment, credential, DNS, storage permission, dependency, or infrastructure file was changed. Nothing was pushed, merged, or deployed.

## 5. Academy reconciliation

| Measure | Result |
|---|---:|
| Authoritative source lessons checked | 553 |
| Original workspace rows checked | 552 |
| Workspace rows mapped uniquely | 552 |
| Display-title discrepancies found | 295 |
| Display-title corrections applied | 295 |
| Duplicated `LessonNN` prefixes corrected | 85 |
| Missing/ambiguous mappings | 0 |

Discrepancies by level:

| Level | Corrections |
|---|---:|
| A0 | 6 |
| A1 | 55 |
| A2 | 20 |
| B1 | 72 |
| B2 | 100 |
| C1 | 42 |

The generated Academy catalog rebuilt from the September 10 source is byte-identical to the committed catalog (SHA-256 `77cd857fca719aa7d99c8406ac7ff57dcf667e415bc6b5cecb2cbbcb545a22d3`). The source contains `academy/c1/c1-brazil.html`, which is present in the 553-entry catalog but was never part of the original 552-row client workspace manifest. It remains available to the catalog-backed application; the original workspace manifest was not expanded because this release is a title reconciliation and must preserve client ordering/identifiers.

The complete 295-row discrepancy list is in `academy-title-reconciliation.csv`.

## 6. Screenshot evidence

Corporate border:

- `screenshots/corporate-border-before-production-desktop.png`
- `screenshots/corporate-border-after-desktop.png`
- `screenshots/corporate-border-before-production-mobile.png`
- `screenshots/corporate-border-after-mobile.png`

Authentication workspace loading states:

- `screenshots/auth-transition-corporate.png`
- `screenshots/auth-transition-academy.png`
- `screenshots/auth-transition-flow.png`
- `screenshots/auth-transition-365.png`

## 7. Automated verification

Final results:

- `npx tsc --noEmit`: PASS
- Baseline `node --test tests/*.test.mjs`: PASS, 27/27 (before FIX-004)
- Baseline `npm run build`: PASS (before FIX-004)
- Next.js optimized production build: 234/234 static pages generated; compilation, lint/type validation, page-data collection, and build traces completed.
- `git diff --check`: PASS
- FIX-004 follow-up: `npx tsc --noEmit` PASS; `node --test tests/*.test.mjs` PASS, 28/28; `npm run build` PASS (234/234 static pages); `git diff --check` PASS.
- Academy source rebuild: PASS, 4,607 total canonical records, 553 Academy, zero catalog problems/collisions; regenerated Academy catalog byte-identical.
- Safe AI/admin access checks: `/api/lesson/generate` returned 401, `/api/simulation/message` returned 401, `/admin` redirected to auth, and `/api/admin/access` returned `{ "isAdmin": false }`. No paid AI call or production mutation occurred.

## 8. Browser/manual verification

Prior automated browser checks used Chrome 158 against the local optimized production build.

Passed previously:

- Corporate, Academy, Flow, and 365 public landing pages at 1440x1000, 834x1112, and 390x844.
- Main hub returned 200 with no horizontal overflow.
- No broken images were detected inside any public landing iframe.
- Correct landing-to-auth routing for all four products.
- Correct unauthenticated redirects and 401 protection for all four products.
- Correct callback transition and failure routing with a deliberately missing OAuth code.
- Correct wrong-product route isolation.
- Visible workspace-loading overlays for Corporate, Academy, Flow, and 365.

Observed baseline issue:

- `/favicon.ico` returns 404 and produces the only public-page console error. The same 404 is present on the deployed production domains, so it is not introduced by this release. It was not changed because it is outside the targeted corrections.

FIX-004 follow-up manual browser check used Chrome 158 on the integrated HTML file in desktop and 390px responsive mode. Day 2 navigation, vocabulary reveal, and timer start worked. The local protected content URL returned `Authentication required.` without a session. The 390px layout had no horizontal overflow (document/body width 390px). This direct-file visual check does not exercise Supabase or runtime script injection. An earlier local run logged `Invalid Refresh Token: Refresh Token Not Found` while the protected route still denied access; this was consistent with a stale local session. The later user-marked local auth matrix passed; the browser QA artifact contains no page errors or failed requests.

The client subsequently marked 20 manual authentication checks passed across all four products. Those marks supersede the earlier pending-auth notes in this section; see section 13 for the local-origin provenance and evidence limitation.

Separate non-authentication exercises not represented by those marks and not newly claimed here:

- Flow microphone/conversation practice.
- Authorized administrative write actions.
- Successful paid AI lesson-generation or simulation responses (not called to avoid unnecessary API charges).

These product features were not changed by the corrections under review. Authentication guards and non-destructive access denials are covered by the browser QA and automated tests.

## 9. Blockers and unverified functionality

FIX-004 source dependency is resolved. No architectural compatibility blocker was found. The prior real-account authentication gate is now closed based on the client's 20/20 manual pass marks and local-origin QA records described in section 13.

## 10. Risks

- The new frame error classification relies on the existing same-origin protected endpoints' exact plain-text responses. Those responses are covered by tests and were observed locally; changing them later requires updating the frame handling.
- Very slow iframe loads show a retry state after 25 seconds. A later successful iframe `load` still transitions to the product experience.
- The original Academy workspace has 552 rows while the authoritative catalog has 553. The additional Brazil lesson remains catalog-only by design; confirm whether the client expects it to appear in the original standalone workspace in a future scope.
- The missing favicon remains a low-severity pre-existing console/network defect.
- The repository stores aggregate/local browser evidence, not the individual 20-row manual checklist; the pass marks are client-provided.
- Local `.env.local` points the locally served frontend at a remote Supabase host and contains a service-role variable. The inspected artifacts do not establish whether that Supabase project is production or nonproduction. Do not repeat tests that create/change data against it without confirming the intended project. The service-role value was not found in `.next/static` or the changed tracked files.

## 11. Recommended deployment and rollback

Deployment procedure after final review:

1. Run `git diff --check`, `node --test tests/*.test.mjs`, `npx tsc --noEmit`, and `npm run build` on the reviewed release snapshot.
2. Obtain explicit authorization before staging/committing, merging, or deploying. Stage only the intended Release A files; keep the separate December audit, proposed admin persistence documents, and pre-existing `tsconfig.tsbuildinfo` change out unless separately requested.
3. Promote the reviewed Vercel release to the existing main/custom-domain target, then perform a read-only production smoke test.

Rollback procedure:

1. Redeploy the prior Vercel deployment corresponding to `c678ce5`, or promote the immediately previous known-good deployment.
2. Confirm all five public roots and unauthenticated protected-route redirects.
3. No database rollback, R2 rollback, credential change, or DNS change is required for the current correction set because it introduces none.

## 12. Final recommendation

**GO.** All original-scope corrections are implemented and verified for release. The client's 20/20 authentication pass marks are tied to local frontend URLs, not production domain URLs. Full automated tests, TypeScript validation, and production build pass. Known non-blocking issue: existing favicon 404. Do not deploy until the client explicitly authorizes it; see section 13 for the remote Supabase environment caveat and rollback target.

## 13. Final verification addendum (2026-12-05)

### Authentication evidence provenance

The client reports all 20 manual authentication checks passed across Corporate, Academy, Flow, and 365. The stored `auth-transition-qa.json` records each product transition at `http://<product-host>:3000/...`; `browser-qa.json` records product roots, protected redirects, OAuth callback transitions, and auth-entry routing at the same local HTTP origin. The QA JSON separately labels production comparisons with `https://<product-domain>/`. Port 3000 and the explicit HTTP scheme distinguish the tested frontend from the existing production domains. Accordingly, the 20 manual passes are accepted as local-build verification, not production verification. The individual 20 checklist rows were not saved in the repository, so the report retains the client's pass attestation rather than claiming independent replay of all steps.

The local frontend uses a configured remote Supabase URL. Its project environment (production vs nonproduction) could not be determined from safe local configuration inspection; no URL or key value is included in this report. Authentication UI/routing was tested on the local build, but do not infer that the Supabase backend was nonproduction. No OAuth configuration or credentials were changed. A targeted scan found no credential patterns in the 12 changed tracked files, and the configured service-role value was absent from `.next/static`.

### Automated and build verification

- `node --test tests/*.test.mjs`: **PASS, 28/28**.
- `npx tsc --noEmit`: **PASS**.
- `npm run build`: **PASS**, optimized production build and 234/234 static pages generated.
- `git diff --check`: **PASS**.
- Existing regression tests confirm product host isolation, auth redirect destinations, unauthenticated protected content denial, 365 sign-out messaging, Academy title/key mapping, and new-tab launch behavior.

### Browser error indicator

Stored browser QA reports no page errors or failed requests. Its console errors are HTTP 404s for the pre-existing `/favicon.ico`; protected-content 401s occur in deliberate unauthenticated checks and are expected. The local dev server log shows successful compilation and no runtime/build error. The visible Next.js Dev Tools affordance is a development-only tool. The observed indicator is not evidence of a release-blocking application defect; the favicon remains a low-severity pre-existing issue and was not changed.

### Scope, branch, target, and rollback

- Current branch: `handover/final-scope-corrections`; HEAD: `c678ce5`.
- Local `main`, `origin/main`, and `origin/HEAD` also point to `c678ce5`; this is the production-aligned deployment baseline, not a deployed release of the uncommitted corrections.
- The worktree remains uncommitted. It includes Release A changes, the separately requested December audit documents under `docs/december-audit/`, proposed admin persistence docs, and a pre-existing generated `tsconfig.tsbuildinfo` modification. Preserve all; stage only approved Release A files later.
- Recommended rollback: redeploy/promote the prior known-good Vercel deployment corresponding to `c678ce5`; no database or infrastructure rollback is part of these corrections.
- No commit, push, merge, or deployment has occurred.

## 14. Production release record (2026-12-05)

This section supersedes the pre-release branch, worktree, and deployment statements immediately above.

- Release commit: `eff1f93d1c251554c627b9dd346b7f25f7b5fb50` (`fix: complete original Langslate release corrections`), pushed to `main` after confirming remote `main` was still at `c678ce5`.
- Vercel deployment: `dpl_H4PGUV7KZh8nT4f5GJVuvY8tBTMy`, **READY**, production target; URL: `https://ai-business-english-mrnzonvag-soufis-projects-6b582ebf.vercel.app/`. The prior deployment for `c678ce5` remains **READY** at `https://ai-business-english-oqde0p87d-soufis-projects-6b582ebf.vercel.app/`.
- Read-only HTTP smoke checks returned 200 for `https://ai-business-english.vercel.app/` and the roots of `langslatecorporate.com`, `langslateacademy.com`, `langslateflow.com`, and `langslate365.com`. The four application route URLs responded, but HTTP checks alone do not verify authenticated access or rendered course/application behavior.
- Production browser-click verification of the four new-tab launch controls remains pending because browser access was unavailable in this release session. The previously recorded local browser clicks passed for all four controls; these are not production verification.
- No database, environment variable, OAuth, DNS, billing, storage permission, or infrastructure changes were made. The existing favicon 404 remains non-blocking.
- Rollback: redeploy/promote the retained known-good Vercel deployment associated with `c678ce5` (deployment `dpl_Gfny5D3nXceK1DeLEop4ji4T8An7`), then smoke-check the five public roots and protected routes. No schema or infrastructure rollback is required.

## 15. Corporate public landing viewport hotfix (2026-12-05)

**Status: implemented, committed, pushed and deployed; manual visual review pending.**

- Root cause: the public Corporate root uses `CorporateSept14Landing` inside the standalone `.product-domain-experience` shell, which has no application top bar or 36px content inset. The shared iframe sizing subtracted `var(--topbar-h)` and 36px, then imposed `min-h-[720px]`. At the reported viewport height this left the standalone iframe shorter than the viewport and exposed the shell's white background below it. The inner source HTML already resets body margin to zero; no source HTML, global CSS, content or scroll behavior needed changes.
- Correction: public Corporate rendering opts into `h-dvh w-full`; the default authenticated-shell sizing remains unchanged. The route and source URL are preserved.
- Files changed for this hotfix: `app/(domain-public)/product-home/[product]/page.tsx`, `components/corporate/CorporateSept14Landing.tsx`, `tests/product-runtime.test.mjs`.
- Browser inspection during the local session found the iframe and parent exactly viewport-sized, zero body margin, and no outer horizontal overflow at desktop 1440×900, tablet 1032×1376 and mobile 393×852. The local responsive renders showed no bottom white strip or clipping. The existing authenticated 365 layout screenshot and the other landing-frame implementations did not show the same sizing pattern; authenticated Corporate sizing was intentionally left unchanged.
- Targeted automated tests: `node --test tests/product-runtime.test.mjs tests/domain-routing.test.mjs` — **28/28 passed**. `npx tsc --noEmit` — **passed**. `git diff --check` — **passed**.
- Before screenshot: [production Corporate desktop before the viewport hotfix](screenshots/corporate-border-before-production-desktop.png) shows the white strip. Note: the similarly named stored `corporate-border-after-desktop.png` is from the earlier border correction and still shows a bottom white region; it is **not** evidence for this hotfix.
- After screenshot status: the local desktop, tablet and mobile renders were inspected in the browser session, but fresh screenshots could not be saved during this pass: browser-control access became unavailable and Puppeteer could not launch its installed Chrome binary. Do not treat the older stored after image as current proof. Re-capture local desktop/tablet/mobile screenshots before final visual sign-off.
- No changes were made to Academy, Flow, 365, authenticated layout, source HTML, authentication, or infrastructure configuration. Existing unrelated worktree changes (December audit, proposed admin persistence documents and `tsconfig.tsbuildinfo`) remain untouched.
- Production deployment: commit `fe7d369d54ff8507efc8b41df81d7d1ff0474b85`; Vercel deployment `dpl_2yuqCeNkyUvZGG9vhG7DyEVD45k3`, **READY**, at `https://ai-business-english-g4k0o24az-soufis-projects-6b582ebf.vercel.app/`. Its aliases include the four custom domains and `ai-business-english.vercel.app`.
- Post-deployment root smoke checks: main host and `langslatecorporate.com`, `langslateacademy.com`, `langslateflow.com`, and `langslate365.com` all returned HTTP 200. The prior rollback deployment associated with `c678ce5` remains **READY** (`dpl_Gfny5D3nXceK1DeLEop4ji4T8An7`). The client will perform final visual verification in Chrome.
