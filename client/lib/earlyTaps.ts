/**
 * What a button does between its first paint and the moment it works.
 *
 * The server's HTML is on screen seconds before the app's script has run on a
 * slow phone. `app/+html.tsx` puts this stylesheet and script in the page, so
 * there is nothing to set up per screen:
 *
 * - **A link** (`<a href>`) is left alone: the browser follows it at once.
 * - **A button** fades to the kit's disabled opacity until it works, and at the
 *   first tap that comes too early. The tap is not carried out later. In HTML
 *   "Pay", "Delete" and "Open menu" are the same `<button>`, so nothing here
 *   could tell which ones are safe to press seconds after the finger left.
 * - **A control that only opens or navigates** can say so with
 *   `keepsEarlyTap`. Its tap is kept and carried out once, when it works.
 * - **A field** fades too and takes no tap until it works. React may draw it
 *   again as the page starts, and text typed before that would vanish.
 *
 * A page that starts quickly never shows the fade: it waits `FADE_AFTER_MS`.
 *
 * A kept tap is dropped when anything happened that could change what it meant:
 * any other press, key, scroll or wheel; leaving or hiding the page; Back or
 * another address; or a control that was replaced, renamed, moved, covered or switched
 * off, also as the page starts: the tap waits one more look after its control
 * works. After `KEEP_MS` it is dropped too. One tap is kept at a time, the last.
 *
 * "Works" is React DOM's own `__reactProps$…` key on the element, and "React
 * listens" its `_reactListening…` on the document. Neither is public, so
 * `earlyTaps.test.tsx` runs this script against the installed React and fails if
 * an upgrade renames them, and the fade ends after `GIVE_UP_MS` whatever happens.
 */
import { interaction } from "@mrmeg/expo-ui/constants";

const FADE_AFTER_MS = 400;
const KEEP_MS = 10_000;
const GIVE_UP_MS = 30_000;

/**
 * Spread on a control that only opens something or goes somewhere, so a tap made
 * before the app runs still counts: `<Button {...keepsEarlyTap} … />`. Never on
 * one that pays, deletes, sends or saves. Web only; iOS and Android ignore it.
 */
export const keepsEarlyTap = { dataSet: { earlyTap: "keep" } } as object;

const PRESSABLE = ["button", ...["button", "tab", "switch", "checkbox", "radio", "combobox", "menuitem"].map((role) => `[role=${role}]`)];
/** Not a link or a form's own submit, which the browser answers itself, and not a field. One `:not` each, for old browsers. */
const controls = (also = "", within = "") =>
  PRESSABLE.map((one) => `${within}${one}:not([href]):not(input):not([type=submit]):not([type=reset])${also}`).join(",");
const fields = (within = "") => ["input:not([type=hidden])", "textarea", "select"].map((one) => `${within}${one}:not([data-live])`).join(",");
const waitingOn = (page: string) => {
  const within = `html[data-starting${page}] `;
  return `${controls(":not([data-live]):not(:disabled):not([aria-disabled=true])", within)},${fields(within)}`;
};

export const EARLY_TAP_CSS = `
@keyframes app-starting{to{opacity:${interaction.disabledOpacity}}}
${waitingOn("")}{cursor:progress;animation:app-starting 200ms ease-out ${FADE_AFTER_MS}ms forwards}
${waitingOn("=tapped")}{animation-delay:0s}
${fields("html[data-starting] ")}{pointer-events:none}`;

export const EARLY_TAP_SCRIPT = `(function(){
var root=document.documentElement,CONTROLS="${controls()}",WAITING="${controls(":not([data-live])")},${fields()}",began=Date.now(),kept=null,drops=0,done=false,
ENDS=["pointerdown","keydown","wheel","scroll","popstate"];
function has(node,key){return Object.keys(node).some(function(name){return name.indexOf(key)===0})}
function live(el){return has(el,"__reactProps$")}
function off(el){return el.disabled||el.getAttribute("aria-disabled")==="true"}
function name(el){return (el.getAttribute("aria-label")||"")+"|"+el.textContent}
function drop(){kept=null;drops++}
function same(tap){
var el=tap.el,box=el.getBoundingClientRect(),top=document.elementFromPoint(tap.x,tap.y);
return el.isConnected&&!off(el)&&name(el)===tap.name&&location.href===tap.href&&!document.hidden
&&Math.abs(box.left-tap.left)<4&&Math.abs(box.top-tap.top)<4&&!!top&&el.contains(top)}
function check(){
if(kept&&Date.now()-kept.at>${KEEP_MS})drop();
if(kept&&kept.met){var tap=kept;drop();if(same(tap))tap.el.click()}
else if(kept&&live(kept.el))kept.met=true;
var waiting=0;
document.querySelectorAll(WAITING).forEach(function(el){if(live(el))el.setAttribute("data-live","");else waiting++});
if(document.readyState!=="loading"&&!waiting&&!kept||Date.now()-began>${GIVE_UP_MS}){
done=true;drop();root.removeAttribute("data-starting");
document.querySelectorAll("[data-live]").forEach(function(el){el.removeAttribute("data-live")});
ENDS.forEach(function(type){removeEventListener(type,drop,true)});
removeEventListener("click",onClick,true)}
else setTimeout(check,100)}
function onClick(event){
drop();if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
var el=event.target.closest&&event.target.closest(CONTROLS+",a[href]");
if(!el||!el.matches(CONTROLS)||off(el)||live(el))return;
var box=el.getBoundingClientRect(),tap={el:el,name:name(el),href:location.href,at:Date.now(),x:event.detail?event.clientX:box.left+box.width/2,y:event.detail?event.clientY:box.top+box.height/2,left:box.left,top:box.top};
var mine=drops;
function early(){if(done||!el.isConnected)return;root.setAttribute("data-starting","tapped");if(el.getAttribute("data-early-tap")==="keep"&&mine===drops)kept=tap}
if(has(document,"_reactListening"))setTimeout(function(){if(!live(el))early()},0);else early()}
root.setAttribute("data-starting","");
ENDS.forEach(function(type){addEventListener(type,drop,true)});
addEventListener("click",onClick,true);
addEventListener("pagehide",drop);document.addEventListener("visibilitychange",drop);
setTimeout(check,100)})()`;
