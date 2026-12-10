// Display size: one standard default size for every kind of screen.
//  - Mobile (touch screen whose short side is under 600px): the phone layout at standard size. A phone narrower
//    than 360px is fitted to 360px, so nothing is cut off.
//  - Tablet (any other touch screen, either way up): standard touch size, never shrunk, so buttons stay big
//    enough for fingers.
//  - Laptop (mouse or trackpad, 1024px to 1535px): the screens are laid out for a 1536px-wide window (a 1920x1080
//    laptop at 125% Windows scaling). A laptop at 150% gives the browser only 1280px, so there the app scales
//    itself down with CSS zoom on <html> to look as it does at 1536px (never below 83%).
//  - Wide screen (1536px and wider), and a mouse window narrowed under 1024px where the tablet and phone layouts
//    take over: full size.
// Each user can switch this off ("100%") in the account menu; the choice is saved with their preferences.
//
// Under zoom, getBoundingClientRect, mouse positions and window.innerWidth/innerHeight are screen pixels, while
// left/top/width/height written in CSS (and offsetHeight, scrollTop) are page pixels that the zoom shrinks again.
// rectOf, viewport and pagePoint turn screen pixels into page pixels, so popups land next to what opened them.
// In CSS, viewport units shrink the same way: divide them by var(--z), e.g. max-h-[calc(80vh/var(--z))].

export type UiScale='auto'|'100';
export type Device='phone'|'tablet'|'small'|'laptop'|'desktop';
export const DESIGN_W=1536;
export const LAPTOP_MIN=1024;
export const MIN_ZOOM=5/6;
export const PHONE_MIN=360;
export const PHONE_MIN_ZOOM=0.85;

/** true on screens driven by a finger (phones, tablets) rather than a mouse or trackpad */
export const isTouch=()=>typeof window!=='undefined'&&!!window.matchMedia?.('(pointer: coarse)').matches;

/** the kind of screen, for the account menu: a touch screen whose short side is under 600px is a phone (held
 *  either way up), any other touch screen a tablet; mouse screens go by window width */
export const deviceOf=(width:number,touch:boolean,height=width):Device=>touch?(Math.min(width,height)<600?'phone':'tablet'):width>=DESIGN_W?'desktop':width>=LAPTOP_MIN?'laptop':'small';
export const DEVICE_NAME:Record<Device,string>={phone:'Mobile',tablet:'Tablet',small:'Small window',laptop:'Laptop',desktop:'Wide screen'};

export function zoomFor(width:number,pref:UiScale='auto',touch=false){
 if(pref==='100')return 1;
 if(touch)return width<PHONE_MIN?Math.max(PHONE_MIN_ZOOM,width/PHONE_MIN):1;
 return width>=LAPTOP_MIN&&width<DESIGN_W?Math.max(MIN_ZOOM,width/DESIGN_W):1;
}

export function applyZoom(z:number){
 const d=document.documentElement;
 d.style.zoom=z===1?'':String(z);
 d.style.setProperty('--z',String(z));
}

// runs in <head> before the first paint with the same rule as zoomFor (pref 'auto'), so the page never shows at
// the wrong size first; a user who chose 100% is switched back once their preferences load
export const ZOOM_BOOT=`(function(){try{var w=window.innerWidth,t=!!(window.matchMedia&&window.matchMedia('(pointer: coarse)').matches),z=t?(w<${PHONE_MIN}?Math.max(${PHONE_MIN_ZOOM},w/${PHONE_MIN}):1):(w>=${LAPTOP_MIN}&&w<${DESIGN_W}?Math.max(${MIN_ZOOM},w/${DESIGN_W}):1);if(z!==1){var d=document.documentElement;d.style.zoom=String(z);d.style.setProperty('--z',String(z));}}catch(e){}})();`;

export const zoomOf=()=>{
 if(typeof document==='undefined')return 1;
 const z=parseFloat(document.documentElement.style.zoom);
 return z>0?z:1;
};

/** getBoundingClientRect in page pixels */
export function rectOf(el:Element):DOMRect{
 const r=el.getBoundingClientRect(),z=zoomOf();
 return z===1?r:new DOMRect(r.x/z,r.y/z,r.width/z,r.height/z);
}

/** the window size in page pixels */
export function viewport(){
 const z=zoomOf();
 return {width:window.innerWidth/z,height:window.innerHeight/z};
}

/** a mouse or pointer position in page pixels */
export function pagePoint(e:{clientX:number;clientY:number}){
 const z=zoomOf();
 return {x:e.clientX/z,y:e.clientY/z};
}
