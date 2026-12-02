// Pages anyone with the link can open — no login. Each answer reveals only one invoice.
import {Router} from 'express';
import {publicInvoice} from '../services/action.service';
import {getOrg} from '../services/orgsettings';
const router=Router();
router.get('/pay/:token',async(req,res)=>{try{res.set('Cache-Control','no-store');const inv=await publicInvoice(String(req.params.token));const o=await getOrg();res.json({...inv,clinic:{name:o.org_name||'',phone:o.org_phone||'',logo:o.org_logo||''}});}catch(e:any){res.status(e.status||500).json({message:e.status?e.message:'Could not load this invoice'});}});
export default router;
