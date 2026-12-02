// One colour per service, used by the list, the details page and the editor.
// A colour picked in the editor wins; otherwise the category (or name) picks one from the palette.
export const SERVICE_COLOURS=['#1976D2','#0F766E','#7C3AED','#DB2777','#EA580C','#CA8A04','#16A34A','#475569'];
export const serviceColour=(p:{colour?:any;category?:any;name?:any}={})=>{
 const c=String(p.colour||'');if(/^#[0-9a-f]{6}$/i.test(c))return c.toUpperCase();
 const key=String(p.category||p.name||'');let h=0;for(const ch of key)h=(h*31+ch.charCodeAt(0))>>>0;
 return SERVICE_COLOURS[h%SERVICE_COLOURS.length];
};
