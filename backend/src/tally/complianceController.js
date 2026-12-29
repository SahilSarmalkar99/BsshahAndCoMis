const nodemailer = require('nodemailer');
const { requestTally } = require('./tallyService');
const TallySettings = require('./models/TallySettings');
const TallyComplianceConfig = require('./models/TallyComplianceConfig');
const XLSX = require('xlsx');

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

function tagValue(xml, tag) {
 const escaped=tag.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const re=new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`,'i');
 const m=String(xml||'').match(re); return m?decode(m[1].replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')):'';
}
function xmlBlocks(xml, tag) {
 const escaped=tag.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const source=String(xml||''), re=new RegExp(`<${escaped}\\b[^>]*>|<\\/${escaped}\\s*>`,'gi');
 const out=[]; let depth=0,start=-1,m;
 while((m=re.exec(source))){if(/^<\//.test(m[0])){if(depth>0&&!--depth){out.push(source.slice(start,re.lastIndex));start=-1;}}else if(/\/>$/.test(m[0])){}else{if(depth===0)start=m.index;depth++;}}
 return out;
}
function cleanDate(value) {
 const v=String(value||'').replace(/[^0-9]/g,'');
 if(v.length!==8)return '';
 return `${v.slice(0,4)}-${v.slice(4,6)}-${v.slice(6,8)}`;
}
function money(value){return Math.round((Number(value)||0)*100)/100;}
function parseRate(value){const m=String(value||'').replace(/,/g,'').match(/-?\d+(?:\.\d+)?/);return m?Number(m[0]):0;}

function masterRecords(xml, tag) {
 const records=[];
 for(const block of xmlBlocks(xml,tag)) {
  const record={};
  for(const field of ['NAME','PARTYGSTIN','GSTIN','STATE','STATENAME','PLACEOFSUPPLY','GSTREGISTRATIONTYPE','GSTHSNCODE','HSNCODE','GSTTAXRATE','GSTRATE','TAXRATE','RATE']) {
   const value=tagValue(block,field); if(value) record[field]=value;
  }
  if(record.NAME) records.push(record);
 }
 return records;
}
function normalizedName(value) { return String(value||'').trim().toLowerCase().replace(/\s+/g,' '); }
function gstr1FromXml(xml, options={}) {
 const blocks=xmlBlocks(xml,'VOUCHER'); const invoices=[]; const seen=new Set();
 const b2clThreshold=Number(options.b2clThreshold??100000);
 for(const block of blocks) {
  const type=tagValue(block,'VOUCHERTYPENAME')||tagValue(block,'VOUCHERTYPE');
  if(!/sales|credit note|debit note|export/i.test(type)) continue;
  if(/yes|true/i.test(tagValue(block,'ISCANCELLED'))||/yes|true/i.test(tagValue(block,'ISOPTIONAL'))) continue;
  const date=cleanDate(tagValue(block,'DATE')); const number=tagValue(block,'VOUCHERNUMBER')||tagValue(block,'REFERENCE');
  const party=tagValue(block,'PARTYLEDGERNAME')||tagValue(block,'BASICBUYERNAME')||tagValue(block,'BASICBASEPARTYNAME');
  const registrationRaw=tagValue(block,'GSTREGISTRATIONTYPE');
  const ledgerMaster=(options.ledgerMap||new Map()).get(normalizedName(party))||{};
  const effectiveGstin=(tagValue(block,'PARTYGSTIN')||tagValue(block,'GSTIN')||ledgerMaster.PARTYGSTIN||ledgerMaster.GSTIN||'').toUpperCase();
  const effectivePos=tagValue(block,'PLACEOFSUPPLY')||tagValue(block,'STATENAME')||ledgerMaster.PLACEOFSUPPLY||ledgerMaster.STATE||ledgerMaster.STATENAME||'';
  const registration=(registrationRaw||ledgerMaster.GSTREGISTRATIONTYPE||'').toLowerCase();
  const gstin=effectiveGstin;
  const pos=effectivePos;
  const note=/credit note/i.test(type)?'C':/debit note/i.test(type)?'D':'';
  // Tally exports can expose the same entries through both ALL* and legacy
  // collection names. Prefer the ALL* collection when present; concatenating
  // both aliases double-counts taxable ledger values and GST.
  const allLedgerEntries=xmlBlocks(block,'ALLLEDGERENTRIES.LIST');
  const ledgerEntries=allLedgerEntries.length?allLedgerEntries:xmlBlocks(block,'LEDGERENTRIES.LIST');
  const allInventoryEntries=xmlBlocks(block,'ALLINVENTORYENTRIES.LIST');
  const inventory=allInventoryEntries.length?allInventoryEntries:xmlBlocks(block,'INVENTORYENTRIES.LIST');
  let partyAmount=0,igst=0,cgst=0,sgst=0,cess=0,taxableLedger=0; const hsnMap=new Map();
  for(const entry of ledgerEntries){
   const ledger=tagValue(entry,'LEDGERNAME'); const name=ledger.toLowerCase(); const amount=Math.abs(num(tagValue(entry,'AMOUNT')));
   if(ledger.toLowerCase()===party.toLowerCase()) partyAmount=amount;
   else if(/\bigst\b/.test(name)) igst+=amount;
   else if(/\bcgst\b/.test(name)) cgst+=amount;
   else if(/\bsgst\b|\butgst\b/.test(name)) sgst+=amount;
   else if(/\bcess\b/.test(name)) cess+=amount;
   else if(ledger&&!/round.?off|discount|tds|tcs|freight|shipping/.test(name)) taxableLedger+=amount;
  }
  for(const entry of inventory){
   const stockName=tagValue(entry,'STOCKITEMNAME')||tagValue(entry,'NAME');
   const stockMaster=(options.stockMap||new Map()).get(normalizedName(stockName))||{};
   const hsn=tagValue(entry,'GSTHSNCode')||tagValue(entry,'HSNCODE')||tagValue(entry,'GSTHSNNAME')||stockMaster.GSTHSNCODE||stockMaster.HSNCODE||'';
   const qty=tagValue(entry,'ACTUALQTY')||tagValue(entry,'BILLEDQTY');
   const rateText=tagValue(entry,'RATE'); const rate=parseRate(tagValue(entry,'GSTRATE')||tagValue(entry,'GSTTAXRATE')||rateText||stockMaster.GSTTAXRATE||stockMaster.GSTRATE||stockMaster.TAXRATE||stockMaster.RATE);
   const amount=Math.abs(num(tagValue(entry,'AMOUNT'))); const item=stockName;
   const key=`${hsn}|${rate}`; const prior=hsnMap.get(key)||{hsnSac:hsn,description:item,quantity:0,rate,taxableValue:0};
   prior.taxableValue+=amount; const q=parseRate(qty); if(q)prior.quantity+=q; hsnMap.set(key,prior);
  }
  // Do not display a synthetic "Missing / 0%" HSN row when Tally has not
  // returned a usable HSN/SAC code or a positive inventory taxable amount.
  const hsnRows=[...hsnMap.values()]
   .filter(x=>String(x.hsnSac||'').trim()&&x.taxableValue>0)
   .map(x=>({...x,taxableValue:money(x.taxableValue)}));
  const inventoryTaxable=hsnRows.reduce((sum,row)=>sum+row.taxableValue,0);
  const taxable=inventoryTaxable>0?inventoryTaxable:taxableLedger;
  const tax=igst+cgst+sgst+cess;
  const invoiceValue=partyAmount||taxable+tax;
  const isExport=/export/i.test(type)||/export|sez/i.test(registration);
  const isRegistered=/regular|composition|registered/i.test(registration)||gstin.length===15;
  const interstate=igst>0 || (/inter.?state/i.test(pos)&&!/(intra.?state)/i.test(pos));
  const section=isExport?'EXP':note?(isRegistered?'CDNR':'CDNUR'):isRegistered?'B2B':(interstate&&invoiceValue>b2clThreshold?'B2CL':'B2CS');
  const key=[date,number,party,type].join('|'); if(seen.has(key))continue;seen.add(key);
  const issues=[]; if(!date)issues.push('Missing/invalid voucher date');if(!number)issues.push('Missing invoice number');if(!party)issues.push('Missing recipient name');
  if(isRegistered&&!/^[0-9A-Z]{15}$/.test(gstin))issues.push('Missing or invalid recipient GSTIN');
  if(!isExport&&!pos)issues.push('Missing place of supply');if(!(taxable>=0))issues.push('Invalid taxable value');
  if(inventory.length&&!hsnRows.length)issues.push('Inventory lines found but HSN/SAC was not returned');
  if(!inventory.length&&!ledgerEntries.length)issues.push('Tally returned no ledger or inventory entry details');
  if(taxable===0&&invoiceValue>0)issues.push('Taxable value could not be derived from voucher entries');
  invoices.push({date,invoiceNumber:number,voucherType:type,partyName:party,recipientGstin:gstin,placeOfSupply:pos,registrationType:registration,section,noteType:note||null,invoiceValue:money(invoiceValue),taxableValue:money(taxable),igst:money(igst),cgst:money(cgst),sgst:money(sgst),cess:money(cess),hsnSummary:hsnRows,issues,status:issues.length?'REVIEW':'REVIEWED_FIELDS'});
 }
 const totals={invoices:invoices.length,taxableValue:0,invoiceValue:0,igst:0,cgst:0,sgst:0,cess:0};
 for(const x of invoices)for(const k of ['taxableValue','invoiceValue','igst','cgst','sgst','cess'])totals[k]=money(totals[k]+x[k]);
 const sections={};for(const x of invoices){sections[x.section]??={count:0,invoiceValue:0,taxableValue:0,igst:0,cgst:0,sgst:0,cess:0};const s=sections[x.section];s.count++;for(const k of ['invoiceValue','taxableValue','igst','cgst','sgst','cess'])s[k]=money(s[k]+x[k]);}
 const hsnSummaryMap=new Map();for(const invoice of invoices)for(const row of invoice.hsnSummary){const key=`${row.hsnSac}|${row.rate}`;const v=hsnSummaryMap.get(key)||{hsnSac:row.hsnSac,rate:row.rate,quantity:0,taxableValue:0};v.quantity+=row.quantity;v.taxableValue=money(v.taxableValue+row.taxableValue);hsnSummaryMap.set(key,v);}
 return {invoices,totals,sections,hsnSummary:[...hsnSummaryMap.values()],sourceVoucherCount:blocks.length,b2clThreshold};
}
async function gstr1(req,res) {
 try {
  if(!req.query.from||!req.query.to) return res.status(400).json({success:false,message:'from and to dates are required (YYYY-MM-DD).'});
  if(req.query.from>req.query.to) return res.status(400).json({success:false,message:'From date must be on or before To date.'});
  const settings=await TallySettings.findOne({key:'default'}).lean();
  const result=await requestTally('GSTR1SalesVoucherExport',{company:settings?.companyName,requestType:'Collection',collectionType:'Voucher',fromDate:req.query.from,toDate:req.query.to,fetchFields:['Date','VoucherTypeName','VoucherNumber','Reference','PartyLedgerName','BasicBuyerName','BasicBasePartyName','PartyGSTIN','GSTIN','PlaceOfSupply','StateName','GSTRegistrationType','Amount','LedgerEntries.*','AllLedgerEntries.*','InventoryEntries.*','AllInventoryEntries.*','GSTHSNCode','HSNCode','GSTTaxRate','Rate','IGSTAmount','CGSTAmount','SGSTAmount','CESSAmount','IsCancelled','IsOptional']});
  let ledgerMap=new Map(),stockMap=new Map(),resolution={enabled:false,ledgerMasters:0,stockMasters:0};
  if(String(req.query.resolve||'').toLowerCase()==='true'||req.query.resolve==='1') {
   const [ledgerResult,stockResult]=await Promise.all([
    requestTally('GSTR1LedgerMasterLookup',{company:settings?.companyName,requestType:'Collection',collectionType:'Ledger',fetchFields:['Name','PartyGSTIN','GSTIN','State','StateName','PlaceOfSupply','GSTRegistrationType']}),
    requestTally('GSTR1StockMasterLookup',{company:settings?.companyName,requestType:'Collection',collectionType:'StockItem',fetchFields:['Name','GSTHSNCode','HSNCode','GSTTaxRate','GSTRATE','TaxRate','Rate']})
   ]);
   const ledgers=masterRecords(ledgerResult.xml,'LEDGER'),stocks=masterRecords(stockResult.xml,'STOCKITEM');
   ledgerMap=new Map(ledgers.map(x=>[normalizedName(x.NAME),x]));stockMap=new Map(stocks.map(x=>[normalizedName(x.NAME),x]));
   resolution={enabled:true,ledgerMasters:ledgers.length,stockMasters:stocks.length};
  }
  const parsed=gstr1FromXml(result.xml,{b2clThreshold:100000,ledgerMap,stockMap});
  if(resolution.enabled) {
   resolution.gstinResolved=parsed.invoices.filter(x=>x.recipientGstin).length;
   resolution.placeOfSupplyResolved=parsed.invoices.filter(x=>x.placeOfSupply).length;
   resolution.hsnRowsResolved=parsed.hsnSummary.length;
  }
  res.json({success:true,report:'gstr-1-preparation',company:settings?.companyName,period:{from:req.query.from,to:req.query.to},...parsed,resolution,reviewRequired:parsed.invoices.filter(x=>x.issues.length).length,readyForReview:parsed.invoices.filter(x=>!x.issues.length).length,status:'PREPARATION_REVIEW',limitations:['Review all invoice classifications and tax totals against the company’s native TallyPrime GST reports for the same period.','The B2CL threshold is configurable in this implementation and must be confirmed for the selected return period and current GSTN rules.','This endpoint does not submit a return to GSTN.']});
 } catch(e){res.status(502).json({success:false,message:e.message||'Unable to prepare GSTR-1 from TallyPrime.'});}
}


function headerKey(value) { return String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function pick(row, aliases) {
 const wanted = new Set(aliases.map(headerKey));
 for (const [key, value] of Object.entries(row || {})) if (wanted.has(headerKey(key))) return value;
 return '';
}
function invoiceDate(value) {
 if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0,10);
 if (typeof value === 'number') { const d = XLSX.SSF.parse_date_code(value); if (d) return `${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`; }
 const raw = String(value ?? '').trim(); if (!raw) return '';
 const iso = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/); if (iso) return `${iso[1]}-${iso[2].padStart(2,'0')}-${iso[3].padStart(2,'0')}`;
 const dmy = raw.match(/^(\d{1,2})[-/]([A-Za-z0-9]{1,3})[-/](\d{2,4})$/);
 if (dmy) { const months = {jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12}; const m = months[dmy[2].toLowerCase().slice(0,3)] || Number(dmy[2]); const y = Number(dmy[3]) < 100 ? 2000 + Number(dmy[3]) : Number(dmy[3]); if (m >= 1 && m <= 12) return `${y}-${String(m).padStart(2,'0')}-${String(Number(dmy[1])).padStart(2,'0')}`; }
 const parsed = new Date(raw); return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0,10);
}
function parseGstr2bWorkbook(buffer) {
 const workbook = XLSX.read(buffer, {type:'buffer', cellDates:true}); const invoices=[]; const supportedSheets=[];
 const aliases = { gstin:['GSTIN of supplier','GSTIN/UIN of Supplier','Supplier GSTIN','GSTIN'], party:['Trade/Legal name','Trade Name','Legal Name','Supplier Name'], number:['Invoice number','Invoice No','Document Number','Note Number'], date:['Invoice date','Invoice Date','Document Date','Note Date'], value:['Invoice value','Invoice Value','Document Value'], taxable:['Taxable Value','Taxable value'], igst:['Integrated Tax','Integrated Tax Amount','IGST'], cgst:['Central Tax','Central Tax Amount','CGST'], sgst:['State/UT Tax','State Tax','State/UT Tax Amount','SGST'], cess:['Cess','Cess Amount'] };
 for (const sheetName of workbook.SheetNames) {
  const normalized = headerKey(sheetName); if (!['b2b','b2ba','cdn','cdnr','cdnra','impg','impgsez','isd','isda'].includes(normalized)) continue;
  const sheet=workbook.Sheets[sheetName]; const matrix=XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:true});
  const headerIndex=matrix.findIndex((line,index)=>index<20 && line.some(cell=>['gstinofsupplier','gstinuinofsupplier','suppliergstin'].includes(headerKey(cell))) && line.some(cell=>['invoicenumber','invoiceno','documentnumber','notenumber'].includes(headerKey(cell))));
  if(headerIndex<0) continue;
  const headers=matrix[headerIndex].map(x=>String(x??'').trim());
  const rows=matrix.slice(headerIndex+1).filter(line=>line.some(v=>String(v??'').trim()!=='')).map(line=>Object.fromEntries(headers.map((h,i)=>[h,line[i]??''])));
  if (!rows.length) continue;
  supportedSheets.push(sheetName);
  for (const row of rows) {
   const number=String(pick(row,aliases.number)||'').trim(); const gstin=String(pick(row,aliases.gstin)||'').trim().toUpperCase();
   if (!number || !gstin) continue;
   invoices.push({supplierGstin:gstin,supplierName:String(pick(row,aliases.party)||'').trim(),invoiceNumber:number,invoiceDate:invoiceDate(pick(row,aliases.date)),invoiceValue:money(num(pick(row,aliases.value))),taxableValue:money(num(pick(row,aliases.taxable))),igst:money(num(pick(row,aliases.igst))),cgst:money(num(pick(row,aliases.cgst))),sgst:money(num(pick(row,aliases.sgst))),cess:money(num(pick(row,aliases.cess))),sourceSheet:sheetName});
  }
 }
 if (!invoices.length) throw new Error('No GSTR-2B invoice rows found. Upload the GST portal Excel file containing B2B/B2BA/CDNR sheets with supplier GSTIN and invoice number columns.');
 return {invoices,sheets:supportedSheets};
}
function purchaseInvoicesFromXml(xml) {
 return xmlBlocks(xml,'VOUCHER').map(block=>{
  const type=tagValue(block,'VOUCHERTYPENAME')||tagValue(block,'VOUCHERTYPE');
  if (!/purchase|debit note|credit note/i.test(type) || /yes|true/i.test(tagValue(block,'ISCANCELLED')) || /yes|true/i.test(tagValue(block,'ISOPTIONAL'))) return null;
  const invoiceNumber=tagValue(block,'REFERENCE')||tagValue(block,'VOUCHERNUMBER');
  const date=cleanDate(tagValue(block,'DATE')); const supplierGstin=(tagValue(block,'PARTYGSTIN')||tagValue(block,'GSTIN')||'').toUpperCase();
  if (!invoiceNumber) return null;
  const taxableValue=money(num(tagValue(block,'TAXABLEVALUE'))||num(tagValue(block,'AMOUNT')));
  return {supplierGstin,invoiceNumber:String(invoiceNumber).trim(),invoiceDate:date?`${date.slice(0,4)}-${date.slice(4,6)}-${date.slice(6,8)}`:'',supplierName:tagValue(block,'PARTYLEDGERNAME'),invoiceValue:money(Math.abs(num(tagValue(block,'AMOUNT')))),taxableValue:Math.abs(taxableValue),igst:Math.abs(num(tagValue(block,'IGSTAMOUNT'))),cgst:Math.abs(num(tagValue(block,'CGSTAMOUNT'))),sgst:Math.abs(num(tagValue(block,'SGSTAMOUNT'))),cess:Math.abs(num(tagValue(block,'CESSAMOUNT'))),voucherType:type};
 }).filter(Boolean);
}
async function gstr2bReconcile(req,res) {
 try {
  if (!req.file?.buffer) return res.status(400).json({success:false,message:'Upload the GSTR-2B Excel file (.xlsx or .xls).'});
  if (!['xlsx','xls'].includes(String(req.file.originalname).split('.').pop().toLowerCase())) return res.status(400).json({success:false,message:'Only .xlsx and .xls GSTR-2B files are supported.'});
  if (!req.body?.from || !req.body?.to) return res.status(400).json({success:false,message:'from and to dates are required.'});
  if (req.body.from > req.body.to) return res.status(400).json({success:false,message:'From date must be on or before To date.'});
  const portal=parseGstr2bWorkbook(req.file.buffer); const settings=await TallySettings.findOne({key:'default'}).lean();
  const result=await requestTally('GSTR2BPurchaseVoucherExport',{company:settings?.companyName,requestType:'Collection',collectionType:'Voucher',fromDate:req.body.from,toDate:req.body.to,fetchFields:['Date','VoucherTypeName','VoucherNumber','Reference','PartyLedgerName','PartyGSTIN','GSTIN','Amount','TaxableValue','IGSTAmount','CGSTAmount','SGSTAmount','CESSAmount','IsCancelled','IsOptional']});
  const tally=purchaseInvoicesFromXml(result.xml); const norm=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const key=x=>`${norm(x.supplierGstin)}|${norm(x.invoiceNumber)}`; const tallyMap=new Map(); for(const x of tally){const k=key(x);if(!tallyMap.has(k))tallyMap.set(k,[]);tallyMap.get(k).push(x);}
  const matchedKeys=new Set(); const items=portal.invoices.map(p=>{const candidates=tallyMap.get(key(p))||[];const t=candidates.find(x=>!matchedKeys.has(x))||candidates[0];const issues=[];if(!p.supplierGstin||!/^[0-9A-Z]{15}$/.test(p.supplierGstin))issues.push('Invalid or missing supplier GSTIN');if(!p.invoiceDate)issues.push('Missing/invalid portal invoice date');if(!t)issues.push('Missing in Tally purchase vouchers');else{matchedKeys.add(t);if(p.invoiceDate&&t.invoiceDate&&p.invoiceDate!==t.invoiceDate)issues.push('Invoice date mismatch');for(const f of ['taxableValue','igst','cgst','sgst','cess'])if(Math.abs(num(p[f])-num(t[f]))>1)issues.push(`${f} mismatch (portal ${p[f]}, Tally ${t[f]})`);}return {...p,tallyInvoice:t?{invoiceNumber:t.invoiceNumber,invoiceDate:t.invoiceDate,invoiceValue:t.invoiceValue,taxableValue:t.taxableValue,igst:t.igst,cgst:t.cgst,sgst:t.sgst,cess:t.cess}:null,status:issues.length?'REVIEW':'MATCHED',issues};});
  const missingIn2b=tally.filter(x=>!matchedKeys.has(x)).map(x=>({...x,status:'MISSING_IN_GSTR2B',issues:['Purchase voucher not found in uploaded GSTR-2B']}));
  res.json({success:true,report:'gstr-2b-reconciliation',company:settings?.companyName,period:{from:req.body.from,to:req.body.to},sourceSheets:portal.sheets,portalCount:portal.invoices.length,tallyPurchaseCount:tally.length,matched:items.filter(x=>x.status==='MATCHED').length,reviewRequired:items.filter(x=>x.status==='REVIEW').length,missingInTally:items.filter(x=>x.issues.includes('Missing in Tally purchase vouchers')).length,missingInGstr2b:missingIn2b.length,items:[...items,...missingIn2b],limitations:['Invoice matching uses normalized supplier GSTIN and invoice number; date and tax amounts are compared after matching. Review amendments, credit/debit notes, duplicate invoice numbers and tolerance exceptions manually.','The uploaded workbook is parsed from supported B2B, B2BA, CDNR, CDNRA and import-related sheets; other GSTR-2B sections are not reconciled.','This is a reconciliation aid only. It does not connect to GSTN or determine ITC eligibility. Validate against the GST portal and TallyPrime before claiming ITC.']});
 } catch(e) { res.status(502).json({success:false,message:e.message||'GSTR-2B reconciliation failed.'}); }
}


function parseBankStatement(buffer) {
 const wb=XLSX.read(buffer,{type:'buffer',cellDates:true});
 const rowsOut=[];
 const dateAliases=['date','transactiondate','valuedate','postingdate'];
 const amountAliases=['amount','transactionamount','withdrawaldeposit','netamount'];
 const debitAliases=['debit','withdrawal','withdrawals','debitamount','withdrawalamount'];
 const creditAliases=['credit','deposit','deposits','creditamount','depositamount'];
 const refAliases=['referenceno','referencenumber','chequeno','chequenumber','utrno','utrnumber','transactionid','instrumentno'];
 const descAliases=['description','narration','particulars','transactiondetails','remarks'];
 const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const dateValue=v=>{
  if(v instanceof Date&&!Number.isNaN(v.getTime())) return v.toISOString().slice(0,10);
  if(typeof v==='number'){const d=XLSX.SSF.parse_date_code(v);if(d)return `${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`;}
  const x=String(v||'').trim(); if(!x)return '';
  let m=x.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if(m){let y=Number(m[3]);if(y<100)y+=2000;return `${y}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`;}
  const d=new Date(x);return Number.isNaN(d.getTime())?'':d.toISOString().slice(0,10);
 };
 const amount=v=>{const n=Number(String(v??'').replace(/[₹,\s]/g,'').replace(/[()]/g,''));return Number.isFinite(n)?n:0;};
 for(const sheetName of wb.SheetNames){
  const matrix=XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,defval:'',raw:true});
  const hi=matrix.findIndex((r,i)=>i<30&&r.some(x=>dateAliases.includes(norm(x)))&&r.some(x=>[...amountAliases,...debitAliases,...creditAliases].includes(norm(x))));
  if(hi<0)continue;
  const headers=matrix[hi].map(norm);
  const idx=aliases=>headers.findIndex(h=>aliases.includes(h));
  const di=idx(dateAliases),ai=idx(amountAliases),db=idx(debitAliases),ci=idx(creditAliases),ri=idx(refAliases),ni=idx(descAliases);
  for(const row of matrix.slice(hi+1)){
   const date=dateValue(row[di]); if(!date)continue;
   const debit=db>=0?Math.abs(amount(row[db])):0,credit=ci>=0?Math.abs(amount(row[ci])):0;
   const raw=ai>=0?amount(row[ai]):0;
   const signed=ai>=0?raw:(credit-debit);
   if(!signed&&!debit&&!credit)continue;
   rowsOut.push({date,amount:Math.abs(signed||credit||debit),direction:(signed<0||debit>0&&credit===0)?'DEBIT':'CREDIT',reference:ri>=0?String(row[ri]||'').trim():'',description:ni>=0?String(row[ni]||'').trim():'',sourceSheet:sheetName});
  }
 }
 if(!rowsOut.length)throw new Error('No bank transactions found. Include a header row with Date and Amount, or Date, Debit and Credit columns.');
 return rowsOut;
}
function bankVoucherEntriesFromXml(xml, bankLedger) {
 const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const target=norm(bankLedger), out=[];
 for(const block of xmlBlocks(xml,'VOUCHER')){
  if(/yes|true/i.test(tagValue(block,'ISCANCELLED'))||/yes|true/i.test(tagValue(block,'ISOPTIONAL')))continue;
  const date=cleanDate(tagValue(block,'DATE'));if(!date)continue;
  const voucherDate=`${date.slice(0,4)}-${date.slice(4,6)}-${date.slice(6,8)}`;
  const entries=xmlBlocks(block,'ALLLEDGERENTRIES.LIST');
  const legacy=entries.length?entries:xmlBlocks(block,'LEDGERENTRIES.LIST');
  for(const entry of legacy){
   if(norm(tagValue(entry,'LEDGERNAME'))!==target)continue;
   const raw=num(tagValue(entry,'AMOUNT'));if(!raw)continue;
   const bankAlloc=xmlBlocks(entry,'BANKALLOCATIONS.LIST')[0]||'';
   out.push({date:voucherDate,amount:Math.abs(raw),direction:raw<0?'DEBIT':'CREDIT',reference:tagValue(bankAlloc,'INSTRUMENTNUMBER')||tagValue(bankAlloc,'TRANSACTIONID')||tagValue(block,'REFERENCE')||tagValue(block,'VOUCHERNUMBER'),description:tagValue(block,'NARRATION'),voucherNumber:tagValue(block,'VOUCHERNUMBER'),voucherType:tagValue(block,'VOUCHERTYPENAME'),ledger:bankLedger});
  }
 }
 return out;
}
async function bankReconcile(req,res) {
 try {
  if(!req.file?.buffer)return res.status(400).json({success:false,message:'Upload a bank statement in .xlsx, .xls or .csv format.'});
  const ext=String(req.file.originalname||'').split('.').pop().toLowerCase();
  if(!['xlsx','xls','csv'].includes(ext))return res.status(400).json({success:false,message:'Only .xlsx, .xls and .csv files are supported.'});
  const bankLedger=String(req.body?.bankLedger||'').trim();
  if(!bankLedger)return res.status(400).json({success:false,message:'Enter the exact bank ledger name as it appears in TallyPrime.'});
  const from=String(req.body?.from||''),to=String(req.body?.to||'');
  if(!from||!to||from>to)return res.status(400).json({success:false,message:'Provide a valid date range.'});
  const tolerance=Math.max(0,Math.min(5,Number(req.body?.tolerance??1)));
  const statement=parseBankStatement(req.file.buffer).filter(x=>x.date>=from&&x.date<=to);
  const settings=await TallySettings.findOne({key:'default'}).lean();
  const result=await requestTally('BankReconciliationVoucherExport',{company:settings?.companyName,requestType:'Collection',collectionType:'Voucher',fromDate:from,toDate:to,fetchFields:['Date','VoucherTypeName','VoucherNumber','Reference','Narration','IsCancelled','IsOptional','AllLedgerEntries.LedgerName','AllLedgerEntries.Amount','AllLedgerEntries.BankAllocations.InstrumentNumber','AllLedgerEntries.BankAllocations.TransactionID']});
  const tally=bankVoucherEntriesFromXml(result.xml,bankLedger);
  const used=new Set(); const items=statement.map((st,i)=>{
   const candidates=tally.map((t,index)=>({t,index})).filter(({t,index})=>!used.has(index)&&t.direction===st.direction&&Math.abs(t.amount-st.amount)<=tolerance);
   const exactRef=candidates.find(({t})=>st.reference&&t.reference&&normBankRef(st.reference)===normBankRef(t.reference));
   const dateMatch=candidates.find(({t})=>t.date===st.date);
   const chosen=exactRef||dateMatch||candidates[0]; if(chosen)used.add(chosen.index);
   const t=chosen?.t||null;
   const issues=[];if(!t)issues.push('No matching Tally bank voucher found');
   else if(t.date!==st.date)issues.push('Transaction date differs');
   else if(Math.abs(t.amount-st.amount)>0.01)issues.push('Amount differs');
   if(st.reference&&t?.reference&&normBankRef(st.reference)!==normBankRef(t.reference))issues.push('Reference differs');
   return {...st,status:!issues.length?'MATCHED':'REVIEW',issues,tallyVoucher:t};
  });
  const missingInBank=tally.filter((_,i)=>!used.has(i)).map(t=>({...t,status:'MISSING_IN_BANK_STATEMENT',issues:['Tally bank entry not found in uploaded statement']}));
  const matched=items.filter(x=>x.status==='MATCHED').length;
  res.json({success:true,report:'bank-reconciliation',company:settings?.companyName,bankLedger,period:{from,to},statementCount:statement.length,tallyCount:tally.length,matched,reviewRequired:items.length-matched,missingInBank:missingInBank.length,items:[...items,...missingInBank],limitations:['Matching uses debit/credit direction and amount tolerance, preferring reference and date matches. Review all suggested matches; identical same-value transactions may require manual confirmation.','Tally data is only as complete as the configured local TallyPrime connection and the selected bank ledger. No voucher is created, altered or cleared by this workflow.']});
 }catch(e){res.status(502).json({success:false,message:e.message||'Bank reconciliation failed.'});}
}
function normBankRef(value){return String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');}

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
module.exports={getConfig,saveConfig,cashFlow,gstValidation,gstr1,gstr2bReconcile,bankReconcile,tdsReconciliation,monthlyMisSend,debtorReminderPreview,debtorReminderSend,gstr1FromXml};
