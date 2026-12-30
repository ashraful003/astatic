const Layer=require('express/lib/router/layer');
if(!Layer.prototype.__revereAsync){
 Layer.prototype.__revereAsync=true;
 Layer.prototype.handle_request=function handle(req:any,res:any,next:(e?:any)=>void){
  const fn=this.handle;
  if(fn.length>3)return next();
  try{const out=fn(req,res,next);if(out&&typeof out.catch==='function')out.catch((e:any)=>next(e||new Error('Request failed')));}
  catch(e){next(e);}
 };
}
export {};
