// Single source of truth for modules, sub-modules, resources (data sources), fields and page buttons.
// The web app loads this through GET /api/modules, so UI and API never drift apart.
export type FieldType='text'|'number'|'currency'|'date'|'datetime'|'time'|'boolean'|'email'|'phone'|'select'|'textarea'|'list'|'file'|'secret';
export type FieldDef={key:string;label:string;type:FieldType;required?:boolean;options?:string[];readOnly?:boolean;hidden?:boolean};
export type ActionDef={key:string;label:string;scope:'row'|'page'|'bulk';inputs?:FieldDef[];confirm?:string;roles?:string[];from?:string[];to?:string;set?:Record<string,string>;note?:string;
 client?:'create'|'export'|'print'|'import'|'link'|'preview'|'detail';link?:string;preset?:Record<string,any>;tone?:'danger'|'primary'|'good'};
export type ResourceDef={key:string;label:string;singular:string;fields:FieldDef[];statuses:string[];titleField:string;columns:string[];immutable?:boolean;archiveOnly?:boolean;
 formFields?:string[];lockedStatuses?:string[];lockedAllow?:string[];autoNumber?:{field:string;prefix:string};clinical?:boolean;dateField?:string;noCreate?:boolean;confirmEdit?:boolean;actions:ActionDef[]};
export type SubDef={slug:string;label:string;resource:string;view?:'table'|'kanban'|'calendar'|'analytics'|'gallery'|'availability'|'duplicates'|'matrix'|'audit'|'overview'|'import'|'inbox'|'platforms'|'report'|'workspace';
 filter?:{status?:string[];where?:Record<string,any>;whereNot?:Record<string,any>;special?:'overdue'|'lowstock'|'expiring'|'pkgexpiring'|'social'|'unassigned'};columns?:string[];groupBy?:string;dateField?:string;openCreate?:boolean;help?:string};
export type ModuleDef={key:string;label:string;group:string;icon:string;submodules:SubDef[]};

const T:Record<string,FieldType>={t:'text',n:'number',c:'currency',d:'date',dt:'datetime',tm:'time',b:'boolean',e:'email',p:'phone',s:'select',x:'textarea',l:'list',f:'file',k:'secret'};
const title=(s:string)=>s.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase());
// spec: key[*][!][#][:type[(opt|opt)]]   * required, ! read-only (system set), # hidden in forms
export function F(spec:string):FieldDef{
 const opt=spec.match(/\((.*)\)/);const flags=spec.replace(/\(.*\)/,'');
 const [head,tail='t']=flags.split(/:(.+)/,2);const m=tail.replace(/[*!#]/g,'');
 const key=head.replace(/[*!#]/g,'');const type=T[m]||'text';
 return {key,label:title(key),type,required:/\*/.test(flags)||undefined,readOnly:/!/.test(flags)||undefined,hidden:/#/.test(flags)||undefined,options:opt?opt[1].split('|'):undefined};
}
const FS=(...s:string[])=>s.map(F);
export const ROLES=['super_admin','clinic_admin','branch_manager','marketing_manager','marketing_executive','receptionist','call_center_agent','doctor','nurse','therapist','accountant','inventory_manager','management_viewer'];
const ADMIN=['clinic_admin','branch_manager'];const FIN=['accountant','clinic_admin','branch_manager'];const INV=['inventory_manager','clinic_admin','branch_manager'];const MKT=['marketing_manager','clinic_admin','branch_manager'];
const CLIN=['doctor','clinic_admin'];
type AO=Partial<Omit<ActionDef,'key'|'label'|'scope'|'inputs'>>&{in?:string[]};
const a=(scope:ActionDef['scope'],key:string,label:string,o:AO={}):ActionDef=>{const {in:ins,...rest}=o;return {key,label,scope,inputs:ins?ins.map(F):undefined,...rest}};
const row=(k:string,l:string,o?:AO)=>a('row',k,l,o);const page=(k:string,l:string,o?:AO)=>a('page',k,l,o);
const exportPage=page('export','Export CSV',{client:'export'});const printPage=page('print','Print',{client:'print'});
const csvImport=page('import','Import CSV',{client:'import'});
const STATUS_COMMON=['active','inactive','archived'];
const R:ResourceDef[]=[];
function def(key:string,label:string,singular:string,fields:string[],statuses:string[],cols:string[],actions:ActionDef[]=[],o:Partial<ResourceDef>={}){
 R.push({key,label,singular,fields:FS(...fields),statuses,titleField:o.titleField||F(fields[0]).key,columns:cols,actions,...o});
}
const archive=row('archive','Archive',{confirm:'Archive this record? History is retained.',to:'archived',tone:'danger',note:'Archived'});
const del=row('archive','Delete',{confirm:'Delete this record? It is archived (hidden) and its history is kept.',to:'archived',tone:'danger',note:'Deleted (archived)'});
const SESSION_ROLES=['doctor','nurse','therapist','clinic_admin','branch_manager'];
const dup=row('duplicate','Duplicate',{});
const note=row('add_note','Add Note',{in:['note*:x']});

// ───────────── Marketing
def('campaigns','Campaigns','Campaign',['name*','objective:s(Awareness|Lead generation|Conversion|Retention|Promotion)','channel:s(Facebook|Instagram|Google Ads|WhatsApp|Website|Email|SMS|Offline)','service','audience','budget:c','spent:c','leads:n','qualifiedLeads:n','appointments:n','conversions:n','revenue:c','owner','startDate:d','endDate:d','utmCampaign','adId','landingPage','metricsSource:s(Platform-reported|Manual estimate)','notes:x'],
 ['draft','scheduled','active','paused','completed','archived'],['name','channel','budget','spent','leads','status'],[
 page('create','Create Campaign',{client:'create'}),page('import','Import Metrics',{client:'import'}),page('connect','Connect Channel',{client:'link',link:'channel-accounts'}),exportPage,
 row('save_draft','Save Draft',{client:'detail'}),row('schedule','Schedule',{from:['draft','paused'],to:'scheduled',in:['startDate*:d','endDate*:d'],set:{startDate:'$startDate',endDate:'$endDate'}}),
 row('activate','Activate',{from:['draft','scheduled','paused'],to:'active',tone:'good'}),row('pause','Pause',{from:['active'],to:'paused'}),dup,
 row('analytics','View Analytics',{client:'link',link:'campaign-analytics'}),archive],{archiveOnly:true});
def('channels','Channel Accounts','Channel account',['name*','provider:s(Meta|Instagram|Google Ads|Google Analytics|WhatsApp Business|Email|SMS|Website)','accountId','owner','lastSync:dt!','notes:x'],['disconnected','connected','error'],['name','provider','accountId','lastSync','status'],[
 page('create','Connect Channel',{client:'create'}),row('connect','Connect',{from:['disconnected','error'],in:['accountId*'],set:{accountId:'$accountId'},to:'connected',note:'Connection saved. Live API verification needs Revere-owned provider credentials.'}),
 row('sync','Sync Now',{from:['connected']}),row('disconnect','Disconnect',{from:['connected','error'],to:'disconnected',confirm:'Disconnect this channel?'})]);

// ───────────── Leads / CRM
const LEAD_STAGES=['new','contacted','interested','consultation_requested','appointment_booked','visited','converted','lost'];
def('leads','Leads','Lead',['name*','phone:p','email:e','source:s(Facebook|Messenger|Instagram|Website|WhatsApp|Google Ads|Manual|Import|Referral)','campaign','adId','adName','formId!','externalId!','platformUserId!','conversationId!#','utm','interestedService:l','priority:s(low|medium|high)','score:n','owner','nextFollowUp:dt','lastContactedAt:dt!','lostReason!','customerId!#','consent:b','notes:x'],
 [...LEAD_STAGES,'archived'],['name','phone','source','interestedService','priority','owner','nextFollowUp','status'],[
 page('create','Add Lead',{client:'create'}),page('import','Import Excel',{client:'import'}),page('review','Review Duplicates',{client:'link',link:'duplicate-review'}),page('distribute','Distribute Unassigned',{tone:'primary',confirm:'Share all unassigned open leads equally between the active call-center agents?'}),exportPage,
 row('assign','Assign',{in:['owner*'],set:{owner:'$owner'},note:'Assigned to $owner'}),

 row('change_stage','Change Stage',{in:['stage*:s('+LEAD_STAGES.filter(s=>s!=='lost'&&s!=='converted').join('|')+')']}),
 note,row('log_call','Log Call',{in:['outcome*:s(Connected - Interested|Connected - Needs time|Connected - Not interested|Appointment booked|No answer|Busy|Switched off|Wrong number|Call back later)','summary*:x','durationMin:n','nextStage:s(contacted|interested|consultation_requested|appointment_booked)','nextFollowUp:dt']}),
 row('schedule_followup','Schedule Follow-up',{in:['title*','dueDate*:dt','priority:s(low|medium|high)']}),
 row('send_message','Send Message',{in:['channel*:s(WhatsApp|Email|SMS)','message*:x']}),
 row('convert','Convert',{from:LEAD_STAGES.filter(s=>s!=='converted'&&s!=='lost'),tone:'good',confirm:'Convert this lead to a customer? Lead history is kept.'}),
 row('mark_lost','Mark Lost',{from:LEAD_STAGES.filter(s=>s!=='converted'&&s!=='lost'),in:['lostReason*:s(Price|Not interested|No response|Chose competitor|Location|Timing|Other)','note:x'],tone:'danger'}),archive],{archiveOnly:true,formFields:['name','phone','email','source','interestedService','priority','nextFollowUp','notes']});
def('calllogs','Call Log','Call',['lead*','phone:p','agent','outcome','summary:x','durationMin:n','stageAfter','nextFollowUp:dt','calledAt:dt'],['connected','not_connected'],['calledAt','lead','agent','outcome','summary','durationMin','stageAfter','status'],[exportPage],{immutable:true,noCreate:true,titleField:'lead',dateField:'calledAt'});
def('tasks','Follow-ups & Tasks','Task',['title*','type:s(Call|WhatsApp|Email|Visit|Other)','relatedType:s(Lead|Customer|Appointment|Campaign)','relatedTo','assignee','dueDate*:dt','priority:s(low|medium|high)','outcome!','nextAction','completedAt:dt!'],
 ['pending','completed','unreachable','escalated'],['title','type','relatedTo','assignee','dueDate','priority','status'],[
 page('create','Add Follow-up',{client:'create'}),exportPage,
 row('assign','Assign',{from:['pending','escalated'],in:['assignee*'],set:{assignee:'$assignee'}}),row('reschedule','Reschedule',{from:['pending','escalated'],in:['dueDate*:dt','reason*']}),
 row('call','Call',{from:['pending','escalated'],in:['note']}),row('whatsapp','WhatsApp',{from:['pending','escalated'],in:['note']}),row('email','Email',{from:['pending','escalated'],in:['note']}),
 row('complete','Complete',{from:['pending','escalated'],in:['outcome*','nextAction'],to:'completed',tone:'good'}),
 row('unreachable','Unreachable',{from:['pending','escalated'],to:'unreachable',in:['note']}),row('escalate','Escalate',{from:['pending'],to:'escalated',confirm:'Notify the manager about this task?'})],{dateField:'dueDate'});
def('customers','Customers','Customer',['name*','phone*:p','email:e','source','branchVisits:n','tags:l','vip:b','lifetimeValue:c!','marketingConsent:b','preferences:x','notes:x','mergedInto!#'],
 ['active','inactive','archived','merged'],['name','phone','email','source','tags','vip','lifetimeValue','status'],[
 page('create','Add Customer',{client:'create'}),page('import','Import Customers',{client:'import'}),exportPage,
 row('view360','View 360',{client:'detail'}),row('add_tag','Add Tag',{in:['tag*']}),row('create_segment','Create Segment',{in:['segmentName*']}),
 row('send_message','Send Message',{in:['channel*:s(WhatsApp|Email|SMS)','message*:x']}),row('book_appointment','Book Appointment',{client:'link',link:'@appointments:appointment-list',preset:{customer:'$name'}}),
 row('add_feedback','Add Feedback',{in:['rating*:n','comment:x']}),note,row('toggle_vip','Toggle VIP',{}),
 row('merge','Merge Duplicate',{from:['active','inactive'],in:['targetCustomer*'],confirm:'Merge this customer into the target? This is audited.',tone:'danger'}),
 row('opt_out','Opt Out',{}),row('opt_in','Opt In',{}),archive],{archiveOnly:true});
def('segments','Segments','Segment',['name*','type:s(Static|Dynamic)','rule','members:n!','refreshedAt:dt!'],['active','archived'],['name','type','rule','members','refreshedAt','status'],[
 page('create','Create Segment',{client:'create'}),exportPage,row('refresh','Refresh Count',{}),archive]);
def('tags','Tags','Tag',['name*','color','usage:n!'],['active','archived'],['name','color','usage','status'],[page('create','Add Tag',{client:'create'}),row('recount','Recount Usage',{}),archive]);
def('feedback','Feedback','Feedback',['customer*','rating:n','comment:x','branch','service','doctor','source:s(In-clinic|Google|Facebook|Instagram|Website|WhatsApp)','respondedBy'],['new','reviewed','resolved'],['customer','rating','comment','service','status'],[
 page('create','Add Feedback',{client:'create'}),exportPage,row('review','Mark Reviewed',{from:['new'],to:'reviewed'}),row('resolve','Resolve',{from:['new','reviewed'],to:'resolved',in:['note']})]);

// ───────────── Communication
const OPENISH=['new','open','pending','replied'];
def('conversations','Inbox','Conversation',['customer*','channel:s(Facebook|Messenger|Instagram|WhatsApp|Email|SMS)','subject','lastMessage:x!','assignedTo','linkedCustomer','consent:b','profileName!','platformUserId!','account!','externalConversationId!','tags:l','leadId!#','customerId!#','lastInboundAt:dt!','windowExpiresAt:dt!','simulated:b!#','messages:l!#'],['new','open','pending','replied','resolved','closed'],['customer','channel','lastMessage','assignedTo','status'],[
 page('create','New Conversation',{client:'create'}),exportPage,
 row('reply','Reply',{from:OPENISH,in:['message*:x']}),row('use_template','Use Template',{from:OPENISH,in:['template*']}),row('assign','Assign Employee',{in:['assignedTo*'],set:{assignedTo:'$assignedTo'}}),note,
 row('add_tag','Add Tag',{in:['tag*']}),row('update_contact','Customer Info',{in:['name','phone:p','email:e']}),
 row('link_customer','Link Customer',{in:['customerName*']}),row('create_lead','Create Lead',{}),row('convert_customer','Convert to Customer',{tone:'good',confirm:'Create (or link) a CRM customer from this conversation?'}),
 row('create_followup','Create Follow-up',{in:['title*','dueDate*:dt','priority:s(low|medium|high)']}),row('book_appointment','Book Appointment',{client:'link',link:'@appointments:appointment-list',preset:{customer:'$customer'}}),
 row('schedule','Schedule',{from:OPENISH,in:['message*:x','sendAt*:dt']}),
 row('resolve','Resolve',{from:OPENISH,to:'resolved',tone:'good'}),row('opt_out','Opt Out',{confirm:'Suppress future marketing sends to this contact?'}),row('close','Close Conversation',{from:[...OPENISH,'resolved'],to:'closed'}),row('reopen','Reopen',{from:['resolved','closed'],to:'open'})]);
def('templates','Templates','Template',['name*','channel:s(WhatsApp|Email|SMS)','category:s(Appointment|Marketing|Follow-up|Payment|General)','language:s(English|Bangla)','subject','body*:x','providerApproval:s(Not required|Pending|Approved|Rejected)'],['draft','pending_approval','active','archived'],['name','channel','category','language','providerApproval','status'],[
 page('create','Create Template',{client:'create'}),exportPage,row('preview','Preview',{client:'preview'}),row('submit','Submit for Approval',{from:['draft'],to:'pending_approval',set:{providerApproval:'Pending'}}),
 row('activate','Activate',{from:['draft','pending_approval'],to:'active',tone:'good'}),archive]);
def('bulkmessages','Bulk Messaging','Campaign message',['name*','channel:s(WhatsApp|Email|SMS)','template','segment','audience:n!','sent:n!','skipped:n!','scheduledAt:dt'],['draft','scheduled','sent','cancelled'],['name','channel','template','segment','audience','sent','skipped','status'],[
 page('create','New Bulk Message',{client:'create'}),exportPage,row('schedule','Schedule',{from:['draft'],in:['scheduledAt*:dt'],set:{scheduledAt:'$scheduledAt'},to:'scheduled'}),
 row('send_now','Send Now',{from:['draft','scheduled'],confirm:'Send now to all consented, non-suppressed recipients?',tone:'primary'}),row('cancel','Cancel',{from:['draft','scheduled'],to:'cancelled'})]);
def('suppression','Suppression List','Suppressed contact',['contact*','channel:s(All|WhatsApp|Email|SMS)','reason','addedBy'],['suppressed','removed'],['contact','channel','reason','addedBy','status'],[
 page('create','Add Contact',{client:'create'}),exportPage,row('remove','Remove',{from:['suppressed'],to:'removed',confirm:'Allow marketing messages to this contact again?'})]);
def('automations','Automation Rules','Automation rule',['name*','trigger*:s(lead_created|lead_stage_changed|appointment_created|appointment_confirmed|appointment_completed|payment_received|invoice_overdue|low_stock|package_expiring)','conditions:l','delayMinutes:n','actionType:s(notify|create_task|send_message)','actionTarget','stopCondition','frequencyCapPerDay:n','quietHours','version:n!','lastRunAt:dt!'],
 ['draft','active','paused'],['name','trigger','actionType','frequencyCapPerDay','version','lastRunAt','status'],[
 page('create','Create Rule',{client:'create'}),exportPage,row('add_trigger','Add Trigger',{in:['trigger*:s(lead_created|lead_stage_changed|appointment_created|appointment_confirmed|appointment_completed|payment_received|invoice_overdue|low_stock|package_expiring)']}),
 row('add_condition','Add Condition',{in:['field*','operator*:s(=|!=|contains)','value*']}),row('add_action','Add Action',{in:['actionType*:s(notify|create_task|send_message)','actionTarget*']}),
 row('test','Test Rule',{}),row('activate','Activate',{from:['draft','paused'],to:'active',tone:'good'}),row('pause','Pause',{from:['active'],to:'paused'}),row('runs','View Run History',{client:'link',link:'@conversations:automation-runs'}),dup]);
// ───────────── Social media integration (Meta: Facebook Lead Ads, Messenger, Instagram DM, WhatsApp Cloud API)
const PLATFORMS='Facebook Lead Ads|Messenger|Instagram DM|WhatsApp Business';
def('socialaccounts','Social Accounts','Social account',['platform*:s('+PLATFORMS+')','accountName*','accountId','pageId','wabaId','phoneNumber','accessToken:k','verifyToken!','webhookStatus!','lastSync:dt!','lastEventAt:dt!','permissionStatus!','lastError!','simulated:b!#'],['disconnected','connected','error'],['platform','accountName','accountId','webhookStatus','lastSync','permissionStatus','status'],[
 page('oauth','Connect with Meta',{tone:'primary',roles:ADMIN}),page('create','Add Account',{client:'create',roles:ADMIN}),exportPage,
 row('connect','Connect Account',{from:['disconnected','error'],in:['accountId','accessToken:k','demoMode:b'],roles:ADMIN,tone:'primary'}),
 row('disconnect','Disconnect Account',{from:['connected','error'],to:'disconnected',confirm:'Disconnect this account? Incoming events will be ignored.',roles:ADMIN,tone:'danger'}),
 row('webhook_status','Webhook Status',{}),row('verify_permissions','Permission Status',{}),row('sync_now','Sync Now',{from:['connected']}),
 row('test_event','Send Test Event',{}),row('rotate_verify','New Verify Token',{roles:ADMIN,confirm:'Generate a new webhook verify token? Update it in the Meta App dashboard afterwards.'}),
 row('view_logs','Integration Logs',{client:'link',link:'integration-logs'})],{titleField:'accountName'});
def('webhookevents','Webhook Events','Webhook event',['platform','eventType','eventKey','signatureValid:b','outcome','detail:x','payload:x','receivedAt:dt'],['received','processed','failed','ignored','duplicate'],['platform','eventType','eventKey','signatureValid','outcome','receivedAt','status'],[exportPage],{immutable:true,noCreate:true,titleField:'eventKey'});
def('integrationlogs','Integration Logs','Log',['platform','level:s(info|warn|error)','action','message:x','detail:x','at:dt'],['logged'],['platform','level','action','message','at'],[exportPage],{immutable:true,noCreate:true,titleField:'action'});
def('automationruns','Automation Runs','Run',['rule*','event','recordRef','outcome:s(success|skipped|failed|test)','detail:x','ranAt:dt'],['success','skipped','failed','test'],['rule','event','recordRef','outcome','detail','ranAt'],[exportPage],{immutable:true,noCreate:true});
def('deliverylog','Delivery Log','Delivery',['channel','recipient*','subject','providerId','error','sentAt:dt'],['queued','delivered','failed'],['channel','recipient','subject','providerId','error','status'],[exportPage,row('retry','Retry',{from:['failed'],to:'queued'})],{immutable:true,noCreate:true});

// ───────────── Appointments
const APPT=['pending','confirmed','checked_in','in_progress','completed','cancelled','rescheduled','no_show'];
def('appointments','Appointments','Appointment',['customer*','patient','service*','doctor','branch','dateTime*:dt','duration:n','source:s(Phone|Walk-in|Website|WhatsApp|Facebook|Instagram|CRM)','room','cancelReason!','rescheduleHistory:l!#','notes:x'],APPT,['customer','service','doctor','dateTime','duration','source','status'],[
 page('create','New Appointment',{client:'create'}),page('today','Today',{client:'link',link:'@appointments:calendar'}),printPage,exportPage,
 row('confirm','Confirm',{from:['pending','rescheduled'],to:'confirmed',tone:'good'}),row('reschedule','Reschedule',{from:['pending','confirmed','rescheduled'],in:['dateTime*:dt','reason*']}),
 row('cancel','Cancel',{from:['pending','confirmed','rescheduled','checked_in'],in:['reason*'],tone:'danger'}),row('check_in','Check-in',{from:['pending','confirmed','rescheduled'],to:'checked_in'}),
 row('start_consultation','Start Consultation',{from:['checked_in'],to:'in_progress',roles:[...CLIN,'nurse','therapist','receptionist','branch_manager']}),
 row('complete','Complete',{from:['in_progress'],to:'completed',tone:'good'}),
 row('redeem_package','Complete Session (Package)',{from:['in_progress','completed'],roles:SESSION_ROLES,confirm:'Deduct 1 session from the customer\'s active package for this treatment?'}),row('no_show','No-show',{from:['pending','confirmed','rescheduled'],to:'no_show'}),row('print','Print Slip',{client:'print'})],{dateField:'dateTime'});
def('schedules','Doctor Schedules','Schedule',['doctor*','type:s(available|blocked|leave|holiday)','day:s(Mon|Tue|Wed|Thu|Fri|Sat|Sun)','startTime:tm','endTime:tm','slotMinutes:n','branch','dateFrom:d','dateTo:d','reason'],['active','archived'],['doctor','type','day','startTime','endTime','dateFrom','dateTo','status'],[
 page('add_availability','Add Availability',{client:'create',preset:{type:'available'}}),page('block','Block Time',{client:'create',preset:{type:'blocked'}}),exportPage,
 row('copy','Copy Schedule',{in:['toDoctor*']}),row('view_appointments','View Appointments',{client:'link',link:'@appointments:appointment-list'}),archive]);

// ───────────── Patients & EMR
def('patients','Patients','Patient',['patientCode!','name*','phone*:p','email:e','dateOfBirth:d','gender:s(Female|Male|Other)','bloodGroup','emergencyContact','address','allergies','alerts','medicalHistory:x','customerId!#'],['active','inactive','archived'],['patientCode','name','phone','gender','allergies','status'],[
 page('create','Register Patient',{client:'create'}),exportPage,
 row('view_history','View History',{client:'detail'}),row('book','Book Appointment',{client:'link',link:'@appointments:appointment-list',preset:{patient:'$name',customer:'$name'}}),
 row('upload_photo','Upload Photo',{in:['fileName*','file:f','category*:s(Before|After|Progress)','treatment']}),row('upload_document','Upload Document',{in:['fileName*','file:f','category*:s(Lab report|ID|Referral|Form|Other)']}),
 row('capture_signature','Capture Signature',{in:['signerName*','type*:s(treatment|photo|data|procedure)']}),row('add_note','Add Note',{in:['note*:x'],roles:[...CLIN,'nurse','therapist','branch_manager']}),row('print_profile','Print Profile',{client:'print'}),archive],{archiveOnly:true,autoNumber:{field:'patientCode',prefix:'PT'}});
def('patientfiles','Patient Files','File',['patient*','fileName*','kind:s(photo|document)','category','treatment','file:f','sizeKb:n!','mimeType!','uploadedBy!'],['active','archived'],['patient','fileName','kind','category','treatment','sizeKb'],[page('create','Upload File',{client:'create'}),exportPage,archive],{clinical:true});
def('consents','Consent','Consent',['patient*','type:s(treatment|photo|data|procedure)','details:x','signedBy','signedAt:dt!','expiresAt:d'],['pending','granted','revoked'],['patient','type','signedBy','signedAt','status'],[
 page('create','Add Consent',{client:'create'}),exportPage,row('sign','Sign',{from:['pending'],in:['signerName*'],tone:'good'}),row('revoke','Revoke',{from:['granted'],to:'revoked',in:['reason']})],{clinical:true});
def('encounters','Encounters','Encounter',['patient*','doctor*','appointment','visitDate:dt','symptoms:x','observations:x','diagnosis:x','assessment:x','treatmentPlan:x','notes:x!','amendments:l!#','finalizedBy!','finalizedAt:dt!'],['draft','finalized','amended'],['patient','doctor','visitDate','symptoms','diagnosis','status'],[
 page('create','Start Encounter',{client:'create'}),exportPage,
 row('save_draft','Save Draft',{client:'detail',from:['draft']}),row('add_diagnosis','Add Diagnosis',{from:['draft'],in:['diagnosis*']}),row('add_note','Add Note',{from:['draft'],in:['note*:x']}),
 row('add_prescription','Add Prescription',{from:['draft','finalized','amended'],in:['medicine*','dose','frequency','duration','instructions:x']}),
 row('add_treatment_plan','Add Treatment Plan',{from:['draft','finalized','amended'],in:['procedure*','sessions*:n','instructions:x','followUpDate:d']}),
 row('upload_attachment','Upload Attachment',{in:['fileName*','file:f']}),row('finalize','Sign / Finalize',{from:['draft'],confirm:'Finalize and sign this record? It can only be changed by a dated amendment.',roles:CLIN,tone:'good'}),
 row('amend','Amend Record',{from:['finalized','amended'],in:['reason*','amendment*:x'],roles:CLIN}),row('print','Print Record',{client:'print'})],{clinical:true,lockedStatuses:['finalized','amended'],lockedAllow:['notes']});
def('treatmentplans','Treatment Plans','Plan',['patient*','procedure*','doctor','sessions:n','completedSessions:n!','instructions:x','followUpDate:d','encounter'],['planned','in_progress','completed','cancelled'],['patient','procedure','sessions','completedSessions','followUpDate','status'],[
 page('create','Add Treatment Plan',{client:'create'}),exportPage,row('start','Start',{from:['planned'],to:'in_progress'}),row('record_session','Record Session',{from:['planned','in_progress'],in:['therapist','notes:x']}),row('complete','Complete',{from:['in_progress'],to:'completed'}),row('cancel','Cancel',{from:['planned','in_progress'],to:'cancelled'})],{clinical:true});
def('prescriptions','Prescriptions','Prescription',['patient*','doctor','medicine*','dose','frequency','duration','instructions:x','encounter'],['active','dispensed','cancelled'],['patient','medicine','dose','frequency','duration','status'],[
 page('create','Add Prescription',{client:'create'}),exportPage,row('dispense','Mark Dispensed',{from:['active'],to:'dispensed'}),row('cancel','Cancel',{from:['active'],to:'cancelled'}),row('print','Print',{client:'print'})],{clinical:true});
def('treatmentsessions','Treatment Sessions','Session',['patient*','procedure*','therapist','sessionDate:dt','packageRef','notes:x'],['scheduled','completed','cancelled'],['patient','procedure','therapist','sessionDate','status'],[
 page('create','Record Session',{client:'create'}),exportPage,row('complete','Complete',{from:['scheduled'],to:'completed',tone:'good'}),row('cancel','Cancel',{from:['scheduled'],to:'cancelled'})],{clinical:true});

// ───────────── People
def('staff','Doctors & Staff','Staff member',['name*','email:e','phone:p','designation','role:s(doctor|nurse|therapist|receptionist|call_center_agent|accountant|inventory_manager|marketing_manager|marketing_executive|branch_manager)','specialty','branch','consultationMinutes:n','services:l','joinDate:d','accessRole!'],['active','on_leave','inactive'],['name','designation','role','specialty','branch','consultationMinutes','status'],[
 page('create','Add Doctor / Staff',{client:'create'}),exportPage,
 row('set_schedule','Set Schedule',{client:'link',link:'@staff:schedule',preset:{doctor:'$name'}}),row('block_time','Block Time',{in:['dateFrom*:d','dateTo*:d','reason*']}),row('assign_service','Assign Service',{in:['service*']}),
 row('assign_role','Assign Role',{in:['accessRole*:s('+ROLES.join('|')+')'],roles:ADMIN}),row('record_attendance','Record Attendance',{in:['date*:d','attendance*:s(present|absent|late|leave)']}),
 row('deactivate','Deactivate',{from:['active','on_leave'],to:'inactive',confirm:'Disable access and keep history?',tone:'danger'}),row('reactivate','Reactivate',{from:['inactive'],to:'active'})],{archiveOnly:true});
def('attendance','Attendance','Attendance',['staff*','date*:d','checkIn:tm','checkOut:tm','notes'],['present','absent','late','leave'],['staff','date','checkIn','checkOut','notes','status'],[page('create','Record Attendance',{client:'create'}),exportPage]);

// ───────────── Services & Packages
def('services','Services','Service',['name*','category','description:x','duration:n','bufferMinutes:n','price:c','discountPercent:n','taxRate:n','branches:l','doctors:l','requiresConsultation:b','preparation:x'],['active','inactive','archived'],['name','category','duration','price','discountPercent','doctors','status'],[
 page('create','Add Service',{client:'create'}),page('add_category','Add Category',{client:'link',link:'categories'}),exportPage,
 row('set_price','Set Price',{in:['newPrice*:c','effectiveFrom*:d','reason']}),row('set_discount','Set Discount',{in:['discountPercent*:n','reason']}),row('assign_doctor','Assign Doctor',{in:['doctor*']}),row('set_availability','Set Availability',{in:['branch*','branchPrice:c']}),
 row('activate','Activate',{from:['inactive'],to:'active'}),row('deactivate','Deactivate',{from:['active'],to:'inactive'}),row('performance','View Performance',{client:'link',link:'performance'}),del],{archiveOnly:true});
def('servicecategories','Categories','Category',['name*','description:x'],STATUS_COMMON,['name','description','status'],[page('create','Add Category',{client:'create'}),exportPage,del]);
def('pricehistory','Price History','Price change',['service*','oldPrice:c','newPrice:c','effectiveFrom:d','changedBy','reason'],['scheduled','applied'],['service','oldPrice','newPrice','effectiveFrom','changedBy','status'],[exportPage],{immutable:true,noCreate:true});
def('packages','Packages','Package',['name*','services:l','sessions*:n','listPrice:c','discountPercent:n','price:c','validityDays:n','validityMonths:n','terms:x','version:n!','publishedTerms:x!#'],['draft','published','archived'],['name','services','sessions','listPrice','discountPercent','price','validityDays','status'],[
 page('create','Create Package',{client:'create'}),exportPage,row('customize','Customize',{in:['price*:c','sessions*:n'],roles:ADMIN}),row('preview','Preview',{client:'preview'}),
 row('publish','Activate',{from:['draft'],tone:'good',confirm:'Activate (publish) this package? Terms are snapshotted and versioned.'}),
 row('sell','Assign to Customer',{from:['published'],in:['customer*','paymentMethod:s(cash|bank_transfer|bkash|nagad|card|online_gateway)']}),del],{archiveOnly:true});
def('customerpackages','Package Sessions','Customer package',['customer*','package*','purchased:n!','redeemed:n!','adjustments:n!','expired:n!','refunded:n!','available:n!','purchaseDate:d','expiryDate:d','invoiceNo','awaitingPayment:b!#','expiryNotified:b!#'],['active','suspended','expired','cancelled','refunded','completed'],['customer','package','usage','available','purchaseDate','expiryDate','status'],[
 exportPage,page('assign','Assign Package',{in:['package*','customer*','paymentMethod:s(cash|bank_transfer|bkash|nagad|card|online_gateway)'],tone:'primary'}),
 row('redeem','Complete Session +1',{from:['active','expired'],in:['appointment','note','adminOverride:b'],roles:SESSION_ROLES,tone:'good',confirm:'Mark one treatment session as completed? This deducts 1 session.'}),
 row('undo_session','Undo Last Session',{in:['reason*'],roles:SESSION_ROLES,confirm:'Reverse the most recent session deduction?'}),
 row('add_session','Add Session',{in:['sessions*:n','reason*'],roles:ADMIN}),row('extend','Extend Validity',{from:['active','expired','suspended'],in:['days*:n','reason*'],roles:ADMIN}),
 row('suspend','Suspend',{from:['active'],to:'suspended',in:['reason']}),row('resume','Resume',{from:['suspended'],to:'active'}),
 row('renew','Renew',{from:['active','expired','completed']}),row('cancel_refund','Cancel / Refund',{from:['active','suspended','expired'],in:['reason*'],confirm:'Cancel and refund remaining sessions per policy?',tone:'danger'}),
 row('view_ledger','View History',{client:'link',link:'session-ledger'}),row('print','Print',{client:'print'})],{noCreate:true,archiveOnly:true});
def('packageledger','Session Ledger','Ledger entry',['customerPackage*','customer','entryType:s(purchase|redeem|adjust|expire|refund)','sessions:n','balanceAfter:n','reference','actor','entryDate:dt'],['posted'],['customer','customerPackage','entryType','sessions','balanceAfter','reference','entryDate'],[exportPage],{immutable:true,noCreate:true});
def('memberships','Memberships','Membership',['customer*','tier:s(Silver|Gold|Platinum)','points:n','benefits:x','startDate:d','endDate:d'],['active','expired','suspended'],['customer','tier','points','startDate','endDate','status'],[
 page('create','Add Membership',{client:'create'}),exportPage,row('add_points','Add Points',{in:['points*:n','reason']}),row('redeem_points','Redeem Points',{in:['points*:n','reason']}),row('renew','Renew',{in:['endDate*:d'],set:{endDate:'$endDate'},to:'active'})]);

// ───────────── Inventory
def('products','Products','Product',['name*','sku*','category','unit','quantity:n','reorderLevel:n','unitCost:c','sellingPrice:c','taxRate:n','supplier','location','expiryDate:d'],['active','blocked','archived'],['name','sku','category','quantity','reorderLevel','unitCost','sellingPrice','status'],[
 page('create','Add Product',{client:'create'}),exportPage,page('export_stock','Export Stock Report',{client:'export'}),
 row('stock_in','Stock In',{in:['quantity*:n','batchNo*','expiryDate*:d','supplier','reason'],roles:INV,from:['active','blocked']}),
 row('stock_out','Stock Out',{in:['quantity*:n','reason*:s(sale|dispense|damage|internal use|return to supplier)'],from:['active'],roles:[...INV,'receptionist','doctor','nurse','therapist','accountant']}),
 row('adjust_stock','Adjust Stock',{in:['adjustment*:n','reason*'],roles:INV}),row('reorder','Reorder',{roles:INV,confirm:'Create a draft purchase order for this product?'}),row('view_batches','View Batches',{client:'link',link:'batch-expiry'}),row('view_movement','View Movement',{client:'link',link:'stock-movement'}),
 row('block','Block',{from:['active'],to:'blocked',in:['reason']}),row('unblock','Unblock',{from:['blocked'],to:'active'}),del],{archiveOnly:true});
def('batches','Batches','Batch',['product*','batchNo*','quantity:n','expiryDate*:d','supplier','receivedDate:d'],['available','blocked','expired','depleted'],['product','batchNo','quantity','expiryDate','supplier','status'],[
 page('create','Add Batch',{client:'create'}),exportPage,row('block','Block',{from:['available'],to:'blocked'}),row('unblock','Unblock',{from:['blocked'],to:'available'}),row('mark_expired','Mark Expired',{from:['available','blocked'],confirm:'Write off remaining stock as expired?'})]);
def('stockmovements','Stock Movements','Movement',['product*','movementType:s(receipt|adjustment|transfer_out|transfer_in|dispense|sale|damage|return|expiry)','quantity:n','balanceAfter:n','reason','reference','actor','movedAt:dt'],['posted'],['product','movementType','quantity','balanceAfter','reason','reference','movedAt'],[exportPage],{immutable:true,noCreate:true});
def('transfers','Stock Transfers','Transfer',['transferNo!','product*','quantity*:n','fromBranch*','toBranch*','requestedBy','received:n!','notes:x'],['requested','approved','dispatched','received','variance','cancelled'],['transferNo','product','quantity','fromBranch','toBranch','received','status'],[
 page('create','Transfer Stock',{client:'create'}),exportPage,row('approve','Approve Transfer',{from:['requested'],to:'approved',roles:INV,tone:'good'}),row('dispatch','Dispatch',{from:['approved'],roles:INV}),
 row('receive','Receive',{from:['dispatched'],in:['receivedQty*:n']}),row('resolve_variance','Resolve Variance',{from:['variance'],in:['note*'],to:'received'}),row('cancel','Cancel',{from:['requested','approved'],to:'cancelled'})],{autoNumber:{field:'transferNo',prefix:'TR'}});
def('suppliers','Suppliers','Supplier',['name*','contactPerson','phone:p','email:e','address','paymentTerms','notes:x'],STATUS_COMMON,['name','contactPerson','phone','email','paymentTerms','status'],[
 page('create','Add Supplier',{client:'create'}),exportPage,row('create_po','Create PO',{client:'link',link:'@suppliers:purchase-orders',preset:{supplier:'$name'}}),del],{archiveOnly:true});
def('purchaseorders','Purchase Orders','Purchase order',['poNumber!','supplier*','orderDate:d','expectedDate:d','total:c!','lines:l!#','emailedAt:dt!','supplierInvoiceNo','supplierInvoice:f','notes:x'],['draft','submitted','approved','ordered','partially_received','received','cancelled'],['poNumber','supplier','orderDate','expectedDate','total','status'],[
 page('create','Create PO',{client:'create'}),exportPage,row('add_item','Add Items',{from:['draft'],in:['product*','quantity*:n','unitCost*:c']}),row('submit','Submit',{from:['draft']}),
 row('approve','Approve',{from:['submitted'],roles:INV,tone:'good'}),row('email_supplier','Send Email',{from:['approved','ordered'],in:['toEmail*:e']}),row('upload_invoice','Upload Purchase Invoice',{in:['supplierInvoiceNo*','file*:f']}),
 row('receive_stock','Receive Stock',{from:['approved','ordered','partially_received'],in:['product*','quantity*:n','batchNo*','expiryDate*:d']}),row('cancel','Cancel',{from:['draft','submitted','approved'],to:'cancelled',confirm:'Cancel this purchase order?'}),row('print','Print',{client:'print'})],{autoNumber:{field:'poNumber',prefix:'PO'},lockedStatuses:['received','cancelled']});
def('goodsreceipts','Goods Receiving','Receipt',['poNumber*','supplier','product*','quantity:n','batchNo','expiryDate:d','receivedBy','receivedAt:dt'],['posted'],['poNumber','supplier','product','quantity','batchNo','expiryDate','receivedAt'],[exportPage],{immutable:true,noCreate:true});

// ───────────── Finance
def('invoices','Invoices','Invoice',['invoiceNo!','customer*','patient','branch','issueDate:d','dueDate:d','lines:l!#','subtotal:c!','discount:c!','tax:c!','total:c!','paid:c!','balance:c!','notes:x'],['draft','finalized','partially_paid','paid','overdue','refunded','cancelled'],['invoiceNo','customer','issueDate','dueDate','total','paid','balance','status'],[
 page('create','Create Invoice',{client:'create'}),exportPage,
 row('add_item','Add Item',{from:['draft'],in:['description*','itemType*:s(service|package|product|charge)','quantity*:n','unitPrice:c']}),row('apply_discount','Apply Discount',{from:['draft'],in:['amount*:c','reason*']}),
 row('finalize','Finalize',{from:['draft'],confirm:'Finalize invoice? Totals will be locked.',tone:'good'}),row('send','Send',{from:['finalized','partially_paid','paid','overdue'],in:['channel*:s(Email|WhatsApp|SMS)']}),
 row('collect_payment','Collect Payment',{from:['finalized','partially_paid','overdue'],in:['amount*:c','method*:s(cash|bank_transfer|bkash|nagad|card|online_gateway)','reference'],tone:'primary'}),
 row('payment_link','Payment Link',{from:['finalized','partially_paid','overdue']}),row('request_refund','Request Refund',{from:['paid','partially_paid'],in:['amount*:c','reason*']}),
 row('credit_note','Credit Note',{from:['finalized','partially_paid','overdue'],in:['amount*:c','reason*'],roles:FIN}),row('print','Print / PDF',{client:'print'}),row('cancel','Cancel',{from:['draft'],to:'cancelled',confirm:'Cancel this draft invoice?'})],
 {autoNumber:{field:'invoiceNo',prefix:'INV'},lockedStatuses:['finalized','partially_paid','paid','overdue','refunded','cancelled'],lockedAllow:['notes'],archiveOnly:true});
def('payments','Payments','Payment',['receiptNo!','invoiceNo','customer','amount*:c','method*:s(cash|bank_transfer|bkash|nagad|card|online_gateway)','reference','paidAt:dt','verifiedBy!','checkoutLink!'],['pending','verified','failed','refunded'],['receiptNo','invoiceNo','customer','amount','method','reference','paidAt','status'],[
 page('create','Add Payment',{client:'create'}),exportPage,row('verify','Verify',{from:['pending'],to:'verified',tone:'good'}),row('mark_failed','Mark Failed',{from:['pending'],to:'failed',in:['reason']}),
 row('allocate','Allocate',{from:['verified'],in:['invoiceNo*']}),row('print_receipt','Print Receipt',{client:'print'})],{autoNumber:{field:'receiptNo',prefix:'RC'},immutable:true});
def('refunds','Refunds','Refund',['refundNo!','invoiceNo*','customer','amount*:c','reason:x','method:s(cash|bank_transfer|bkash|nagad|card|online_gateway)','requestedBy!','approvedBy!','processedAt:dt!'],['requested','approved','rejected','processed'],['refundNo','invoiceNo','customer','amount','reason','status'],[
 page('create','Request Refund',{client:'create'}),exportPage,row('approve','Approve',{from:['requested'],roles:FIN,tone:'good'}),row('reject','Reject',{from:['requested'],in:['reason*'],to:'rejected',roles:FIN,tone:'danger'}),
 row('process','Process',{from:['approved'],roles:FIN,confirm:'Process this refund?'}),row('print','Print',{client:'print'})],{autoNumber:{field:'refundNo',prefix:'RF'}});
def('expenses','Expenses','Expense',['title*','category','payee','date*:d','amount*:c','method:s(cash|bank_transfer|bkash|nagad|card)','branch','attachment:f','notes:x'],['pending','approved','paid','rejected'],['title','category','payee','date','amount','method','status'],[
 page('create','Add Expense',{client:'create'}),exportPage,row('approve','Approve',{from:['pending'],to:'approved',roles:FIN}),row('reject','Reject',{from:['pending'],to:'rejected',in:['reason'],roles:FIN}),row('mark_paid','Mark Paid',{from:['approved'],to:'paid'})]);
def('expensecategories','Expense Categories','Category',['name*','description:x'],STATUS_COMMON,['name','description','status'],[page('create','Add Category',{client:'create'}),exportPage,archive]);
def('cashsessions','Cash Register','Register session',['register*','openedBy','openingFloat:c','cashIn:c!','cashOut:c!','expected:c!','counted:c!','variance:c!','openedAt:dt!','closedAt:dt!','branch','notes:x'],['open','closed','pending_review','approved'],['register','openedBy','openingFloat','expected','counted','variance','openedAt','status'],[
 page('open','Open Register',{in:['register*','openingFloat*:c'],tone:'primary'}),exportPage,
 row('cash_in','Cash In',{from:['open'],in:['amount*:c','reason*']}),row('cash_out','Cash Out',{from:['open'],in:['amount*:c','reason*']}),
 row('close','Close Register',{from:['open'],in:['counted*:c','notes'],confirm:'Close this register? Closing cannot be overwritten.'}),
 row('submit_variance','Submit Variance',{from:['closed'],in:['explanation*:x'],to:'pending_review'}),row('approve_closing','Approve Closing',{from:['closed','pending_review'],to:'approved',roles:FIN,tone:'good'})],{noCreate:true,lockedStatuses:['closed','pending_review','approved']});
def('reconciliations','Reconciliation','Reconciliation',['method*:s(cash|bank_transfer|bkash|nagad|card|online_gateway)','statementDate*:d','statementAmount*:c','systemAmount:c!','difference:c!','notes:x'],['matched','variance'],['method','statementDate','statementAmount','systemAmount','difference','status'],[
 page('reconcile','Reconcile',{in:['method*:s(cash|bank_transfer|bkash|nagad|card|online_gateway)','statementDate*:d','statementAmount*:c'],tone:'primary'}),exportPage],{noCreate:true,immutable:true});

// ───────────── Administration
def('branches','Branches','Branch',['name*','code*','phone:p','email:e','address','manager','timezone','openingHours','holidays','services:l','invoicePrefix'],['active','inactive'],['name','code','phone','manager','timezone','status'],[
 page('create','Add Branch',{client:'create',roles:['super_admin']}),exportPage,row('assign_manager','Assign Manager',{in:['manager*']}),row('configure_hours','Configure Hours',{in:['openingHours*','holidays']}),row('configure_services','Configure Services',{in:['services*']}),
 row('activate','Activate',{from:['inactive'],to:'active',tone:'good'}),row('deactivate','Deactivate',{from:['active'],to:'inactive',confirm:'Deactivate branch? New operations are blocked but history is preserved.',tone:'danger'})],{archiveOnly:true});
def('users','Users','User',['name*','email*:e','role*:s('+ROLES.join('|')+')','branch','phone:p','mfaEnabled:b','lastLogin:dt!'],['invited','active','disabled'],['name','email','role','branch','mfaEnabled','lastLogin','status'],[
 page('invite','Create Login',{in:['name*','email*:e','password','role*:s('+ROLES.join('|')+')','branch'],tone:'primary',roles:ADMIN}),exportPage,
 row('assign_role','Assign Role',{in:['role*:s('+ROLES.join('|')+')'],roles:ADMIN}),row('assign_branch','Assign Branch',{in:['branch*'],roles:ADMIN}),
 row('reset_access','Reset Access',{in:[],confirm:'Generate a new temporary password?',roles:ADMIN}),row('disable','Disable',{from:['active','invited'],to:'disabled',confirm:'Revoke access and sessions?',roles:ADMIN,tone:'danger'}),row('enable','Reactivate',{from:['disabled'],to:'active',roles:ADMIN})],{noCreate:true,archiveOnly:true});
def('roles','Roles','Role',['roleKey*','label','description:x','permissions:l!#'],['active'],['roleKey','label','description'],[exportPage],{noCreate:true});
def('notifications','Notifications','Notification',['title*','type:s(lead|assignment|appointment|payment|follow-up|inventory|system)','recipient','message:x','priority:s(normal|high|critical)','link'],['unread','read','archived'],['title','type','recipient','message','priority','status'],[
 page('mark_all_read','Mark All Read',{}),exportPage,row('mark_read','Mark Read',{from:['unread'],to:'read'}),archive],{noCreate:false});
def('integrations','Integrations','Integration',['name*','provider*','category:s(Messaging|Lead capture|Advertising|Analytics|Payments|Storage)','enabled:b','environment:s(sandbox|production)','accountId','webhookUrl','secret:k','lastSync:dt!','lastError!'],['disconnected','configured','error'],['name','provider','category','environment','enabled','lastSync','status'],[
 page('create','Add Integration',{client:'create',roles:ADMIN}),exportPage,
 row('connect','Connect',{in:['accountId*','secret:k','environment:s(sandbox|production)'],roles:ADMIN,note:'Credentials saved. Live provider verification requires approved Revere-owned accounts.'}),
 row('test_connection','Test Connection',{}),row('sync','Sync Now',{from:['configured']}),row('rotate_secret','Rotate Secret',{in:['secret*:k'],roles:ADMIN}),row('disconnect','Disconnect',{from:['configured','error'],to:'disconnected',confirm:'Disconnect integration?',roles:ADMIN,tone:'danger'})]);
def('settings','General Settings','Setting',['key*','value*','group:s(organization|tax|currency|numbering|notifications|payments|security)','description'],['active'],['key','value','group','description'],[
 page('create','Add Setting',{client:'create',roles:ADMIN}),exportPage],{confirmEdit:true});
def('jobs','Failed Jobs','Job',['jobName*','type','error:x','attempts:n','lastRunAt:dt'],['failed','retrying','resolved'],['jobName','type','error','attempts','lastRunAt','status'],[exportPage,row('retry','Retry',{from:['failed'],to:'retrying',roles:ADMIN}),row('resolve','Resolve',{from:['failed','retrying'],to:'resolved',in:['note']})],{noCreate:true});
def('backups','Backup Status','Backup',['backupId*','type:s(full|incremental)','sizeMb:n','completedAt:dt','location'],['succeeded','failed'],['backupId','type','sizeMb','completedAt','location','status'],[exportPage],{immutable:true,noCreate:true});

def('dropdownoptions','Dropdown Options','Option',['resource*','field*','value*','kind:s(custom|hidden)'],['active'],['resource','field','value','kind'],[],{noCreate:true,immutable:true,titleField:'value'});
/** Business-taxonomy dropdowns the clinic may extend / rename / remove. Workflow dropdowns (status, payment method, movement type…) stay fixed because system logic depends on them. */
export const EDITABLE_OPTIONS=['leads.source','leads.priority','leads.lostReason','campaigns.objective','campaigns.channel','tasks.type','tasks.priority','appointments.source','feedback.source','templates.category','templates.language','patients.gender','patientfiles.category','integrations.category','automations.actionType'];
export const RESOURCES=R;
export const resourceByKey=(key:string)=>R.find(r=>r.key===key);
export const moduleByKey=resourceByKey; // backwards compatible name

const S=(slug:string,label:string,resource:string,o:Partial<SubDef>={}):SubDef=>({slug,label,resource,...o});
export const MODULES:ModuleDef[]=[
 {key:'leads',label:'Leads & Pipeline',group:'CRM',icon:'ClipboardList',submodules:[S('lead-list','Leads','leads',{view:'workspace',help:'Everything about your leads in one place: switch between List and Board, filter, and see the numbers.'}),S('follow-up-queue','Follow-up Queue','tasks',{filter:{status:['pending','escalated']}}),
S('duplicate-review','Duplicate Review','leads',{view:'duplicates'}),S('source-analytics','Lead Sources','leads',{view:'analytics',groupBy:'source',filter:{status:[...LEAD_STAGES]},help:'Where your leads come from and which channel converts best.'}),S('lost-reasons','Lost Reasons','leads',{view:'analytics',groupBy:'lostReason',filter:{status:['lost']}})]},
 {key:'callcenter',label:'Call Center',group:'CRM',icon:'Phone',submodules:[S('lead-queue','Lead Queue','leads',{filter:{status:['new','contacted','interested','consultation_requested','appointment_booked']},columns:['name','phone','source','owner','status','lastContactedAt','nextFollowUp'],help:'Open this to work leads: use Log Call on a lead after every call. Stage, follow-up and history update automatically.'}),
  S('unassigned','Unassigned Leads','leads',{filter:{special:'unassigned'},columns:['name','phone','source','priority','campaign','status']}),
  S('agent-performance','Agent Performance','leads',{view:'analytics',groupBy:'owner',filter:{status:[...LEAD_STAGES]},help:'Leads handed to each agent and how many became customers.'}),
  S('call-log','Call Log','calllogs'),S('calls-by-agent','Calls by Agent','calllogs',{view:'analytics',groupBy:'agent'}),S('call-outcomes','Call Outcomes','calllogs',{view:'analytics',groupBy:'outcome'}),
  S('follow-ups','Follow-up Queue','tasks',{filter:{status:['pending','escalated']}})]},
 {key:'customers',label:'Customers & CRM',group:'CRM',icon:'Users',submodules:[S('customer-list','Customers','customers',{view:'workspace',help:'All your customers in one place. Use “View 360” on a row to see their leads, appointments, invoices, packages and messages.'})]},
 {key:'tasks',label:'Follow-ups & Tasks',group:'CRM',icon:'CalendarCheck',submodules:[S('task-list','Task List','tasks'),S('follow-up-calendar','Follow-up Calendar','tasks',{view:'calendar',dateField:'dueDate'}),S('overdue-tasks','Overdue Tasks','tasks',{filter:{special:'overdue'}}),S('team-workload','Team Workload','tasks',{view:'analytics',groupBy:'assignee'})]},
 {key:'conversations',label:'Communication Center',group:'Communication',icon:'MessageSquare',submodules:[S('unified-inbox','Unified Inbox','conversations',{view:'inbox',help:'Facebook, Messenger, Instagram and WhatsApp messages in one place. Replies follow each channel\'s 24-hour messaging window.'}),S('all-conversations','All Conversations','conversations'),S('templates','Templates','templates'),S('bulk-messaging','Bulk Messaging','bulkmessages'),
  S('automation','Automation','automations'),S('automation-runs','Automation Runs','automationruns'),S('suppression-list','Suppression List','suppression'),S('consent-center','Consent Center','customers',{columns:['name','phone','email','marketingConsent','status'],help:'Opted-out customers are excluded from marketing sends.'})]},
 {key:'social',label:'Social Media Integration',group:'Communication',icon:'Share2',submodules:[
  S('platforms','Overview','socialaccounts',{view:'platforms',help:'Connect Revere\'s Meta assets once. Leads and messages then flow into the CRM and the Unified Inbox automatically.'}),
  S('facebook-lead-ads','Facebook Lead Ads','socialaccounts',{filter:{where:{platform:'Facebook Lead Ads'}}}),S('messenger','Messenger','socialaccounts',{filter:{where:{platform:'Messenger'}}}),
  S('instagram-dm','Instagram DM','socialaccounts',{filter:{where:{platform:'Instagram DM'}}}),S('whatsapp-business','WhatsApp Business','socialaccounts',{filter:{where:{platform:'WhatsApp Business'}}}),
  S('social-leads','Social Leads','leads',{filter:{special:'social'},columns:['name','phone','email','source','campaign','adName','owner','status']}),
  S('integration-settings','Integration Settings','socialaccounts'),S('webhook-events','Webhook Events','webhookevents'),S('integration-logs','Integration Logs','integrationlogs')]},
 {key:'appointments',label:'Appointments',group:'Clinic',icon:'CalendarDays',submodules:[S('calendar','Calendar','appointments',{view:'calendar',dateField:'dateTime'}),S('appointment-list','Appointment List','appointments'),S('doctor-schedule','Doctor Schedule','schedules'),
  S('availability','Availability','appointments',{view:'availability'}),S('check-in-queue','Check-in Queue','appointments',{filter:{status:['confirmed','checked_in','in_progress']}}),S('no-show-review','No-show Review','appointments',{filter:{status:['cancelled','no_show']}})]},
 {key:'patients',label:'Patients',group:'Clinic',icon:'HeartPulse',submodules:[S('patient-list','Patient List','patients'),S('patient-registration','Patient Registration','patients',{openCreate:true}),S('medical-history','Medical History','patients',{columns:['patientCode','name','allergies','alerts','medicalHistory','status']}),
  S('documents','Documents','patientfiles',{filter:{where:{kind:'document'}}}),S('photo-gallery','Photo Gallery','patientfiles',{view:'gallery',filter:{where:{kind:'photo'}}}),S('consent','Consent','consents')]},
 {key:'encounters',label:'EMR & Clinical Records',group:'Clinic',icon:'Stethoscope',submodules:[S('encounter-list','Encounter List','encounters'),S('consultation','Consultation','encounters',{filter:{status:['draft']}}),S('diagnosis','Diagnosis','encounters',{columns:['patient','doctor','diagnosis','assessment','status']}),
  S('treatment-plan','Treatment Plan','treatmentplans'),S('prescription','Prescription','prescriptions'),S('treatment-session','Treatment Session','treatmentsessions'),S('clinical-documents','Clinical Documents','patientfiles')]},
 {key:'staff',label:'Doctors & Staff',group:'People',icon:'BriefcaseMedical',submodules:[S('doctor-list','Doctor List','staff',{filter:{where:{role:'doctor'}}}),S('staff-list','Staff List','staff',{filter:{whereNot:{role:'doctor'}}}),S('profile','Profile','staff'),
  S('schedule','Schedule','schedules',{filter:{where:{type:'available'}}}),S('leave-block-time','Leave & Block Time','schedules',{filter:{where:{type:'blocked'}}}),S('attendance','Attendance','attendance'),S('role-assignment','Role Assignment','staff',{columns:['name','role','accessRole','branch','status']})]},
 {key:'services',label:'Services',group:'Catalog',icon:'Sparkles',submodules:[S('service-list','Service List','services'),S('categories','Categories','servicecategories'),S('service-detail','Service Detail','services',{columns:['name','description','duration','bufferMinutes','requiresConsultation','preparation']}),
  S('branch-availability','Branch Availability','services',{columns:['name','branches','doctors','price','status']}),S('price-history','Price History','pricehistory'),S('performance','Performance','appointments',{view:'analytics',groupBy:'service'})]},
 {key:'packages',label:'Packages & Memberships',group:'Catalog',icon:'Package',submodules:[S('package-list','Package List','packages'),S('package-builder','Package Builder','packages',{openCreate:true}),S('package-detail','Customer Packages','customerpackages',{help:'Complete Session +1 deducts a session only when the treatment is actually done. Booking an appointment never deducts.'}),
  S('session-ledger','Session History','packageledger'),S('redemption','Redemption','customerpackages',{filter:{status:['active']}}),S('expiring-packages','Expiring Packages','customerpackages',{filter:{special:'pkgexpiring'}}),
  S('purchase-history','Purchase History','customerpackages',{columns:['customer','package','purchaseDate','invoiceNo','purchased','usage','expiryDate','status']}),S('memberships','Memberships','memberships')]},
 {key:'products',label:'Inventory & Pharmacy',group:'Inventory',icon:'Boxes',submodules:[S('product-list','Product List','products'),S('stock-overview','Stock Overview','products',{view:'analytics',groupBy:'category'}),S('batch-expiry','Batch & Expiry','batches'),
  S('stock-movement','Stock Movement','stockmovements'),S('low-stock','Stock Alerts','products',{filter:{special:'lowstock'},help:'Products at or below reorder level. Use Reorder to draft a purchase order.'}),S('expiry-alerts','Expiry Alerts','batches',{filter:{special:'expiring'},help:'Batches expired or expiring within 60 days. Expired stock cannot be sold or dispensed.'}),S('stock-transfers','Stock Transfers','transfers')]},
 {key:'suppliers',label:'Suppliers & Purchase Orders',group:'Inventory',icon:'Building2',submodules:[S('supplier-list','Supplier List','suppliers'),S('purchase-orders','Purchase Orders','purchaseorders'),S('goods-receiving','Goods Receiving','goodsreceipts'),S('purchase-history','Purchase History','purchaseorders',{filter:{status:['received','partially_received']}})]},
 {key:'invoices',label:'Invoices & Payments',group:'Finance',icon:'Receipt',submodules:[S('invoice-list','Invoice List','invoices'),S('invoice-detail','Invoice Detail','invoices',{columns:['invoiceNo','customer','patient','subtotal','discount','tax','total','paid','balance','status']}),
  S('payment-collection','Payment Collection','payments',{openCreate:false}),S('payment-history','Payment History','payments'),S('refund-requests','Refund Requests','refunds')]},
 {key:'expenses',label:'Expenses & Cash Register',group:'Finance',icon:'Wallet',submodules:[S('expense-list','Expense List','expenses'),S('expense-categories','Expense Categories','expensecategories'),S('cash-register','Cash Register','cashsessions',{filter:{status:['open']}}),
  S('cash-closing','Cash Closing','cashsessions',{filter:{status:['closed','pending_review','approved']}}),S('reconciliation','Reconciliation','reconciliations')]},
 {key:'reports',label:'Reports & Analytics',group:'Insights',icon:'BarChart3',submodules:[
  S('executive','Executive Dashboard','invoices',{view:'report'}),S('lead-crm','Lead & CRM Reports','leads',{view:'report'}),S('social','Social Media & Communication','conversations',{view:'report'}),S('customer','Customer Reports','customers',{view:'report'}),
  S('appointment','Appointment Reports','appointments',{view:'report'}),S('patient','Patient & Treatment Reports','patients',{view:'report'}),S('staff','Doctor & Staff Reports','staff',{view:'report'}),S('service','Service Reports','services',{view:'report'}),
  S('package','Package Reports','packages',{view:'report'}),S('inventory','Pharmacy & Inventory Reports','products',{view:'report'}),S('purchase','Purchase & Supplier Reports','purchaseorders',{view:'report'}),S('sales','Sales & Billing Reports','invoices',{view:'report'}),
  S('finance','Financial & Accounts Reports','invoices',{view:'report'}),S('automation','Marketing Automation & Retention','conversations',{view:'report'}),S('feedback','Feedback & Reviews','feedback',{view:'report'})]},
 {key:'notifications',label:'Notifications',group:'Insights',icon:'Bell',submodules:[S('notification-center','Notification Center','notifications'),S('notification-rules','Notification Rules','automations'),S('delivery-log','Delivery Log','deliverylog')]},
 {key:'branches',label:'Branches & Organization',group:'Administration',icon:'Building2',submodules:[S('organization-overview','Organization Overview','branches',{view:'overview'}),S('branch-list','Branch List','branches'),S('branch-detail','Branch Detail','branches',{columns:['name','code','address','manager','email','invoicePrefix','status']}),
  S('working-hours','Working Hours','branches',{columns:['name','openingHours','holidays','timezone','status']})]},
 {key:'users',label:'Users & Roles',group:'Administration',icon:'ShieldCheck',submodules:[S('user-list','User List','users'),S('invite-user','Invite User','users',{help:'Use the Invite User button; a temporary password is shown once.'}),S('user-profile','User Profile','users',{columns:['name','email','phone','role','branch','mfaEnabled','lastLogin']}),
  S('roles-permissions','Roles & Permissions','roles',{view:'matrix'}),S('branch-access','Branch Access','users',{columns:['name','email','role','branch','status']})]},
 {key:'integrations',label:'Integrations & Settings',group:'Administration',icon:'Settings',submodules:[S('integration-hub','Integration Hub','integrations'),S('whatsapp','WhatsApp','integrations',{filter:{where:{category:'Messaging'}}}),S('email','Email','integrations',{filter:{where:{provider:'Email'}}}),S('sms','SMS','integrations',{filter:{where:{provider:'SMS'}}}),
  S('meta-ads','Meta Ads','integrations',{filter:{where:{provider:'Meta'}}}),S('google-ads','Google Ads','integrations',{filter:{where:{provider:'Google Ads'}}}),S('payment-gateways','Payment Gateways','integrations',{filter:{where:{category:'Payments'}}}),
  S('general-settings','General Settings','settings'),S('audit-log','Audit Log','settings',{view:'audit'}),S('failed-jobs','Failed Jobs','jobs'),S('backup-status','Backup Status','backups')]}
];
