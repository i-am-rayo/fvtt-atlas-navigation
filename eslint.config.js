// Foundry VTT v14 runs module scripts in the browser. ESLint recognizes
// ECMAScript built-ins automatically; only host/browser globals belong here.
// Keep this list explicit: an undeclared refactor-local must fail npm run check.
const hostGlobals=`
window document navigator location history screen
self globalThis
console setTimeout clearTimeout setInterval clearInterval
requestAnimationFrame cancelAnimationFrame queueMicrotask
Event CustomEvent MouseEvent KeyboardEvent PointerEvent WheelEvent
HTMLElement Element Node NodeList HTMLInputElement HTMLSelectElement
HTMLTextAreaElement HTMLFormElement HTMLCanvasElement SVGElement
MutationObserver ResizeObserver IntersectionObserver
DOMParser XMLSerializer getComputedStyle matchMedia
performance fetch Headers Request Response
URL URLSearchParams FormData File FileReader Blob Image ImageData
TextEncoder TextDecoder AbortController AbortSignal
atob btoa crypto structuredClone localStorage sessionStorage
CSS CSSStyleSheet CSSStyleDeclaration
Audio AudioContext AudioWorkletNode WebSocket
game canvas ui Hooks foundry CONFIG CONST PIXI
Handlebars TextEditor ChatMessage
Actor ActorSheet Token TokenDocument Scene Region RegionDocument
JournalEntry JournalEntryPage JournalEntrySheet
Roll Ray Color FilePicker Dialog Application FormApplication
fromUuid fromUuidSync renderTemplate loadTemplates getTemplate
AudioHelper TooltipManager
`;
export default [{
  files:["scripts/**/*.js"],
  languageOptions:{
    ecmaVersion:"latest",
    sourceType:"module",
    globals:Object.fromEntries(hostGlobals.trim().split(/\s+/).map(name=>[name,"readonly"]))
  },
  rules:{"no-undef":"error"}
}];
