const Mapping = require('./TallyLedgerMapping');

const xmlEscape = (v='') => String(v).replace(/[<>&'\"]/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&apos;','\"':'&quot;'}[c]));
const amount = v => { const n = Number(v); if (!Number.isFinite(n) || n <= 0) throw new Error('Amount must be a positive number'); return n.toFixed(2); };
const tallyDate = v => { const d = new Date(v); if (Number.isNaN(d.getTime())) throw new Error('A valid voucher date is required'); return `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`; };
function endpoint() { return process.env.TALLY_HTTP_URL || 'http://127.0.0.1:9000'; }
async function send(xml) {
  const r = await fetch(endpoint(), { method: 'POST', headers: { 'Content-Type': 'text/xml; charset=utf-8', Accept: 'text/xml' }, body: xml, signal: AbortSignal.timeout(Number(process.env.TALLY_HTTP_TIMEOUT_MS || 20000)) });
  const text = await r.text();
  if (!r.ok) throw new Error(`Tally returned HTTP ${r.status}: ${text.slice(0,500)}`);
  if (/<LINEERROR>|<ERROR>/i.test(text)) throw new Error((text.match(/<(?:LINEERROR|ERROR)>([\s\S]*?)<\/(?:LINEERROR|ERROR)>/i)?.[1] || 'Tally rejected the request').replace(/<[^>]+>/g,'').trim());
  return text;
}
async function connection(req,res) {
  try {
    const xml = '<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>List of Companies</ID></HEADER><BODY><DESC/></BODY></ENVELOPE>'; 
    const response = await send(xml);
    res.json({ success:true, connected:true, endpoint:endpoint(), responsePreview:response.slice(0,500), writeEnabled:process.env.TALLY_WRITE_ENABLED === 'true' });
  } catch(e) { res.status(503).json({success:false, connected:false, endpoint:endpoint(), writeEnabled:process.env.TALLY_WRITE_ENABLED === 'true', message:e.message}); }
}
async function mappings(req,res) {
  const filter = {}; if (req.query.companyName) filter.companyName = String(req.query.companyName);
  const items = await Mapping.find(filter).sort({mappingType:1,misName:1}).lean(); res.json({success:true,items});
}
async function saveMapping(req,res) {
  const {mappingType,misId,misName,tallyLedger,companyName} = req.body || {};
  if (!['CLIENT','ACTIVITY','CHARGE','EXPENSE','GST'].includes(mappingType) || ![misId,misName,tallyLedger,companyName].every(x=>typeof x==='string' && x.trim())) return res.status(400).json({success:false,message:'Mapping type, MIS ID, MIS name, Tally ledger and company are required.'});
  const item = await Mapping.findOneAndUpdate({companyName:companyName.trim(),mappingType,misId:misId.trim()},{$set:{misName:misName.trim(),tallyLedger:tallyLedger.trim(),createdBy:req.user._id}},{upsert:true,new:true,runValidators:true});
  res.json({success:true,item});
}
async function deleteMapping(req,res) { const item=await Mapping.findByIdAndDelete(req.params.id); if(!item)return res.status(404).json({success:false,message:'Mapping not found'}); res.json({success:true}); }
function voucherXml(v) {
  const date=tallyDate(v.date), total=amount(v.amount), company=xmlEscape(v.companyName), party=xmlEscape(v.partyLedger), sales=xmlEscape(v.salesLedger), ref=xmlEscape(v.referenceNo), narration=xmlEscape(v.narration || `MIS invoice ${v.referenceNo}`);
  const gst = Number(v.gstAmount || 0); if (!Number.isFinite(gst) || gst < 0) throw new Error('GST amount must be zero or greater'); if (gst > 0 && !(v.gstLedger || '').trim()) throw new Error('GST ledger is required when GST amount is greater than zero');
  const gross = (Number(total)+gst).toFixed(2);
  return `<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${company}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA><TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="Sales" ACTION="Create"><DATE>${date}</DATE><VOUCHERTYPENAME>Sales</VOUCHERTYPENAME><REFERENCE>${ref}</REFERENCE><NARRATION>${narration}</NARRATION><PARTYLEDGERNAME>${party}</PARTYLEDGERNAME><PERSISTEDVIEW>Invoice Voucher View</PERSISTEDVIEW><ISINVOICE>Yes</ISINVOICE><ALLLEDGERENTRIES.LIST><LEDGERNAME>${party}</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${gross}</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>${sales}</LEDGERNAME><ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><AMOUNT>-${total}</AMOUNT></ALLLEDGERENTRIES.LIST>${gst ? `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${xmlEscape(v.gstLedger || '')}</LEDGERNAME><ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><AMOUNT>-${Number(gst).toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST>` : ''}</VOUCHER></TALLYMESSAGE></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
}
async function postInvoice(req,res) {
  if(process.env.TALLY_WRITE_ENABLED !== 'true') return res.status(403).json({success:false,message:'Tally posting is disabled. Set TALLY_WRITE_ENABLED=true only after testing the connector and ledger mappings.'});
  try {
    const v=req.body||{}; for(const k of ['companyName','partyLedger','salesLedger','referenceNo']) if(typeof v[k]!=='string'||!v[k].trim()) return res.status(400).json({success:false,message:`${k} is required`});
    if(v.confirmPost !== true) return res.status(400).json({success:false,message:'Explicit confirmPost=true is required.'});
    const xml=voucherXml(v); const response=await send(xml);
    const created=Number(response.match(/<CREATED>(\d+)<\/CREATED>/i)?.[1]||0);
    const errors=Number(response.match(/<ERRORS>(\d+)<\/ERRORS>/i)?.[1]||0);
    if(created!==1 || errors>0) return res.status(422).json({success:false,message:'Tally did not confirm exactly one voucher creation. Verify the voucher in Tally before retrying.',created,errors,responsePreview:response.slice(0,1500)});
    res.json({success:true,created,referenceNo:v.referenceNo,message:'Tally confirmed voucher creation.',responsePreview:response.slice(0,1000)});
  } catch(e) { res.status(400).json({success:false,message:e.message}); }
}
module.exports={connection,mappings,saveMapping,deleteMapping,postInvoice};
