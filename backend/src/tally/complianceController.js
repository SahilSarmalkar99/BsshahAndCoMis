const nodemailer = require('nodemailer');
const { requestTally } = require('./tallyService');
const TallySettings = require('./models/TallySettings');
const TallyComplianceConfig = require('./models/TallyComplianceConfig');

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { const n = Number(String(v ?? '0').replace(/,/g,'')); return Number.isFinite(n) ? n : 0; };
const decode = v => String(v ?? '').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").trim();
function rows(xml, tag, wanted) {
  const out=[]; const re=new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)<\\/${tag}>`,'gi');
  for(const m of String(xml).matchAll(re)) { const row={}; const a=(m[1]||'').match(/\bNAME=["']([^"']+)["']/i); if(a) row.NAME=decode(a[1]); for(const f of wanted){const x=m[2].match(new RegExp(`<${f}\\b[^>]*>([\\s\\S]*?)<\\/${f}>`,'i'));if(x)row[f]=decode(x[1].replace(/<[^>]+>/g,''));} if(Object.keys(row).length)out.push(row); }
  return out;
}
async function tallyCollection(name,type,fields,from,to) {
  const settings=await TallySettings.findOne({key:'default'}).lean();
  const result=await requestTally(name,{company:settings?.companyName,requestType:'Collection',collectionType:type,fetchFields:fields,fromDate:from,toDate:to});
  return {settings,items:rows(result.xml,type.toUpperCase(),fields.map(x=>x.toUpperCase()))};
}
function transporter() {
  if(!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) throw new Error('SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM.');
  return nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:String(process.env.SMTP_SECURE||'false')==='true',auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}});
}
function validEmails(list) { return (Array.isArray(list)?list:[]).map(x=>String(x).trim()).filter(x=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)); }
async function getConfig(req,res) { const c=await TallyComplianceConfig.findOne({key:'default'}).lean(); res.json({success:true,item:c||{cashFlowClassifications:{},monthlyRecipients:[],reminderCc:[],reminderMinimumDaysOverdue:1,reminderMinimumAmount:0}}); }
async function saveConfig(req,res) {
 const b=req.body||{}; const classifications=b.cashFlowClassifications||{};
 if(!classifications||typeof classifications!=='object'||Array.isArray(classifications)) return res.status(400).json({success:false,message:'cashFlowClassifications must be an object mapping exact Tally ledger names to Operating, Investing or Financing.'});
 const allowed=new Set(['Operating','Investing','Financing']); for(const [k,v] of Object.entries(classifications)) if(!k.trim()||!allowed.has(v)) return res.status(400).json({success:false,message:`Invalid cash-flow classification for ${k}.`});
 const monthlyRecipients=validEmails(b.monthlyRecipients), reminderCc=validEmails(b.reminderCc);
 if((b.monthlyRecipients||[]).length!==monthlyRecipients.length||(b.reminderCc||[]).length!==reminderCc.length) return res.status(400).json({success:false,message:'One or more email addresses are invalid.'});
 const item=await TallyComplianceConfig.findOneAndUpdate({key:'default'},{$set:{cashFlowClassifications:classifications,monthlyRecipients,reminderCc,reminderMinimumDaysOverdue:Math.max(1,Math.min(365,Number(b.reminderMinimumDaysOverdue)||1)),reminderMinimumAmount:Math.max(0,num(b.reminderMinimumAmount)),updatedBy:req.user._id}},{upsert:true,new:true,runValidators:true});
 res.json({success:true,item,message:'Compliance configuration saved.'});
}
async function cashFlow(req,res) {
 try { const [l,v,c]=await Promise.all([tallyCollection('Compliance Cash Flow Ledgers','Ledger',['Name','Parent','OpeningBalance','ClosingBalance']),tallyCollection('Compliance Cash Flow Vouchers','Voucher',['Date','VoucherTypeName','VoucherNumber','PartyLedgerName','Amount','Narration'],req.query.from,req.query.to),TallyComplianceConfig.findOne({key:'default'}).lean()]);
 const classifications=c?.cashFlowClassifications||{}; const items=l.items.map(x=>({ledger:x.NAME||'',group:x.PARENT||'',opening:num(x.OPENINGBALANCE),closing:num(x.CLOSINGBALANCE),movement:num(x.CLOSINGBALANCE)-num(x.OPENINGBALANCE),classification:classifications[x.NAME]||'Unclassified'}));
 const totals={Operating:0,Investing:0,Financing:0,Unclassified:0}; for(const x of items)totals[x.classification]=(totals[x.classification]||0)+x.movement;
 res.json({success:true,report:'cash-flow',company:l.settings?.companyName,period:{from:req.query.from||null,to:req.query.to||null},totals,items,vouchers:v.items.length,unclassified:items.filter(x=>x.classification==='Unclassified').map(x=>x.ledger),limitations:['Classification is driven by exact ledger-name mappings configured by an administrator. Validate mappings with your accountant and reconcile totals to TallyPrime before reporting.']});
 } catch(e){res.status(502).json({success:false,message:e.message});}
}
async function gstValidation(req,res) {
 try { const {items,settings}=await tallyCollection('GST Compliance Vouchers','Voucher',['Date','VoucherTypeName','VoucherNumber','PartyLedgerName','Amount','PartyGSTIN','GSTIN','IGSTAmount','CGSTAmount','SGSTAmount','CESSAmount','PlaceOfSupply','GSTRegistrationType','HSNCode','Rate'],req.query.from,req.query.to);
 const checks=items.map(v=>{const gstin=v.PARTYGSTIN||v.GSTIN||'';const tax=num(v.IGSTAMOUNT)+num(v.CGSTAMOUNT)+num(v.SGSTAMOUNT)+num(v.CESSAMOUNT);const issues=[];if(!v.DATE)issues.push('Missing voucher date');if(!v.VOUCHERNUMBER)issues.push('Missing voucher number');if(!gstin)issues.push('Missing party GSTIN');else if(!/^[0-9A-Z]{15}$/.test(gstin))issues.push('Invalid GSTIN format');if(!v.PLACEOFSUPPLY)issues.push('Missing place of supply');if(!v.HSNCODE)issues.push('Missing HSN/SAC');if(tax>0&&!v.RATE)issues.push('Tax rate missing');return {voucherNumber:v.VOUCHERNUMBER||'',date:v.DATE||'',party:v.PARTYLEDGERNAME||'',gstin,taxableOrVoucherAmount:num(v.AMOUNT),tax,issues,status:issues.length?'REVIEW':'BASIC_CHECKS_PASSED'};});
 res.json({success:true,report:'gst-validation',company:settings?.companyName,total:checks.length,passed:checks.filter(x=>!x.issues.length).length,reviewRequired:checks.filter(x=>x.issues.length).length,items:checks,limitations:['This performs field-presence and GSTIN-format checks only. It does not calculate or certify GSTR-1/3B, match GSTR-2B, verify place-of-supply rules or connect to the GST portal. Import portal statement data for a true reconciliation.']});
 }catch(e){res.status(502).json({success:false,message:e.message});}
}
async function tdsReconciliation(req,res) {
 try { const {items,settings}=await tallyCollection('TDS Compliance Vouchers','Voucher',['Date','VoucherTypeName','VoucherNumber','PartyLedgerName','PartyPAN','TDSSection','TDSNatureOfPayment','TDSAmount'],req.query.from,req.query.to);
 const challans=Array.isArray(req.body?.challans)?req.body.challans:[]; const byKey=new Map(challans.map(c=>[`${String(c.section||'').toUpperCase()}|${String(c.pan||'').toUpperCase()}`,num(c.amount)]));
 const deductions=items.map(v=>{const key=`${String(v.TDSSECTION||'').toUpperCase()}|${String(v.PARTYPAN||'').toUpperCase()}`;const expected=byKey.get(key);const issues=[];if(!v.PARTYPAN||!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v.PARTYPAN))issues.push('Missing or invalid deductee PAN');if(!v.TDSSECTION)issues.push('Missing TDS section');if(!(num(v.TDSAMOUNT)>0))issues.push('Missing/non-positive TDS amount');if(expected===undefined&&challans.length)issues.push('No matching challan input for PAN and section');return {date:v.DATE||'',voucherNumber:v.VOUCHERNUMBER||'',deductee:v.PARTYLEDGERNAME||'',pan:v.PARTYPAN||'',section:v.TDSSECTION||'',tdsAmount:num(v.TDSAMOUNT),challanAmount:expected??null,difference:expected===undefined?null:num(v.TDSAMOUNT)-expected,issues};});
 res.json({success:true,report:'tds-reconciliation',company:settings?.companyName,total:deductions.length,challanRowsProvided:challans.length,items:deductions,unmatched:deductions.filter(x=>x.difference!==null&&Math.abs(x.difference)>0.01).length,limitations:['Challan reconciliation is only performed against challans supplied in this request, grouped by PAN and section. Provide verified challan data (BSR/date/serial/amount) for challan-level reconciliation. This is not a validated 24Q/26Q/27Q return file.']});
 }catch(e){res.status(502).json({success:false,message:e.message});}
}
async function monthlyMisSend(req,res) {
 try { const c=await TallyComplianceConfig.findOne({key:'default'}).lean(); const to=validEmails(req.body?.to?.length?req.body.to:c?.monthlyRecipients); if(!to.length)return res.status(400).json({success:false,message:'Configure monthlyRecipients or provide a valid to list.'});
 const from=String(req.body?.from||new Date(new Date().getFullYear(),new Date().getMonth()-1,1).toISOString().slice(0,10)); const toDate=String(req.body?.toDate||new Date(new Date().getFullYear(),new Date().getMonth(),0).toISOString().slice(0,10));
 const [g,l,v,b]=await Promise.all([tallyCollection('Monthly MIS Groups','Group',['Name','Parent','IsRevenue']),tallyCollection('Monthly MIS Ledgers','Ledger',['Name','Parent','OpeningBalance','ClosingBalance']),tallyCollection('Monthly MIS Vouchers','Voucher',['Date','VoucherTypeName','VoucherNumber','Amount'],from,toDate),tallyCollection('Monthly MIS Bills','Bills',['Name','BillDate','ClosingBalance'])]);
 const receivables=b.items.filter(x=>num(x.CLOSINGBALANCE)>0).reduce((n,x)=>n+num(x.CLOSINGBALANCE),0),payables=Math.abs(b.items.filter(x=>num(x.CLOSINGBALANCE)<0).reduce((n,x)=>n+num(x.CLOSINGBALANCE),0));
 const html=`<h2>Monthly MIS - ${esc(g.settings?.companyName||'TallyPrime')}</h2><p>Period: ${esc(from)} to ${esc(toDate)}</p><table border="1" cellpadding="6" cellspacing="0"><tr><th>Metric</th><th>Value</th></tr><tr><td>Ledgers</td><td>${l.items.length}</td></tr><tr><td>Groups</td><td>${g.items.length}</td></tr><tr><td>Vouchers</td><td>${v.items.length}</td></tr><tr><td>Receivables</td><td>${receivables.toFixed(2)}</td></tr><tr><td>Payables</td><td>${payables.toFixed(2)}</td></tr></table><p>Management summary only. Reconcile with native TallyPrime reports before decisions.</p>`;
 const info=await transporter().sendMail({from:process.env.SMTP_FROM||process.env.SMTP_USER,to,subject:`Monthly MIS | ${g.settings?.companyName||'TallyPrime'} | ${from} to ${toDate}`,html});res.json({success:true,message:'Monthly MIS email sent.',messageId:info.messageId,recipients:to,period:{from,to:toDate},summary:{ledgers:l.items.length,groups:g.items.length,vouchers:v.items.length,receivables,payables}});
 }catch(e){res.status(502).json({success:false,message:e.message});}
}
async function debtorReminderPreview(req,res) {
 try { const {items,settings}=await tallyCollection('Debtor Reminder Bills','Bills',['Name','BillDate','DueDate','BillCreditPeriod','ClosingBalance','Email','EmailId','PartyEmail']); const c=await TallyComplianceConfig.findOne({key:'default'}).lean(); const now=new Date();now.setHours(0,0,0,0);const minDays=Number(c?.reminderMinimumDaysOverdue||1),minAmount=num(c?.reminderMinimumAmount);
 const selected=items.filter(x=>num(x.CLOSINGBALANCE)>0).map(x=>{const raw=String(x.DUEDATE||x.BILLDATE||'').replace(/[^0-9]/g,'');let due=raw.length===8?new Date(+raw.slice(0,4),+raw.slice(4,6)-1,+raw.slice(6,8)):null;if(due&&x.BILLCREDITPERIOD&&!x.DUEDATE){const m=String(x.BILLCREDITPERIOD).match(/\d+/);if(m)due.setDate(due.getDate()+Number(m[0]));}const days=due?Math.floor((now-due)/86400000):null;return {party:x.NAME||'',email:x.EMAIL||x.EMAILID||x.PARTYEMAIL||'',billDate:x.BILLDATE||'',dueDate:due?due.toISOString().slice(0,10):'',daysOverdue:days,amount:num(x.CLOSINGBALANCE)};}).filter(x=>x.daysOverdue>=minDays&&x.amount>=minAmount);
 res.json({success:true,company:settings?.companyName,total:items.length,eligible:selected.length,ready:selected.filter(x=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email)).length,missingEmail:selected.filter(x=>!x.email).length,items:selected});
 }catch(e){res.status(502).json({success:false,message:e.message});}
}
async function debtorReminderSend(req,res) {
 try { const previewRes={}; let rowsData; const {items,settings}=await tallyCollection('Debtor Reminder Bills','Bills',['Name','BillDate','DueDate','BillCreditPeriod','ClosingBalance','Email','EmailId','PartyEmail']);const c=await TallyComplianceConfig.findOne({key:'default'}).lean();const now=new Date();now.setHours(0,0,0,0);const minDays=Number(c?.reminderMinimumDaysOverdue||1),minAmount=num(c?.reminderMinimumAmount);
 const eligible=items.map(x=>{const raw=String(x.DUEDATE||x.BILLDATE||'').replace(/[^0-9]/g,'');let due=raw.length===8?new Date(+raw.slice(0,4),+raw.slice(4,6)-1,+raw.slice(6,8)):null;if(due&&x.BILLCREDITPERIOD&&!x.DUEDATE){const m=String(x.BILLCREDITPERIOD).match(/\d+/);if(m)due.setDate(due.getDate()+Number(m[0]));}return {party:x.NAME||'',email:x.EMAIL||x.EMAILID||x.PARTYEMAIL||'',dueDate:due,days:due?Math.floor((now-due)/86400000):null,amount:num(x.CLOSINGBALANCE)};}).filter(x=>x.days>=minDays&&x.amount>=minAmount&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email));
 const mailer=transporter(),sent=[],failed=[];for(const x of eligible){try{const info=await mailer.sendMail({from:process.env.SMTP_FROM||process.env.SMTP_USER,to:x.email,cc:validEmails(c?.reminderCc),subject:`Payment reminder - outstanding amount ${x.amount.toFixed(2)}`,text:`Dear ${x.party},\n\nOur records indicate an outstanding amount of ${x.amount.toFixed(2)} which was due on ${x.dueDate.toISOString().slice(0,10)} (${x.days} days overdue). Kindly review and arrange payment. If already paid, please share the payment details.\n\nRegards,\nAccounts Team`});sent.push({party:x.party,email:x.email,messageId:info.messageId});}catch(e){failed.push({party:x.party,email:x.email,error:e.message});}}
 res.json({success:failed.length===0,sent:sent.length,failed:failed.length,details:{sent,failed},company:settings?.companyName});
 }catch(e){res.status(502).json({success:false,message:e.message});}
}
module.exports={getConfig,saveConfig,cashFlow,gstValidation,tdsReconciliation,monthlyMisSend,debtorReminderPreview,debtorReminderSend};
