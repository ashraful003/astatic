// Pages anyone with the link can open — no login. Each answer reveals only one invoice or purchase order.
import {Router} from 'express';
import {publicInvoice} from '../services/action.service';
import {getOrg} from '../services/orgsettings';
import {publicInvoicePdf} from '../services/invoicedoc.service';
import {publicPurchaseOrderPdf} from '../services/posend.service';
const router=Router();
router.get('/pay/:token',async(req,res)=>{try{res.set('Cache-Control','no-store');const inv=await publicInvoice(String(req.params.token));const o=await getOrg();res.json({...inv,clinic:{name:o.org_name||'',phone:o.org_phone||'',logo:o.org_logo||''}});}catch(e:any){res.status(e.status||500).json({message:e.status?e.message:'Could not load this invoice'});}});
// the invoice PDF from the link in an invoice sent on WhatsApp or by email; opens in the client's browser
router.get('/invoices/:token/:file',async(req,res)=>{
 try{const {fileName,pdf}=await publicInvoicePdf(String(req.params.token));res.removeHeader('Content-Security-Policy');
  res.set({'Content-Type':'application/pdf','Content-Disposition':`inline; filename="${fileName}"`,'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'});res.send(pdf);}
 catch(e:any){res.status(e.status===404?404:500).type('text/plain').send(e.status===404?'This invoice link is not valid. Please contact the clinic for a new link.':'This invoice could not be opened right now. Please try again in a minute.');}
});
// the purchase order PDF from the link in an order emailed to a supplier
router.get('/purchaseorders/:token/:file',async(req,res)=>{
 try{const {fileName,pdf}=await publicPurchaseOrderPdf(String(req.params.token));res.removeHeader('Content-Security-Policy');
  res.set({'Content-Type':'application/pdf','Content-Disposition':`inline; filename="${fileName}"`,'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'});res.send(pdf);}
 catch(e:any){res.status(e.status===404?404:500).type('text/plain').send(e.status===404?'This order link is not valid. Please contact the clinic for a new link.':'This order could not be opened right now. Please try again in a minute.');}
});
export default router;
