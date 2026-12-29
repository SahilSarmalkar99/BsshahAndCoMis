const { requestTally, postRawTally } = require('./tallyService');

function esc(v='') { return String(v).replace(/[<>&'"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&apos;','"':'&quot;'}[c])); }
function decode(v='') { return String(v).replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(_,n)=>{const code=Number(n);return code>0&&code<=0x10ffff?String.fromCodePoint(code):'';}).replace(/&#x([\da-f]+);/gi,(_,n)=>{const code=parseInt(n,16);return code>0&&code<=0x10ffff?String.fromCodePoint(code):'';}).replace(/[\u0000-\u001f\u007f-\u009f]/g,' ').replace(/\s+/g,' ').trim(); }
function amount(v) { const n=Number(String(v||'0').replace(/,/g,'')); return Number.isFinite(n)?n:0; }
function extractRows(xml, type) {
  const rows = [];
  const re = new RegExp(`<${type}\\b([^>]*)>([\\s\\S]*?)<\\/${type}>`, 'gi');
  for (const match of String(xml).matchAll(re)) {
    const attrs = match[1] || '';
    const inner = match[2] || '';
    const row = {};
    const nameAttr = attrs.match(/\bNAME\s*=\s*["']([^"']+)["']/i);
    if (nameAttr) row.NAME = decode(nameAttr[1]);
    for (const field of ['NAME','PARENT','OPENINGBALANCE','CLOSINGBALANCE','ISREVENUE','ISDEEMEDPOSITIVE','DATE','VOUCHERTYPENAME','VOUCHERNUMBER','PARTYLEDGERNAME','AMOUNT','NARRATION','BASEUNITS','GSTREGISTRATIONTYPE','GSTIN','PARTYGSTIN','PARTYPAN','TAXUNITNAME','VOUCHERKEY','GUID','MASTERID','ALTERID','REFERENCE','BASICBASEPARTYNAME','PARTYNAME','PARTYLEDGERNAME','LEDGERNAME','LEDGERENTRIES.LIST','ALLLEDGERENTRIES.LIST','RATEDETAILS.LIST','IGSTAMOUNT','CGSTAMOUNT','SGSTAMOUNT','CESSAMOUNT','TDSDEDUCTEEISSPECIALRATE','TDSNATUREOFPAYMENT','TDSSECTION','TDSRATE','TDSAMOUNT','EMAIL','EMAILID','PARTYEMAIL','BASEUNITS','CLOSINGVALUE','CATEGORY','BILLDATE','BILLCREDITPERIOD','DUEDATE','BILLNAME','BILLTYPE','BILLAMOUNT','BILLALLOCATIONS.LIST']) {
      const fieldRe = new RegExp(`<${field}\\b[^>]*>([\\s\\S]*?)<\\/${field}>`, 'i');
      const value = inner.match(fieldRe);
      if (value) row[field] = decode(value[1].replace(/<[^>]+>/g, ''));
    }
    if (Object.keys(row).length) rows.push(row);
  }
  const selfClosing = new RegExp(`<${type}\\b([^>]*)\\/>`, 'gi');
  for (const match of String(xml).matchAll(selfClosing)) {
    const name = (match[1] || '').match(/\bNAME\s*=\s*["']([^"']+)["']/i);
    if (name && !rows.some(row => row.NAME === decode(name[1]))) rows.push({ NAME: decode(name[1]) });
  }
  return rows;
}

async function collection(name,type,fields,company,from,to) {
  const vars=[company?`<SVCURRENTCOMPANY>${esc(company)}</SVCURRENTCOMPANY>`:'',from?`<SVFROMDATE TYPE="Date">${esc(from.replace(/-/g,''))}</SVFROMDATE>`:'',to?`<SVTODATE TYPE="Date">${esc(to.replace(/-/g,''))}</SVTODATE>`:''].join('');
  const fetch=fields.map(f=>`<FETCH>${esc(f)}</FETCH>`).join('');
  const xml=`<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>${esc(name)}</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>${vars}</STATICVARIABLES><TDL><TDLMESSAGE><COLLECTION NAME="${esc(name)}"><TYPE>${type}</TYPE>${fetch}</COLLECTION></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>`;
  const result=await requestTally(name,{company,fromDate:from,toDate:to,requestType:'Collection',collectionType:type,fetchFields:fields});
  return extractRows(result.xml,type.toUpperCase());
}
const fields={
  groups:['Name','Parent','IsRevenue','IsDeemedPositive'],
  ledgers:['Name','Parent','OpeningBalance','ClosingBalance'],
  vouchers:['Date','VoucherTypeName','VoucherNumber','PartyLedgerName','Amount','Narration','PartyGSTIN','PartyPAN','IGSTAmount','CGSTAmount','SGSTAmount','CESSAmount','TDSAmount','TDSSection','TDSNatureOfPayment','Email','EmailId','PartyEmail'],
  stockItems:['Name','Parent','BaseUnits','ClosingBalance','ClosingValue'],
  costCentres:['Name','Parent','Category'],
  bills:['Name','Parent','BillDate','ClosingBalance','BillCreditPeriod','DueDate','Reference','IsDeemedPositive','Email','EmailId','PartyEmail']
};
async function health(req,res) {
 try { const result=await requestTally('MIS Health Companies',{requestType:'Collection',collectionType:'Company',fetchFields:['Name']}); return res.json({status:'ok',tally_reachable:true,company:'configured',companies:extractRows(result.xml,'COMPANY').length}); }
 catch(e) { return res.status(502).json({status:'error',tally_reachable:false,detail:e.message}); }
}
async function raw(req,res) {
 if(process.env.TALLY_ALLOW_WRITES!=='true') return res.status(403).json({message:'Raw Tally operations are disabled. Set TALLY_ALLOW_WRITES=true only after reviewing the controls.'});
 if(req.user?.role!=='ADMIN') return res.status(403).json({message:'Administrator access required for raw Tally XML.'});
 if(typeof req.body!=='string'||!req.body.trim()) return res.status(400).json({message:'XML request body is required.'});
 try { const result=await postRawTally(req.body); return res.type('application/xml').send(result); }
 catch(e) { return res.status(502).json({message:e.message}); }
}
async function get(req,res) {
 const company=req.query.company || undefined, from=req.query.from || undefined, to=req.query.to || undefined;
 const rawKey=req.params.resource; const key=rawKey==='profit-loss'?'profit-loss':rawKey==='balance-sheet'?'balance-sheet':rawKey;
 try {
  if(key==='company') {
    const result=await requestTally('MIS Companies',{requestType:'Collection',collectionType:'Company',fetchFields:['Name','StartingFrom','BooksFrom','Email','StateName','CompanyNumber']});
    return res.json({items:extractRows(result.xml,'COMPANY')});
  }
  if(key==='groups') return res.json({items:await collection('MIS Groups','Group',fields.groups,company)});
  if(key==='ledgers') {
    let items=await collection('MIS Ledgers','Ledger',fields.ledgers,company);
    if(req.query.group) items=items.filter(x=>(x.PARENT||'').toLowerCase()===String(req.query.group).toLowerCase());
    items.forEach(x=>{x.OPENINGBALANCE=amount(x.OPENINGBALANCE);x.CLOSINGBALANCE=amount(x.CLOSINGBALANCE);});
    return res.json({items,total:items.length});
  }
  if(key==='ledger') {
    const items=await collection('MIS Ledgers','Ledger',fields.ledgers,company);
    const item=items.find(x=>(x.NAME||'').toLowerCase()===decode(req.params.name).toLowerCase());
    return item?res.json(item):res.status(404).json({message:'Ledger not found'});
  }
  if(key==='groups-ledgers') {
    const [groups,ledgers]=await Promise.all([collection('MIS Groups','Group',fields.groups,company),collection('MIS Ledgers','Ledger',fields.ledgers,company)]);
    const items=groups.map(g=>({...g,ledgers:ledgers.filter(l=>(l.PARENT||'').toLowerCase()===(g.NAME||'').toLowerCase())}));
    return res.json({group_count:groups.length,ledger_count:ledgers.length,items});
  }
  if(key==='group-ledgers') {
    const all=await collection('MIS Ledgers','Ledger',fields.ledgers,company);
    const items=all.filter(l=>(l.PARENT||'').toLowerCase()===decode(req.params.name).toLowerCase());
    return res.json({group:req.params.name,ledger_count:items.length,items});
  }
  if(key==='stock-items') return res.json({items:await collection('MIS Stock Items','StockItem',fields.stockItems,company)});
  if(key==='cost-centres') return res.json({items:await collection('MIS Cost Centres','CostCentre',fields.costCentres,company)});
  if(key==='vouchers'||key==='daybook') {
    let items=await collection('MIS Vouchers','Voucher',fields.vouchers,company,from,to);
    if(req.query.type) items=items.filter(x=>(x.VOUCHERTYPENAME||'').toLowerCase()===String(req.query.type).toLowerCase());
    if(req.query.party) items=items.filter(x=>(x.PARTYLEDGERNAME||'').toLowerCase().includes(String(req.query.party).toLowerCase()));
    const offset=Math.max(0,Number(req.query.offset)||0), limit=Math.min(500,Math.max(1,Number(req.query.limit)||100));
    return res.json({items:items.slice(offset,offset+limit),total:items.length,offset,from,to});
  }
  if(key==='trial-balance'||key==='profit-loss'||key==='balance-sheet') {
    const [groups,ledgers]=await Promise.all([collection('MIS Groups','Group',fields.groups,company),collection('MIS Ledgers','Ledger',fields.ledgers,company)]);
    const byGroup={}; let debit=0,credit=0;
    const map=new Map(groups.map(g=>[g.NAME,g]));
    for(const l of ledgers) {
      const g=map.get(l.PARENT); const v=amount(l.CLOSINGBALANCE);
      if(key==='profit-loss' && g?.ISREVENUE!=='Yes') continue;
      if(key==='balance-sheet' && g?.ISREVENUE==='Yes') continue;
      byGroup[l.PARENT||'Unassigned']=(byGroup[l.PARENT||'Unassigned']||0)+v;
      if(v<0) credit+=Math.abs(v); else debit+=v;
    }
    return res.json({by_group:byGroup,ledger_count:ledgers.length,debit_total:debit,credit_total:credit,net:debit-credit});
  }
  if(key==='financial-reports') {
    const report=String(req.query.report||'mis').toLowerCase();
    const [groups,ledgers,vouchers,bills]=await Promise.all([
      collection('MIS Groups','Group',fields.groups,company),
      collection('MIS Ledgers','Ledger',fields.ledgers,company),
      collection('MIS Vouchers','Voucher',fields.vouchers,company,from,to),
      collection('MIS Bills','Bills',fields.bills,company)
    ]);
    const byName=new Map(groups.map(g=>[String(g.NAME||'').toLowerCase(),g]));
    const moneyRows=ledgers.map(l=>({...l,OPENINGBALANCE:amount(l.OPENINGBALANCE),CLOSINGBALANCE:amount(l.CLOSINGBALANCE)}));
    if(report==='debtors'||report==='creditors') {
      const sign=report==='debtors'?1:-1;
      const today=new Date(); today.setHours(0,0,0,0);
      const parseTallyDate=value=>{const raw=String(value||'').replace(/[^0-9]/g,'');if(raw.length!==8)return null;const d=new Date(Number(raw.slice(0,4)),Number(raw.slice(4,6))-1,Number(raw.slice(6,8)));return Number.isNaN(d.getTime())?null:d;};
      const addCreditDays=(date,period)=>{if(!date)return null;const m=String(period||'').match(/(\d+)/);if(!m)return null;const d=new Date(date);d.setDate(d.getDate()+Number(m[1]));return d;};
      const items=bills.filter(b=>amount(b.CLOSINGBALANCE)*sign>0).map(b=>{const billDate=parseTallyDate(b.BILLDATE);const dueDate=parseTallyDate(b.DUEDATE)||addCreditDays(billDate,b.BILLCREDITPERIOD);const ageDays=dueDate?Math.max(0,Math.floor((today-dueDate)/86400000)):null;const ageBucket=ageDays===null?'Unknown due date':ageDays<=0?'Not due':ageDays<=30?'1-30 days':ageDays<=60?'31-60 days':ageDays<=90?'61-90 days':'90+ days';return {party:b.NAME||'',parent:b.PARENT||'',billDate:b.BILLDATE||'',dueDate:dueDate?dueDate.toISOString().slice(0,10):'',creditPeriod:b.BILLCREDITPERIOD||'',outstanding:Math.abs(amount(b.CLOSINGBALANCE)),ageDays,ageBucket};});
      const ageing=items.reduce((acc,item)=>{acc[item.ageBucket]=(acc[item.ageBucket]||0)+item.outstanding;return acc;},{});
      return res.json({report,items,total:items.length,totalOutstanding:items.reduce((n,x)=>n+x.outstanding,0),ageing,source:'TallyPrime Bills collection',limitations:items.some(x=>x.ageDays===null)?['Some bills did not include a usable bill date, due date or credit period; those balances are classified as Unknown due date.']:[]});
    }
    if(report==='cash-flow') {
      const cashGroups=['cash-in-hand','bank-accounts','bank-od accounts'];
      const cashLedgers=moneyRows.filter(l=>cashGroups.includes(String(l.PARENT||'').toLowerCase()));
      const opening=cashLedgers.reduce((n,l)=>n+l.OPENINGBALANCE,0), closing=cashLedgers.reduce((n,l)=>n+l.CLOSINGBALANCE,0);
      const movements=vouchers.map(v=>({date:v.DATE||'',type:v.VOUCHERTYPENAME||'',number:v.VOUCHERNUMBER||'',party:v.PARTYLEDGERNAME||'',amount:amount(v.AMOUNT),narration:v.NARRATION||''}));
      return res.json({report,openingCashBank:opening,closingCashBank:closing,netMovement:closing-opening,items:movements,source:'Cash/bank ledger balances and voucher headers',limitations:['Operating, investing and financing classifications require ledger/group mapping. The net movement is a balance comparison, not a fully classified statutory cash-flow statement.']});
    }
    if(report==='gst'||report==='tds') {
      const items=vouchers.map(v=>({date:v.DATE||'',voucherType:v.VOUCHERTYPENAME||'',voucherNumber:v.VOUCHERNUMBER||'',party:v.PARTYLEDGERNAME||'',amount:amount(v.AMOUNT),narration:v.NARRATION||'',gstin:v.PARTYGSTIN||v.GSTIN||'',pan:v.PARTYPAN||'',taxSection:v.TDSSECTION||'',tdsNature:v.TDSNATUREOFPAYMENT||'',tdsAmount:amount(v.TDSAMOUNT),igst:amount(v.IGSTAMOUNT),cgst:amount(v.CGSTAMOUNT),sgst:amount(v.SGSTAMOUNT),cess:amount(v.CESSAMOUNT)}));
      const hasTax=items.some(x=>x.gstin||x.pan||x.tdsAmount||x.igst||x.cgst||x.sgst||x.cess||x.taxSection);
      return res.json({report,items,total:items.length,taxFieldsDetected:hasTax,source:'TallyPrime voucher export',status:'PREPARATION_ONLY',limitations:[report==='gst'?'GSTR-1/3B require invoice-level taxable values, place of supply, HSN/SAC, rate and tax breakup. These fields must be verified against Tally GST reports and portal data.':'TDS return preparation requires deductee PAN, section, payment/credit dates, taxable base, deduction and deposit challan details. Verify against Tally TDS reports before filing.']});
    }
    const revenue=moneyRows.filter(l=>byName.get(String(l.PARENT||'').toLowerCase())?.ISREVENUE==='Yes');
    const assetsLiabilities=moneyRows.filter(l=>byName.get(String(l.PARENT||'').toLowerCase())?.ISREVENUE!=='Yes');
    return res.json({report:'mis',summary:{ledgerCount:moneyRows.length,groupCount:groups.length,voucherCount:vouchers.length,receivables:bills.filter(b=>amount(b.CLOSINGBALANCE)>0).reduce((n,b)=>n+amount(b.CLOSINGBALANCE),0),payables:Math.abs(bills.filter(b=>amount(b.CLOSINGBALANCE)<0).reduce((n,b)=>n+amount(b.CLOSINGBALANCE),0)),revenueLedgerBalance:revenue.reduce((n,l)=>n+l.CLOSINGBALANCE,0),otherLedgerBalance:assetsLiabilities.reduce((n,l)=>n+l.CLOSINGBALANCE,0)},groups:groups.map(g=>({name:g.NAME,parent:g.PARENT||'',isRevenue:g.ISREVENUE||''})),ledgers:moneyRows,source:'TallyPrime groups, ledgers, vouchers and bills'});
  }
  if(key==='outstanding') {
    let items=await collection('MIS Bills','Bills',fields.bills,company);
    const type=String(req.query.type||'').toLowerCase();
    items=items.filter(x=>type==='receivable'?amount(x.CLOSINGBALANCE)>0:type==='payable'?amount(x.CLOSINGBALANCE)<0:amount(x.CLOSINGBALANCE)!==0);
    return res.json({items,total:items.length});
  }
  return res.status(404).json({message:'Unknown Tally API resource'});
 } catch(e) { return res.status(502).json({success:false,message:e.message||'Tally request failed'}); }
}
async function create(req,res) {
 if(process.env.TALLY_ALLOW_WRITES!=='true') return res.status(403).json({message:'Tally write operations are disabled. Set TALLY_ALLOW_WRITES=true only after reviewing the controls.'});
 try {
  if(req.params.resource==='ledgers') {
   const {name,group}=req.body||{};
   if(!name||!group) return res.status(400).json({message:'Ledger name and group are required'});
   const xml=`<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>All Masters</REPORTNAME></REQUESTDESC><REQUESTDATA><TALLYMESSAGE><LEDGER NAME="${esc(name)}" ACTION="Create"><NAME>${esc(name)}</NAME><PARENT>${esc(group)}</PARENT></LEDGER></TALLYMESSAGE></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
   const result=await postRawTally(xml); return res.status(201).json({message:'Ledger import request submitted',result});
  }
  if(req.params.resource==='vouchers') {
   const {type,date,party,narration='',entries=[]}=req.body||{};
   if(!type||!/^\\d{4}-\\d{2}-\\d{2}$/.test(String(date||''))||!Array.isArray(entries)||entries.length<2) return res.status(400).json({message:'Voucher type, valid date and at least two ledger entries are required.'});
   const signed=entries.reduce((sum,e)=>sum+(e.debit?-1:1)*Math.abs(Number(e.amount)||0),0);
   if(Math.abs(signed)>0.01||entries.some(e=>!e.ledger||!(Number(e.amount)>0))) return res.status(400).json({message:'Voucher entries must have valid ledgers, positive amounts and balanced debit/credit totals.'});
   const lines=entries.map(e=>`<ALLLEDGERENTRIES.LIST><LEDGERNAME>${esc(e.ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${e.debit?'Yes':'No'}</ISDEEMEDPOSITIVE><AMOUNT>${(Math.abs(Number(e.amount))*(e.debit?-1:1)).toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST>`).join('');
   const ymd=String(date).replace(/-/g,'');
   const xml=`<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC><REQUESTDATA><TALLYMESSAGE><VOUCHER VCHTYPE="${esc(type)}" ACTION="Create"><DATE>${ymd}</DATE><EFFECTIVEDATE>${ymd}</EFFECTIVEDATE><VOUCHERTYPENAME>${esc(type)}</VOUCHERTYPENAME><PARTYLEDGERNAME>${esc(party||'')}</PARTYLEDGERNAME><NARRATION>${esc(narration)}</NARRATION><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>${lines}</VOUCHER></TALLYMESSAGE></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
   const result=await postRawTally(xml); return res.status(201).json({message:'Voucher import submitted to TallyPrime',result});
  }
  return res.status(404).json({message:'Unsupported write resource'});
 } catch(e){return res.status(502).json({message:e.message});}
}

// Authenticated NDJSON transport. Tally currently returns a complete XML document;
// after parsing, records are sent to the browser in real batches (not a timer animation).
async function streamGet(req, res) {
  let statusCode = 200;
  let payload;
  const capture = {
    status(code) { statusCode = code; return this; },
    json(value) { payload = value; return this; },
    send(value) { payload = value; return this; },
    type() { return this; }
  };
  await get(req, capture);
  if (statusCode >= 400 || !payload || typeof payload !== 'object') {
    return res.status(statusCode).json(payload || { success:false, message:'Unable to prepare streamed Tally data.' });
  }
  const items = Array.isArray(payload.items) ? payload.items : null;
  res.status(200);
  res.set({ 'Content-Type':'application/x-ndjson; charset=utf-8', 'Cache-Control':'no-cache, no-transform', 'X-Accel-Buffering':'no', 'Connection':'keep-alive' });
  res.flushHeaders?.();
  const metadata = { ...payload };
  if (items) metadata.items = undefined;
  res.write(JSON.stringify({ type:'start', data:metadata, total:items?.length ?? 0 }) + '\n');
  if (items) {
    const batchSize = 40;
    for (let offset = 0; offset < items.length; offset += batchSize) {
      if (res.destroyed) return;
      const batch = items.slice(offset, offset + batchSize);
      const canContinue = res.write(JSON.stringify({ type:'batch', items:batch, received:Math.min(offset + batch.length, items.length), total:items.length }) + '\n');
      // Respect socket backpressure so large ledgers do not accumulate in memory.
      if (!canContinue) await new Promise(resolve => res.once('drain', resolve));
      else await new Promise(resolve => setImmediate(resolve));
    }
  }
  if (!res.destroyed) res.end(JSON.stringify({ type:'complete', received:items?.length ?? 0, total:items?.length ?? 0 }) + '\n');
}

module.exports={get,streamGet,create,health,raw};
