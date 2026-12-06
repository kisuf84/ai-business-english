import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import {
  createAcademyLessonKeyMap,
  createCorporateLessonKeyMap,
  createLessonR2AdapterScript,
  getAcademyLessonContentKey,
  getCorporateLessonContentKey,
} from "../lib/standaloneLessonMapping.mjs";
import { getProductRuntimeAccess } from "../lib/productRuntimeAccess.mjs";
import { getOriginalHtmlWorkspace } from "../lib/productWorkspace.mjs";
import { getProductShellMode } from "../lib/langslateDomains.mjs";
import {
  getProductContentDocumentAccess,
  getProtectedProductContentDocument,
  injectProduct365LandingActions,
  injectProductSignOutControl,
} from "../lib/productContentSecurity.mjs";

const ROOT = path.resolve("private-product-workspaces");
const corporateCatalog = JSON.parse(await readFile("lib/generated/langslateCorporateCatalog.json", "utf8"));
const academyCatalog = JSON.parse(await readFile("lib/generated/langslateAcademyCatalog.json", "utf8"));

async function loadManifest(product) {
  const filename = path.join(ROOT, product, "js", "lessons.js");
  const source = await readFile(filename, "utf8");
  const context = {};
  vm.runInNewContext(`${source}\n;globalThis.__LESSONS__=LESSONS;`, context, { timeout: 5000 });
  return context.__LESSONS__;
}

function createUrlMap(keyMap, catalogByKey = new Map()) {
  return Object.fromEntries(Object.entries(keyMap).map(([identity, key]) => [
    identity,
    {
      contentKey: key,
      url: `https://r2.example.test/v1/${key}`,
      ...(catalogByKey.has(key) ? { title: catalogByKey.get(key).title } : {}),
    },
  ]));
}

test("original Corporate workspace runtime and required assets are integrated privately", async () => {
  const index = await readFile(path.join(ROOT, "corporate", "index.html"), "utf8");
  const app = await readFile(path.join(ROOT, "corporate", "js", "app.js"), "utf8");
  assert.match(index, /js\/lessons\.js/);
  assert.match(index, /js\/r2-lesson-adapter\.js/);
  assert.ok(index.indexOf("r2-lesson-adapter.js") < index.indexOf("js/app.js"));
  for (const label of ["Professions", "Industries", "Departments", "Langslate Pro"]) assert.ok(app.includes(label));
  assert.ok((await readFile(path.join(ROOT, "corporate", "images", "logo.png"))).byteLength > 0);
});

test("Corporate landing wrapper does not add a border or rounded frame around the client source", async () => {
  const wrapper = await readFile("components/corporate/CorporateSept14Landing.tsx", "utf8");
  const publicLanding = await readFile("app/(domain-public)/product-home/[product]/page.tsx", "utf8");
  assert.match(wrapper, /viewportFill\s*=\s*false/);
  assert.match(wrapper, /"block h-dvh w-full border-0 bg-white"/);
  assert.match(wrapper, /"block h-\[calc\(100dvh-var\(--topbar-h\)-36px\)\] min-h-\[720px\] w-full border-0 bg-white"/);
  assert.match(publicLanding, /<CorporateSept14Landing viewportFill\s*\/>/);
  assert.doesNotMatch(wrapper, /rounded-\[var\(--radius-lg\)\]/);
  assert.doesNotMatch(wrapper, /border-\[var\(--border\)\]/);
});

test("Academy keeps all 553 canonical lessons while preserving the 552-row client workspace manifest", async () => {
  const index = await readFile(path.join(ROOT, "academy", "index.html"), "utf8");
  const app = await readFile(path.join(ROOT, "academy", "js", "app.js"), "utf8");
  const lessons = await loadManifest("academy");
  const catalogLessons = academyCatalog.levels.flatMap((level) => level.lessons);
  assert.match(index, /images\/Logo\.png/);
  assert.ok(index.indexOf("r2-lesson-adapter.js") < index.indexOf("js/app.js"));
  for (const label of ["All Courses", "CEFR Levels", "Progress", "Achievements"]) assert.ok(index.includes(label) || app.includes(label));
  assert.equal(lessons.length, 552);
  assert.equal(catalogLessons.length, 553);
  assert.ok(catalogLessons.some((lesson) => lesson.contentKey === "academy/c1/c1-brazil.html"));
  assert.ok((await readFile(path.join(ROOT, "academy", "images", "Logo.png"))).byteLength > 0);
});

test("all 4,054 original Corporate manifest rows map to existing R2 catalog objects", async () => {
  const lessons = await loadManifest("corporate");
  const keyMap = createCorporateLessonKeyMap(corporateCatalog);
  assert.equal(lessons.length, 4054);
  const keys = lessons.map((lesson) => getCorporateLessonContentKey(lesson, keyMap));
  assert.equal(keys.filter(Boolean).length, 4054);
  assert.equal(new Set(keys).size, 4054);

  const storage = new Map([["lc_state_v2", JSON.stringify({ xp: 21, completed: { [keys[0]]: 100 } })]]);
  const context = {
    LESSONS: lessons,
    localStorage: {
      getItem(key) { return storage.get(key) ?? null; },
      setItem(key, value) { storage.set(key, value); },
    },
  };
  vm.runInNewContext(createLessonR2AdapterScript("corporate", createUrlMap(keyMap)), context, { timeout: 5000 });
  assert.ok(lessons.every((lesson) => lesson.url.startsWith("https://r2.example.test/v1/corporate/")));
  const migratedCorporateState = JSON.parse(storage.get("lc_state_v1"));
  assert.equal(migratedCorporateState.xp, 21);
  assert.equal(migratedCorporateState.completed[String(lessons[0].id)], 100);
  assert.ok(storage.has("lc_state_v2"), "the prior React progress record is retained");
});

test("all 552 original Academy rows map to the 553-entry catalog by stable content identity", async () => {
  const lessons = await loadManifest("academy");
  const keyMap = createAcademyLessonKeyMap(academyCatalog);
  const catalogLessons = academyCatalog.levels.flatMap((level) => level.lessons);
  const catalogByKey = new Map(catalogLessons.map((lesson) => [lesson.contentKey, lesson]));
  assert.equal(lessons.length, 552);
  assert.equal(catalogLessons.length, 553);
  const keys = lessons.map((lesson) => getAcademyLessonContentKey(lesson, keyMap));
  assert.equal(keys.filter(Boolean).length, 552);
  assert.equal(new Set(keys).size, 552);
  assert.ok(keys.every((key) => catalogByKey.has(key)));
  assert.deepEqual(catalogLessons.filter((lesson) => !new Set(keys).has(lesson.contentKey)).map((lesson) => lesson.contentKey), [
    "academy/c1/c1-brazil.html",
  ]);

  const titleDiscrepancies = lessons.filter((lesson, index) => lesson.title !== catalogByKey.get(keys[index]).title);
  assert.equal(titleDiscrepancies.length, 295);
  assert.equal(titleDiscrepancies.filter((lesson) => /^Lesson\s*\d+/i.test(lesson.title)).length, 85);

  const renamed = lessons.filter((lesson) => /^lesson\d+_/i.test(path.basename(lesson.filename)));
  assert.equal(renamed.length, 5);
  assert.ok(renamed.every((lesson) => getAcademyLessonContentKey(lesson, keyMap)));

  const storage = new Map([["la_state_v4", JSON.stringify({ xp: 13, completed: { [keys[0]]: 101 } })]]);
  const context = {
    LESSONS: lessons,
    localStorage: {
      getItem(key) { return storage.get(key) ?? null; },
      setItem(key, value) { storage.set(key, value); },
    },
  };
  vm.runInNewContext(createLessonR2AdapterScript("academy", createUrlMap(keyMap, catalogByKey)), context, { timeout: 5000 });
  assert.ok(lessons.every((lesson) => lesson.url.startsWith("https://r2.example.test/v1/academy/")));
  assert.ok(lessons.every((lesson, index) => lesson.title === catalogByKey.get(keys[index]).title));
  assert.deepEqual(
    Array.from(lessons)
      .filter((lesson) => /FinTechCompanies|SalesStrategies|WorkplaceConflict|FinancialLiteracy/.test(lesson.filename))
      .map((lesson) => lesson.title),
    [
      "The Rise of FinTech Companies",
      "Sales Strategies in Competitive Markets",
      "Workplace Conflict Resolution",
      "Financial Literacy for Professionals",
    ]
  );
  const migratedAcademyState = JSON.parse(storage.get("la_state_v4"));
  assert.equal(migratedAcademyState.xp, 13);
  assert.equal(migratedAcademyState.completed[String(lessons[0].id)], 101);
});

test("protected runtime access denies unauthenticated and wrong-product host requests", () => {
  assert.equal(getProductRuntimeAccess("langslatecorporate.com", "corporate", false), "unauthenticated");
  assert.equal(getProductRuntimeAccess("langslateacademy.com", "corporate", true), "wrong-host");
  assert.equal(getProductRuntimeAccess("langslatecorporate.com", "corporate", true), "allow");
});

test("main host, product isolation, Flow and 365 workspace selections remain intact", () => {
  assert.equal(getProductShellMode("ai-business-english.vercel.app"), "main");
  assert.equal(getProductShellMode("langslate.co"), "main");
  assert.deepEqual(getOriginalHtmlWorkspace("flow"), { src: "/content/langslate-flow/app", title: "Langslate Flow" });
  assert.deepEqual(getOriginalHtmlWorkspace("365"), { src: "/content/langslate-365/course", title: "Langslate 365" });
  assert.equal(getOriginalHtmlWorkspace("corporate"), null);
  assert.equal(getOriginalHtmlWorkspace("academy"), null);
});

test("only the Flow app and 365 course documents require protected content access", () => {
  assert.equal(getProtectedProductContentDocument("langslate-flow", "app"), "flow");
  assert.equal(getProtectedProductContentDocument("langslate-365", "course"), "365");
  assert.equal(getProtectedProductContentDocument("langslate-flow", "landing"), null);
  assert.equal(getProtectedProductContentDocument("langslate-365", "landing"), null);
  assert.equal(getProtectedProductContentDocument("langslate-365", "some-lesson"), null);
});

test("Flow and 365 app documents require authentication and the matching product hostname", () => {
  assert.equal(getProductContentDocumentAccess("langslateflow.com", "flow", false), "unauthenticated");
  assert.equal(getProductContentDocumentAccess("langslateflow.com", "flow", true), "allow");
  assert.equal(getProductContentDocumentAccess("langslate365.com", "flow", true), "wrong-host");
  assert.equal(getProductContentDocumentAccess("langslateflow.com", "365", true), "wrong-host");
  assert.equal(getProductContentDocumentAccess("langslate365.com", "365", true), "allow");
  assert.equal(getProductContentDocumentAccess("ai-business-english.vercel.app", "365", false), "unauthenticated");
  assert.equal(getProductContentDocumentAccess("ai-business-english.vercel.app", "365", true), "allow");
  assert.equal(getProductContentDocumentAccess("unrecognized.example", "365", true), "wrong-host");
});

test("the raw content route verifies sessions before serving protected app documents", async () => {
  const route = await readFile("app/content/[library]/[slug]/route.ts", "utf8");
  assert.match(route, /getProtectedProductContentDocument\(library, slug\)/);
  assert.match(route, /createSupabaseServerClient\(\)/);
  assert.match(route, /supabase\.auth\.getUser\(\)/);
  assert.match(route, /getProductContentDocumentAccess\(/);
  assert.match(route, /injectProductSignOutControl\(sourceHtml, protectedProduct\)/);
});

test("updated Flow workspace routes auth and Supabase logout through the host integration", async () => {
  const source = await readFile("content-library/langslate-flow/app.html", "utf8");
  const flowHtml = injectProductSignOutControl(source, "flow");
  assert.match(flowHtml, /Shadow Flow/);
  assert.match(flowHtml, /Free Flow/);
  assert.match(flowHtml, /history\.replaceState\(history\.state,'',location\.pathname\+location\.search\+'#\/app'\)/);
  assert.match(flowHtml, /action==='authGoogle'/);
  assert.match(flowHtml, /action==='logout'\|\|control\.id==='logoutBtn'/);
  assert.match(flowHtml, /langslate:sign-out/);
  assert.doesNotMatch(flowHtml, /id="langslate-product-signout"/);
  assert.match(flowHtml, /langslate-flow-session/);

  const route = await readFile("app/content/[library]/[slug]/route.ts", "utf8");
  assert.match(route, /getProductContentDocumentAccess\(/);
  assert.match(route, /injectProductSignOutControl\(sourceHtml, protectedProduct\)/);
});

test("new 365 landing wires real auth and disables simulated demo and checkout actions", async () => {
  const landing = await readFile("content-library/langslate-365/landing.html", "utf8");
  const integrated = injectProduct365LandingActions(landing);
  assert.match(landing, /Six levels\. Sixty-plus lessons each/);
  assert.doesNotMatch(landing, /Langslate_265_P\.html/);
  assert.match(landing, /\/auth\?next=%2Fapps%2F365%2Fcourse/);
  for (const action of ["handleLogin", "handleSignup", "handleGoogleAuth", "handlePlanSelect", "handleDemoAccess"]) {
    assert.ok(integrated.includes(`window.${action}=`), `${action} is integrated in the server-served page`);
  }
  assert.match(integrated, /function unavailable\(\)/);
  assert.match(integrated, /modal==='loginModal'\|\|modal==='signupModal'/);

  const course = await readFile("content-library/langslate-365/course.html", "utf8");
  const data = course.match(/const LESSONS_DATA = (\[[\s\S]*?\]);/);
  assert.ok(data, "the existing protected course remains present");
  assert.match(course, /id="lessonContainer"|LESSONS_DATA/);

  const route = await readFile("app/content/[library]/[slug]/route.ts", "utf8");
  assert.match(route, /library === "langslate-365" && slug === "landing"/);
  assert.match(route, /injectProduct365LandingActions\(sourceHtml\)/);
});

test("confirmed 365 course source and lesson interactions are integrated without replacing its design", async () => {
  const course = await readFile("content-library/langslate-365/course.html", "utf8");
  assert.match(course, /5-Minute Business English Mastery — 365 Days/);
  assert.match(course, /const LESSONS_DATA = \[/);
  assert.match(course, /function jumpToDay\(/);
  assert.match(course, /function completeDay\(/);
  assert.match(course, /function answerQ\(/);
  assert.match(course, /function toggleTimer\(/);
  assert.match(course, /function startRecording\(/);
  assert.match(course, /localStorage\.setItem\('completedDays'/);
  assert.doesNotMatch(course, /(?:src|href)=["']Langslate_365_Landing\.html["']/);

  const integrated = injectProductSignOutControl(course, "365");
  assert.match(integrated, /class="sb-logout" onclick="handleLogout\(\)"/);
  assert.match(integrated, /window\.handleLogout=function\(\)\{window\.parent\.postMessage\(\{type:'langslate:sign-out'\}/);
  assert.match(integrated, /langslate:sign-out/);

  const route = await readFile("app/content/[library]/[slug]/route.ts", "utf8");
  assert.match(route, /getProtectedProductContentDocument\(library, slug\)/);
  assert.match(route, /supabase\.auth\.getUser\(\)/);
  assert.match(route, /injectProductSignOutControl\(sourceHtml, protectedProduct\)/);
});

test("365 course logout routes through the authenticated host", () => {
  const dailyHtml = injectProductSignOutControl('<html><body><button class="sb-logout" onclick="handleLogout()">Log Out</button><script>function handleLogout(){window.location.href="Langslate_365_Landing.html"}</script></body></html>', "365");
  assert.match(dailyHtml, /window\.handleLogout=function\(\)/);
  assert.match(dailyHtml, /langslate:sign-out/);
  assert.match(dailyHtml, /window\.location\.href="Langslate_365_Landing\.html"/);

  const injectedScript = Array.from(dailyHtml.matchAll(/<script>([^]*?)<\/script>/g)).at(-1)?.[1];
  assert.ok(injectedScript);
  const signOutMessages = [];
  const context = {
    window: {
      location: { origin: "https://langslate365.com" },
      parent: { postMessage: (...args) => signOutMessages.push(args) },
    },
  };
  vm.runInNewContext(injectedScript, context, { timeout: 1000 });
  context.window.handleLogout();
  assert.deepEqual(JSON.parse(JSON.stringify(signOutMessages)), [[{ type: "langslate:sign-out" }, "https://langslate365.com"]]);
});

test("Corporate and Academy logout actions use their original sidebar and the parent validates the iframe", async () => {
  for (const product of ["corporate", "academy"]) {
    const html = await readFile(path.join(ROOT, product, "index.html"), "utf8");
    assert.match(html, /class="nav-item"[^>]*aria-label="Sign out"/);
    assert.match(html, /parent\.postMessage\(\{type:'langslate:sign-out'\}/);
  }
  const frame = await readFile("components/shared/ProductExperienceFrame.tsx", "utf8");
  assert.match(frame, /event\.origin !== window\.location\.origin/);
  assert.match(frame, /event\.source !== iframeRef\.current\?\.contentWindow/);
  assert.match(frame, /Opening \$\{title\}/);
  assert.match(frame, /AUTH_REQUIRED_RESPONSE/);
  assert.match(frame, /onLoad=\{handleLoad\}/);
  assert.match(frame, /onError=\{\(\) => setStatus\("error"\)\}/);
  assert.match(frame, /25000/);
  const shellCss = await readFile("app/globals.css", "utf8");
  assert.doesNotMatch(shellCss, /\.product-signout-control/);
});
