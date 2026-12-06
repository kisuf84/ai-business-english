import { getLangslateProductForHostname, normalizeHostname } from "./langslateDomains.mjs";

const MAIN_APP_HOSTNAMES = new Set(["ai-business-english.vercel.app", "localhost", "127.0.0.1"]);

export function getProtectedProductContentDocument(library, slug) {
  if (library === "langslate-flow" && slug === "app") return "flow";
  if (library === "langslate-365" && slug === "course") return "365";
  return null;
}

export function getProductContentDocumentAccess(hostname, requestedProduct, authenticated) {
  const normalizedHostname = normalizeHostname(hostname);
  const hostProduct = getLangslateProductForHostname(normalizedHostname);
  if (hostProduct) {
    if (hostProduct !== requestedProduct) return "wrong-host";
  } else if (!MAIN_APP_HOSTNAMES.has(normalizedHostname)) {
    return "wrong-host";
  }

  return authenticated ? "allow" : "unauthenticated";
}

export function injectProductSignOutControl(html, product) {
  if (product === "flow") {
    const integration = `<script>(function(){var authPath='/auth?next=%2Fapps%2Fflow%2Fpractice';try{if(location.hash!=='#/app')history.replaceState(history.state,'',location.pathname+location.search+'#/app')}catch(e){}document.addEventListener('click',function(event){var target=event.target;if(!target||typeof target.closest!=='function')return;var control=target.closest('[data-act],#logoutBtn');if(!control)return;var action=control.getAttribute('data-act');if(action==='logout'||control.id==='logoutBtn'){event.preventDefault();event.stopImmediatePropagation();window.parent.postMessage({type:'langslate:sign-out'},window.location.origin);return}if(action==='loginTop'||action==='authGoogle'||action==='openAuth'){event.preventDefault();event.stopImmediatePropagation();window.top.location.assign(authPath)}},true)})();</script>`;
    return /<script\b/i.test(html) ? html.replace(/<script\b/i, `${integration}<script`) : `${html}${integration}`;
  }

  if (product !== "365") return html;

  // The supplied 365 course has its own Log Out button, but its standalone
  // handler navigates to a sibling landing HTML file. Keep the existing UI
  // and route that action through the authenticated Next.js host instead.
  const injected = `<script>(function(){window.handleLogout=function(){window.parent.postMessage({type:'langslate:sign-out'},window.location.origin)}})();</script>`;
  return /<\/body\s*>/i.test(html) ? html.replace(/<\/body\s*>/i, `${injected}</body>`) : `${html}${injected}`;
}

export function injectProduct365LandingActions(html) {
  const integration = `<script>(function(){var authPath='/auth?next=%2Fapps%2F365%2Fcourse';function goToAuth(){window.top.location.assign(authPath)}function unavailable(){if(typeof window.showToast==='function')window.showToast('This option is not available yet.','ℹ️')}window.enterCourse=goToAuth;window.handleLogin=goToAuth;window.handleSignup=goToAuth;window.handleGoogleAuth=goToAuth;window.handleDemoAccess=unavailable;window.handlePlanSelect=unavailable;window.useDemoCode=unavailable;var originalOpenModal=window.openModal;if(typeof originalOpenModal==='function')window.openModal=function(modal){if(modal==='loginModal'||modal==='signupModal'){goToAuth();return}if(modal==='demoModal'){unavailable();return}return originalOpenModal.apply(this,arguments)}})();</script>`;
  return /<\/body\s*>/i.test(html) ? html.replace(/<\/body\s*>/i, `${integration}</body>`) : `${html}${integration}`;
}
